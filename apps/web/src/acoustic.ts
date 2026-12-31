import { frequencyHz } from '@guitar/core'
import { duration as defaultDuration, pitch, type Step, type Stroke } from './exercise'

// A plucked string has two slightly detuned vibration planes. Higher modes
// decay faster, and the picking point suppresses selected partials.
function stringVoice(note: Stroke, rate: number) {
  const out = new Float32Array(rate * 2.4)
  const f = frequencyHz(pitch(note))
  const tau = 2 * Math.PI
  const pick = .157 + note.string * .007
  for (let k = 1; k <= 32 && k*f < 11000; k++) {
    const hz = f * k * Math.sqrt(1 + .000035 * (k*k-1))
    const weight = Math.sin(Math.PI*k*pick) / k ** 1.38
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
    out[i] = (out[i]! + pickNoise + body*Math.exp(-t*50)) * Math.min(1,t*1100)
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

type Pulse = { source: AudioBufferSourceNode, level: GainNode }

export class GuitarPlayer {
  readonly clock = new AudioContext()
  private cache = new WeakMap<Step[],{ buffer: AudioBuffer, duration: number }>()
  private current?: { source: AudioBufferSourceNode, gain: GainNode, clicks: OscillatorNode[], pulse?: Pulse }
  private request = 0

  stop() {
    this.request++
    if (!this.current) return
    const { source, gain } = this.current
    const now = this.clock.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0,now,.006)
    source.stop(now+.035)
    this.current.pulse?.source.stop(now+.035)
    for (const click of this.current.clicks) click.stop(now+.035)
    delete this.current
  }

  metronome(level: number) {
    this.current?.pulse?.level.gain.setTargetAtTime(level,this.clock.currentTime,.005)
  }

  volume(muted: boolean) {
    this.current?.gain.gain.setTargetAtTime(muted ? 0 : 1, this.clock.currentTime, .012)
  }

  async start(steps: Step[], first: number, loop: boolean, muted = false, duration = defaultDuration, count = 0, level = 0) {
    this.stop()
    const token = this.request
    await this.clock.resume()
    if (token !== this.request) return
    const cached = this.cache.get(steps)
    let buffer = cached?.buffer
    if (!buffer || cached?.duration !== duration) {
      const samples = render(steps,this.clock.sampleRate,duration)
      buffer = this.clock.createBuffer(1,samples.length,this.clock.sampleRate)
      buffer.copyToChannel(samples,0)
      this.cache.set(steps,{buffer,duration})
    }
    const source = this.clock.createBufferSource()
    source.buffer = buffer
    source.loop = loop
    const gain = this.clock.createGain()
    source.connect(gain).connect(this.clock.destination)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (this.current?.source === source) delete this.current
    }
    // Use the rounded buffer length for the display clock too.
    const period = buffer.duration / steps.length
    let pulse: Pulse | undefined
    if (loop) {
      const tick = this.clock.createBufferSource()
      tick.buffer = this.clock.createBuffer(1,buffer.length,buffer.sampleRate)
      tick.buffer.copyToChannel(renderClicks(buffer.length,steps.length,buffer.sampleRate),0)
      tick.loop = true
      const volume = this.clock.createGain()
      volume.gain.value = level
      tick.connect(volume).connect(gain)
      tick.onended = () => { tick.disconnect(); volume.disconnect() }
      pulse = { source:tick, level:volume }
    }
    const cue = this.clock.currentTime + .035
    const start = cue + count * period
    const clicks: OscillatorNode[] = []
    this.current = { source,gain,clicks, ...(pulse && { pulse }) }
    gain.gain.value = muted ? 0 : 1
    for (let i = 0; i < count; i++) {
      const time = cue + i * period
      const click = this.clock.createOscillator()
      const envelope = this.clock.createGain()
      click.frequency.value = i === 0 ? 1320 : 880
      envelope.gain.setValueAtTime(0,time)
      envelope.gain.linearRampToValueAtTime(.22,time+.002)
      envelope.gain.exponentialRampToValueAtTime(.0001,time+.06)
      click.connect(envelope).connect(gain)
      click.start(time)
      click.stop(time+.065)
      clicks.push(click)
    }
    pulse?.source.start(start,first*period)
    source.start(start,first*period)
    return { start, period }
  }
}
