import type { AudioClock } from './clock'
import type { PracticeScore, RangeTicks, Snapshot, Transport, Detection } from './contracts'

export const PPQ = 960

export class TempoMap {
  private readonly segments: { tick: number, sec: number, scale: number, bpm: number }[] = []

  constructor(points: PracticeScore['tempos']) {
    if (points[0]?.tick !== 0) throw new RangeError('Tempo must start at zero')
    for (const { tick, bpm } of points) {
      const last = this.segments.at(-1)
      if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isSafeInteger(tick) || (last && tick <= last.tick))
        throw new RangeError('Invalid tempo segment')
      const sec = last ? last.sec + (tick-last.tick)*last.scale : 0
      this.segments.push({tick,sec,scale:60/(PPQ*bpm),bpm})
    }
  }

  private find(key: 'tick'|'sec', value: number) {
    let lo = 0, hi = this.segments.length
    while (lo+1 < hi) {
      const mid = (lo+hi) >>> 1
      if (this.segments[mid]![key] <= value) lo = mid
      else hi = mid
    }
    return this.segments[lo]!
  }

  bpmAt(tick: number) {
    return this.find('tick',tick).bpm
  }

  seconds(tick: number) {
    const p = this.find('tick',tick)
    return p.sec + (tick-p.tick)*p.scale
  }

  ticks(sec: number) {
    const p = this.find('sec',sec)
    return p.tick + (sec-p.sec)/p.scale
  }
}

export interface Cue {
  time: number
  end: number
  beat: number
  iteration: number
  epoch: number
  countIn: boolean
  noteEnds?: number[]
}

export interface Output extends AudioClock {
  resume(): Promise<void>
  cancel(keepRinging: boolean): void
  schedule(cue: Cue): void
}

// The cursor counts targets, including rests, across successive loop iterations.
export class PracticeTransport implements Transport {
  readonly map: TempoMap
  private readonly limit: number
  private state: Snapshot
  private anchor = 0
  private next = 0
  private count = 0
  private cuePeriod = 0
  private fresh = true
  leadIn = true

  constructor(readonly score: PracticeScore, private output: Output) {
    this.map = new TempoMap(score.tempos)
    this.limit = score.bars.at(-1)?.end ?? 0
    if (!Number.isSafeInteger(this.limit) || this.limit<=0) throw new RangeError('Invalid lesson length')
    this.state = {phase:'idle',mode:'demo',epoch:0,iteration:0,tick:0,rate:1,range:{start:0,end:this.limit}}
  }

  private span() {
    const {start,end} = this.state.range
    return this.map.seconds(end)-this.map.seconds(start)
  }

  snapshot(now = this.output.currentTime): Snapshot {
    const s = this.state
    const copy = {...s,range:{...s.range}}
    if (s.phase !== 'running') return copy
    if (now < this.anchor) return {...copy,phase:this.count ? 'countIn' : 'ready'}
    const start = this.map.seconds(s.range.start)
    const elapsed = this.map.seconds(s.tick)-start+(now-this.anchor)*s.rate
    const span = this.span()
    const cycles = Math.floor((elapsed+1e-10)/span)
    const tick = this.map.ticks(start+Math.max(0,elapsed-cycles*span))
    return {...copy,tick,iteration:s.iteration+cycles}
  }

  remaining(now = this.output.currentTime) {
    return this.state.phase === 'running' && this.count
      ? Math.max(0,Math.min(this.count,Math.ceil((this.anchor-now)/this.cuePeriod))) : 0
  }

  async play() {
    const s = this.state
    if (s.phase === 'running' || s.phase === 'ready') return
    const token = ++s.epoch
    s.phase = 'ready'
    try { await this.output.resume() }
    catch (e) {
      if (token !== this.state.epoch) return
      s.phase = 'error'
      throw e
    }
    if (token !== this.state.epoch) return
    if (s.tick < s.range.start || s.tick >= s.range.end) s.tick = s.range.start
    this.start(this.fresh && this.leadIn ? 4 : 0, this.output.currentTime+.035)
  }

  private start(count: number, at: number, elapsedBeats = 0) {
    const s = this.state
    this.count = count
    const beat = Math.floor(s.tick/PPQ)
    this.cuePeriod = this.period(beat)
    this.anchor = at+(count-elapsedBeats)*this.cuePeriod
    s.phase = 'running'
    this.next = this.indexAt(s.tick)
    for (let i=0; i<count; i++) {
      const time = at+(i-elapsedBeats)*this.cuePeriod
      if (time < at) continue
      this.output.schedule({time,end:time+this.cuePeriod,beat:4-count+i,iteration:0,epoch:s.epoch,countIn:true})
    }
    this.pump()
  }

  period(beat: number) {
    return (this.map.seconds((beat+1)*PPQ)-this.map.seconds(beat*PPQ))/this.state.rate
  }

  private indexAt(tick:number) {
    let lo=0, hi=this.score.targets.length
    while (lo<hi) {
      const mid=(lo+hi)>>>1
      if (this.score.targets[mid]!.start<tick-1e-7) lo=mid+1
      else hi=mid
    }
    return lo
  }

  pump(horizon = .1) {
    const s = this.state
    if (s.phase !== 'running') return
    const now = this.output.currentTime
    const first = this.indexAt(s.range.start)
    const length = this.indexAt(s.range.end)-first
    if (!length) return
    const span = this.span()
    // Skip whole expired cycles on a late wakeup, never replay a backlog.
    const cycles = Math.floor((now-this.anchor)*s.rate/span)
    this.next = Math.max(this.next,first+cycles*length)
    for (;;) {
      const round = Math.floor((this.next-first)/length)
      const beat = this.next-round*length
      const target = this.score.targets[beat]!
      const at = (tick:number)=>this.anchor+(round*span+this.map.seconds(tick)-this.map.seconds(s.tick))/s.rate
      const time = at(target.start)
      if (time >= now+horizon) return
      this.next++
      if (time < now-.025) continue
      const end = this.anchor+((round+1)*span+this.map.seconds(s.range.start)-this.map.seconds(s.tick))/s.rate
      const cue:Cue={time,end,beat,iteration:s.iteration+round,epoch:s.epoch,countIn:false}
      if (target.notes.some(n=>n.end!==undefined))
        cue.noteEnds=target.notes.map(n=>Math.min(end,at(n.end??target.end)))
      this.output.schedule(cue)
    }
  }

  pause() {
    const snap = this.snapshot()
    if (snap.phase === 'running') this.fresh = false
    this.state = {...snap,phase:'paused',epoch:snap.epoch+1}
    this.output.cancel(false)
  }

  interrupt() {
    this.pause()
    this.state.phase = 'interrupted'
    this.fresh = true
  }

  seek(tick: number) {
    if (!Number.isFinite(tick) || tick < 0 || tick >= this.limit) throw new RangeError('Invalid position')
    this.pause()
    this.state.tick = tick
    this.state.iteration = 0
  }

  setLoop(range: RangeTicks | null) {
    const {start,end} = range ?? {start:0,end:this.limit}
    if (![start,end].every(Number.isSafeInteger) ||
        start<0 || start>=end || end>this.limit) throw new RangeError('Invalid loop')
    this.seek(start)
    this.state.range = {start,end}
    this.fresh = true
  }

  setRate(rate: number) {
    if (!Number.isFinite(rate) || rate<.4 || rate>1.5) throw new RangeError('Invalid rate')
    if (rate === this.state.rate) return
    if (this.state.phase !== 'running') { this.state.rate = rate; return }
    const now = this.output.currentTime
    const count = this.remaining(now)
    const snap = this.snapshot(now)
    const elapsed = count ? Math.max(0,count-(this.anchor-now)/this.cuePeriod) : 0
    this.output.cancel(true)
    this.state = {...snap,rate,epoch:snap.epoch+1}
    this.start(count,now,elapsed)
  }

  dispose() { this.pause(); this.state.phase = 'finished' }
}

export class SimulatedInput {
  constructor(private receive: (event: Detection & {source:'simulated'}) => void) {}
  inject(event: Detection) { this.receive({...event,source:'simulated'}) }
}
