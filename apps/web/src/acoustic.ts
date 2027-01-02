import { PPQ, frequencyHz, followTarget, unpicked, type Cue, type Output, type PracticeScore } from '@guitar/core'
import { duration as defaultDuration, pitch, type Step, type Stroke } from './exercise'
import {picking} from './picking'

// A plucked string has two slightly detuned vibration planes. Higher modes
// decay faster, and the picking point suppresses selected partials.
function stringVoice(note: Stroke, rate: number) {
  const out = new Float32Array(rate * 2.4)
  const f = frequencyHz(pitch(note))
  const tau = 2 * Math.PI
  const arrival=unpicked(note)?note.incoming?.kind:undefined
  const pick = arrival==='hammer' ? .32 : arrival==='pull' ? .22 : .157 + note.string * .007
  const rise=arrival==='slide' ? .014 : arrival==='hammer' ? .005 : arrival==='pull' ? .003 : .0009
  for (let k = 1; k <= 32 && k*f < 11000; k++) {
    const hz = f * k * Math.sqrt(1 + .000035 * (k*k-1))
    const weight = Math.sin(Math.PI*k*pick) / k ** (arrival==='hammer'?1.95:arrival?1.62:1.38)
    const damping = 1.65 + .0012*hz + .022*k*k
    const length = Math.min(out.length, Math.ceil(8*rate/damping))
    for (const split of [0, 1]) {
      const w = tau*hz*(1+split*.00085)/rate
      const decay = Math.exp(-damping*(1+split*.38)/rate)
      const a = 2*Math.cos(w)*decay, b = decay*decay
      let prev = 0, value = weight * (split ? .31 : .69) * Math.sin(w)
      for (let i = 0; i < length; i++) {
        out[i] = out[i]! + value
        const next = a*value - b*prev
        prev = value
        value = next
      }
    }
  }
  // Short pick transient and damped air / soundboard modes.
  let seed = pitch(note)*127
  for (let i = 0; i < rate*.16; i++) {
    seed = Math.imul(seed,1664525)+1013904223 | 0
    const t = i/rate
    const pickNoise = seed / 2147483648 * .085 * Math.exp(-t*180)
    const body = Math.sin(tau*102*t)*.15 + Math.sin(tau*202*t)*.09 + Math.sin(tau*377*t)*.04
    const transient=arrival ? 0 : pickNoise + body*Math.exp(-t*50)
    out[i] = (out[i]! + transient) * Math.min(1,t/rise)
  }
  return out
}

// Render a short, fixed lesson once. Buffer looping keeps even a busy GPU
// from delaying strums. Damp each string at its next pluck or chord change.
export function render(steps: Step[], rate: number, duration = defaultDuration) {
  const samples = new Float32Array(Math.round(steps.length * duration * rate))
  const voices = new Map<string,Float32Array>()
  const ringing = new Map<number, number>()
  for (let i = steps.length-1; i >= 0; i--) {
    const step = steps[i]!
    if (step.name && i % 4 === 3) ringing.clear()
    const boundary = step.name ? (i + 4 - i%4)*duration : steps.length*duration
    step.strokes.forEach((note, j) => {
      const key = note.string + '-' + note.fret
      if (!voices.has(key)) voices.set(key, stringVoice(note,rate))
      const voice = voices.get(key)!
      const start = Math.round(rate*(i*duration + j*(i%4 === 3 ? .012 : .017)))
      const end = ringing.get(note.string) ?? Math.round(boundary*rate)
      ringing.set(note.string,start)
      const length = Math.min(end-start, voice.length)
      const velocity = step.strokes.length === 1 ? .54 : (i%4 === 3 ? .22 : .28)*(1-j*.045)
      for (let k = 0; k < length; k++) {
        const fade = Math.min(1,(length-k)/(rate*.045))
        samples[start+k] = samples[start+k]! + voice[k]! * velocity * fade
      }
    })
  }
  for (let i = 0; i < samples.length; i++) samples[i] = .91*Math.tanh(samples[i]!*1.35)
  return samples
}

// Match the guitar buffer sample-for-sample, including non-integer beat lengths.
export function renderClicks(length: number, beats: number, rate: number) {
  const pcm = new Float32Array(length)
  for (let i = 0; i < beats; i++) {
    const onset = Math.round(i * length / beats)
    const accent = i % 4 === 0
    const hz = accent ? 1480 : 990
    for (let j = 0; j < rate*.065; j++) {
      const t = j / rate
      const phase = 2*Math.PI*hz*t
      const envelope = Math.min(1,t*1000)*Math.exp(-112*t)
      pcm[onset+j] = (accent ? .48 : .32)*envelope*(Math.sin(phase)+.22*Math.sin(phase*1.83))
    }
  }
  return pcm
}

type Voice = {
  source: AudioBufferSourceNode
  envelope: GainNode
  time: number
  string: number
  volume: number
  attack: number
  end: number
  ratio: number
  slideEnd?: number
}

export class GuitarPlayer implements Output {
  private context?: AudioContext
  private master?: GainNode
  private clickGain?: GainNode
  private buffers = new Map<string|number,AudioBuffer>()
  private voices = new Set<Voice>()
  private muted = false
  private level = 0
  private request = 0
  score!: PracticeScore
  tapOnsets = false
  private solo = false
  set rhythmOnly(value: boolean) {
    this.solo = value
    if (value) this.silenceStrings()
  }
  private silenceStrings() {
    for (const v of this.voices) {
      if (!v.string || v.end<=this.currentTime) continue
      if (v.time>=this.currentTime) v.source.stop(this.currentTime)
      else this.release(v,Math.min(v.end,this.currentTime+.012))
    }
  }

  get sampleRate() { return this.context?.sampleRate ?? 0 }
  get pending() { return [...this.voices].filter(v=>v.time>this.currentTime).length }
  get currentTime() { return this.context?.currentTime ?? 0 }
  get suspended() { return this.context?.state !== 'running' }
  get displayTime() {
    const stamp = this.context?.getOutputTimestamp?.()
    const time = stamp?.contextTime && stamp.performanceTime && stamp.contextTime+(performance.now()-stamp.performanceTime)/1000
    return time && time <= this.currentTime && this.currentTime-time < .5 ? time : this.currentTime
  }

  async resume() {
    if (!this.context) {
      const ctx = this.context = new AudioContext()
      this.master = ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 1
      this.master.connect(ctx.destination)
      this.clickGain = ctx.createGain()
      this.clickGain.gain.value = this.level
      this.clickGain.connect(this.master)
    }
    const promise = this.context.resume()
    for (const target of this.score.targets) for (const note of target.notes) this.buffer(note)
    this.buffer(0)
    this.buffer(1)
    await promise
  }

  private buffer(value: Stroke | number) {
    const key = typeof value === 'number' ? value : [value.string,pitch(value),value.incoming?.kind].join('/')
    const cached = this.buffers.get(key)
    if (cached) return cached
    const ctx = this.context!
    const rate = ctx.sampleRate
    let samples: Float32Array<ArrayBuffer>
    if (typeof value === 'number') {
      const length = Math.ceil(rate*.07)
      samples = renderClicks(2*length,2,rate).slice(value*length,(value+1)*length)
    } else {
      samples = stringVoice(value,rate)
    }
    const buffer = ctx.createBuffer(1,samples.length,rate)
    buffer.copyToChannel(samples,0)
    this.buffers.set(key,buffer)
    return buffer
  }

  private release(v: Voice, end: number) {
    const now = this.currentTime
    const gain = v.envelope.gain
    v.end = end
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(v.volume,Math.max(now,end-.025))
    gain.linearRampToValueAtTime(0,end)
    v.source.stop(end)
  }

  private glide(voice:Voice,n:Stroke,time:number,end:number){
    const link=n.outgoing
    delete voice.slideEnd
    if(!link || (link.kind!=='slide' && link.kind!=='shift'))return
    const duration=Math.min(.22,(end-time)*.68)
    const rate=voice.source.playbackRate
    rate.setValueAtTime(voice.ratio,end-duration)
    voice.ratio*=2**((link.to-link.from)/12)
    rate.exponentialRampToValueAtTime(voice.ratio,end)
    if(link.kind==='slide')voice.slideEnd=link.end
  }

  private sound(value: Stroke | number, time: number, volume: number, end: number, pulse = false, attack = time) {
    const ctx = this.context!
    // Extend the actual vibrating string through a slide. Seeking straight
    // to the destination instead uses a soft attack at the arrival pitch.
    if(typeof value!=='number' && value.incoming?.kind==='slide'){
      for(const v of this.voices)if(v.string===value.string && v.slideEnd===value.incoming.end &&
        Math.abs(v.end-time)<.0001 && this.currentTime<time && (end-v.time)*Math.max(1,v.ratio)<2.4){
        this.glide(v,value,time,end)
        this.release(v,end)
        return
      }
    }
    const source = ctx.createBufferSource()
    source.buffer = this.buffer(value)
    if(typeof value!=='number' && unpicked(value))volume*=value.incoming!.kind==='hammer' ? .62 : .74
    const envelope = ctx.createGain()
    envelope.gain.value = volume
    source.connect(envelope).connect(pulse ? this.clickGain! : this.master!)
    const string = typeof value === 'number' ? 0 : value.string
    const voice:Voice = {source,envelope,time,string,volume,end,attack,ratio:1}
    if(typeof value!=='number')this.glide(voice,value,time,end)
    for (const old of this.voices) {
      if (string && old.string === string && old.end > time && old.time < time)
        this.release(old,time)
    }
    this.voices.add(voice)
    source.onended = () => {
      this.voices.delete(voice)
      source.disconnect()
      envelope.disconnect()
    }
    source.start(time)
    this.release(voice,end)
  }

  schedule({beat,time,end,countIn,noteEnds}: Cue) {
    if(this.tapOnsets && !countIn){
      if(followTarget(this.score.targets[beat]!,'rhythm'))this.sound(1,time,.8,Math.min(end,time+.07))
      return
    }
    if (noteEnds) {
      const target=this.score.targets[beat]!
      const {notes}=target
      const direction=notes.length>4?picking(target).direction:target.direction
      const order=notes.map((n,i)=>({n,end:noteEnds[i]!})).filter(({n})=>!n.tieIn && n.technique!=='dead')
      if(direction)order.sort((a,b)=>direction==='up'?a.n.string-b.n.string:b.n.string-a.n.string)
      let stroke=0
      order.forEach(({n,end})=>{
        const onset=time+(direction && !unpicked(n)?stroke++*.014:0)
        if(onset<end)this.sound(n,onset,.54/Math.sqrt(notes.length),Math.min(time+2.4,end),false,time)
      })
      return
    }
    if(countIn){
      this.sound(beat%4 ? 1 : 0,time,1,time+.07)
      return
    }
    const target = this.score.targets[beat]!
    const quarter=target.start/PPQ
    if(Number.isInteger(quarter)) this.sound(quarter%4 ? 1 : 0,time,1,time+.07,true)
    if(this.solo)return
    for (const v of this.voices) {
      if (v.string && v.end>end && v.time<end) this.release(v,end)
    }
    if (target.grade === 'rest' || target.chordLabel && (quarter%4===0 || target.chordLabel!==this.score.targets[beat-1]?.chordLabel)) {
      for (const old of this.voices)
        if (old.string && old.time < time && old.end > time) this.release(old,time)
    }
    const notes=target.notes.filter(n=>!n.tieIn)
    this.pluck(notes,time,end,notes.length>1 && notes[0]!.string<notes[1]!.string, target.accent)
  }

  private pluck(notes: Stroke[], time: number, end: number, up: boolean, accent=false) {
    notes.forEach((note,i)=>{
      const onset = time+i*(up ? .012:.017)
      const volume = (accent?1.45:1)*(notes.length===1 ? .54 : (up ? .22:.28)*(1-i*.045))
      if (onset < end) this.sound(note,onset,volume,Math.min(end,onset+2.4),false,time)
    })
  }

  async audition(notes: Stroke[],direction:'up'|'down'|null='down',slow=false) {
    const token = ++this.request
    await this.resume()
    if (token !== this.request) return
    const start=this.currentTime+.01
    if(direction)notes=[...notes].sort((a,b)=>direction==='up'?a.string-b.string:b.string-a.string)
    const spacing=direction?(slow ? .5/Math.max(1,notes.length-1) : .014):0
    notes.forEach((n,i)=>{
      const link=n.incoming
      if(notes.length===1 && link){
        const midi=pitch(n)-n.fret
        const at=start+.26
        this.sound({string:n.string,fret:link.from,midi:midi+link.from,outgoing:link},start,.54,at)
        this.sound({string:n.string,fret:link.to,midi:midi+link.to,incoming:link},at,.54,start+.85)
      }else this.sound({string:n.string,fret:n.fret,midi:pitch(n)},start+i*spacing,.54/Math.sqrt(notes.length),start+.85,false,start)
    })
  }

  cancel(keepRinging: boolean) {
    this.request++
    const now = this.currentTime
    for (const v of this.voices) {
      if (keepRinging && v.attack < now) continue
      if (v.time >= now) {
        v.source.stop(now)
        this.voices.delete(v)
      } else if (!keepRinging && v.end > now) {
        this.release(v,Math.min(v.end,now+.012))
      }
    }
  }

  metronome(level: number) {
    this.level = level
    this.clickGain?.gain.setTargetAtTime(level,this.currentTime,.005)
  }

  volume(muted: boolean) {
    this.muted = muted
    this.master?.gain.setTargetAtTime(muted ? 0 : 1,this.currentTime,.012)
  }

  dispose() { this.cancel(false); void this.context?.close() }
}
