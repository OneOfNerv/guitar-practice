export type Tick = number
export type GuitarString = 1 | 2 | 3 | 4 | 5 | 6
export type Finger = 1 | 2 | 3 | 4
// A connection has two timed notes. Shift slides re-pick the destination.
export interface Connection {
  kind:'slide'|'shift'|'hammer'|'pull'
  from:number
  to:number
  start:Tick
  end:Tick
  inferred?:boolean
}
export const techniqueNames={slide:'滑弦',shift:'滑弦再拨',hammer:'击弦',pull:'勾弦'}
export function unpicked(n:Pick<Note,'incoming'>){
  return !!n.incoming && n.incoming.kind!=='shift'
}
export interface Note {
  string: GuitarString
  fret: number                 // 相对变调夹，0 为空弦
  midi: number
  finger?: Finger
  pickingFinger?: 'P'|'I'|'M'|'A'|'C'
  tieIn: boolean
  technique?: string
  incoming?: Connection
  outgoing?: Connection
  end?: Tick                 // 独立声部的延音终点
}
export interface Target {
  id: string                   // 展开后的唯一演奏事件
  sourceBar: number
  start: Tick
  end: Tick
  notes: Note[]
  chordLabel?: string
  chordFrets?: number[]        // 和弦图，按第 1 至 6 弦，-1 为不弹，仅用于左手示范
  direction?: 'up'|'down'
  accent?: boolean
  grade: 'single' | 'display' | 'rest'
}
export interface PracticeScore {
  schema: 1
  id: string
  trackId: string
  tuning: number[]             // 未加变调夹，按第 1 至 6 弦
  capo: number
  tempos: { tick: Tick; bpm: number }[]
  bars: { id: string; start: Tick; end: Tick; num: number; den: number; sourceBar?: number; pass?: number }[]
  targets: Target[]
  warnings: string[]
}
export interface RangeTicks { start: Tick; end: Tick }

export type Mode = 'demo' | 'wait' | 'tempo'
export type Phase = 'idle' | 'ready' | 'countIn' | 'running' |
             'paused' | 'interrupted' | 'finished' | 'error'
export interface Snapshot {
  phase: Phase
  mode: Mode
  epoch: number
  iteration: number
  tick: Tick
  rate: number
  range: RangeTicks
}
export interface Transport {
  play(): Promise<void>
  pause(): void
  seek(tick: Tick): void
  setRate(rate: number): void
  setLoop(range: RangeTicks | null): void
  snapshot(contextSec: number): Snapshot
  dispose(): void
}

export interface Detection {
  continuous?:boolean         // 稳定音高采样，不代表新拨弦
  epoch: number
  onsetFrame: number           // 首次起音，在 AudioContext 帧域
  emittedFrame: number         // 分析时已读到的最后帧
  hz: number | null
  confidence: number           // 0..1，算法质量指标
  rmsDbfs: number
  gap: boolean
}
export type Verdict = 'hit' | 'early' | 'late' | 'wrongPitch' |
               'miss' | 'uncertain' | 'skipped'
export interface Judgement {
  targetId: string
  iteration: number
  epoch: number
  verdict: Verdict
  cents?: number
  deltaMs?: number
}
