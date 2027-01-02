import type {Detection, Judgement, PracticeScore, Target, Verdict} from './contracts'
import {TempoMap, PPQ} from './transport'
import {frequencyHz} from './pitch'
import {unpicked} from './contracts'

export interface Attempt extends Judgement {
  interrupted?:boolean
  bar:number
  attempts:number
  dwellMs:number
}
type Slot = {
  target:Target
  bar:number
  iteration:number
  time:number
  left:number
  right:number
  weak:boolean
  gap:boolean
  attempts:number
  result?:Attempt
  wrong?:{cents:number,deltaMs:number}
}
export interface Plan {
  mode:'tempo'|'wait'|'rhythm'
  from:number
  to:number
  rate:number
  rounds:number
  sampleRate:number
  offsetMs:number
  epoch:number
}
const epsilon=1e-8
const lookback=.25 // Detector accepts pitch up to 250 ms after onset.

export function followTarget(t:Target,mode:Plan['mode']){
  if(mode==='rhythm')return t.grade!=='rest' && t.notes.some(n=>!n.tieIn && n.technique!=='dead' && !unpicked(n))
  return t.grade==='single' && t.notes.length===1 && !t.notes[0]!.tieIn && !t.notes[0]!.technique
}

// Finite practice transport. All times refer to the capture AudioContext.
export class FollowTransport {
  readonly slots:Slot[]=[]
  readonly results:Attempt[]=[]
  readonly extras:Detection[]=[]
  readonly clicks:{time:number,accent:boolean}[]=[]
  readonly map:TempoMap
  readonly span:number
  readonly start:number
  readonly end:number
  readonly period:number
  readonly count:number
  readonly tooFast:boolean
  private cursor=0
  private lastOnset=-1
  private entered:number
  private carriedMs=0
  private readonly resumeAt:number
  private origin:number
  private watermark=-Infinity
  private gapUntil=-Infinity
  private readonly consumed=new Set<number>()
  private readonly arrivals:number[]=[]
  constructor(score:PracticeScore,readonly plan:Plan,now:number,previous?:FollowTransport) {
    const {from,to,rate,rounds,mode,offsetMs,sampleRate}=plan
    const first=score.bars[from-1], last=score.bars[to-1]
    if(!first || !last || from>to || !Number.isInteger(rounds) || rounds<1 || rounds>10 ||
      !(rate>=.4 && rate<=1.5) || !(sampleRate>0) || !Number.isFinite(offsetMs)) throw Error('无效的跟练设置')
    const map=this.map=new TempoMap(score.tempos)
    this.origin=map.seconds(first.start)
    const at=(tick:number)=>(map.seconds(tick)-this.origin)/rate
    this.span=at(last.end)
    const next=previous?.current
    const bar=next?score.bars[next.bar-1]!:first
    const tick=next?.target.start??first.start
    this.count=mode==='wait'?0:bar.num
    this.period=at(tick+PPQ*4/bar.den)-at(tick)
    this.resumeAt=now+(mode==='wait'?0:.1+this.period*this.count+Math.max(0,-offsetMs/1000))
    this.start=this.resumeAt-(next?next.iteration*this.span+at(tick):0)
    this.entered=this.resumeAt
    this.end=this.start+rounds*this.span
    const range=score.targets.filter(t=>t.start>=first.start && t.start<last.end)
    const notes=range.filter(t=>followTarget(t,mode))
    for(const t of range)if(t.notes.length && t.notes.every(unpicked))this.arrivals.push(at(t.start))
    if(!notes.length) throw Error(mode==='rhythm'?'所选区间没有可跟练的起音':'所选区间没有可判定的单音')
    for(let i=this.count;i>0;i--) this.clicks.push({time:this.resumeAt-i*this.period,accent:i===this.count})
    for(let iteration=0;iteration<rounds;iteration++){
      const base=this.start+iteration*this.span
      let bar=from
      for(const target of notes){
        while(bar<to && score.bars[bar]!.start<=target.start) bar++
        this.slots.push({target,iteration,bar,time:base+at(target.start),left:.18,right:.18,
          weak:false,gap:false,attempts:0})
      }
      if(mode!=='wait') for(let i=from-1;i<to;i++){
        const b=score.bars[i]!
        for(let j=0;j<b.num;j++){
          const tick=b.start+j*PPQ*4/b.den
          if(tick>=b.end) break
          if(base+at(tick)>=this.resumeAt-epsilon) this.clicks.push({time:base+at(tick),accent:j===0})
        }
      }
    }
    let fast=false
    for(let i=1;i<this.slots.length;i++){
      const a=this.slots[i-1]!, b=this.slots[i]!
      const interval=b.time-a.time
      a.right=b.left=Math.min(.18,interval/2)
      if(interval<.068 && mode!=='wait') fast=true
    }
    this.tooFast=fast
    if(previous && next){
      const old=previous.plan
      if(old.from!==from || old.to!==to || old.mode!==mode || old.rounds!==rounds ||
        previous.slots[previous.cursor]?.target!==this.slots[previous.cursor]?.target)
        throw Error('跟练区间已变化，请重新开始')
      this.cursor=previous.cursor
      this.carriedMs=previous.carriedMs
      this.current!.attempts=next.attempts
      for(const row of previous.results) this.results.push(row)
      for(const extra of previous.extras) this.extras.push(extra)
      for(let i=0;i<this.slots.length;i++){
        const result=previous.slots[i]!.result
        if(result) this.slots[i]!.result=result
      }
    }
  }
  get current(){return this.slots[this.cursor]}
  get done(){return !this.current}
  get drainEnd(){return Math.max(this.end,this.slots.at(-1)!.time+.18+this.plan.offsetMs/1000+lookback)}
  position(now:number){
    if(this.plan.mode==='wait'){
      const s=this.current??this.slots.at(-1)!
      return {tick:s.target.start,iteration:s.iteration,count:0}
    }
    const elapsed=Math.max(this.resumeAt,Math.min(now,this.end-1e-7))-this.start
    const iteration=Math.floor((elapsed+1e-10)/this.span)
    return {tick:this.map.ticks(this.origin+(elapsed-iteration*this.span)*this.plan.rate),iteration,
      count:Math.max(0,Math.min(this.count,Math.ceil((this.resumeAt-now)/this.period)))}
  }
  private finish(s:Slot,verdict:Verdict,time:number,details:Partial<Pick<Attempt,'cents'|'deltaMs'>>={}){
    const dwellMs=this.plan.mode==='wait'?this.carriedMs+Math.max(0,1000*(time-this.entered)):0
    this.carriedMs=0
    s.result={targetId:s.target.id,bar:s.bar,iteration:s.iteration,epoch:this.plan.epoch,
      attempts:s.attempts,dwellMs,verdict,...details}
    this.results.push(s.result)
    this.entered=time
    while(this.current?.result) this.cursor++
  }
  skip(now:number){
    if(this.plan.mode==='wait' && this.current) this.finish(this.current,'skipped',now)
  }
  // Lower bound by time. At a shared boundary the earlier slot owns the onset.
  private locate(time:number){
    let lo=this.cursor,hi=this.slots.length
    while(lo<hi){
      const mid=(lo+hi)>>>1, s=this.slots[mid]!
      if(s.time+s.right<time-epsilon) lo=mid+1
      else hi=mid
    }
    const s=this.slots[lo]
    if(s && !s.result && time>=s.time-s.left-epsilon) return s
  }
  input(d:Detection){
    const {mode,epoch,sampleRate,offsetMs}=this.plan
    if((mode==='wait' && this.done) || this.tooFast || d.epoch!==epoch || (!d.continuous && this.consumed.has(d.onsetFrame))) return
    const raw=d.onsetFrame/sampleRate
    const time=mode==='wait'?raw:raw-offsetMs/1000
    if(mode==='wait' ? raw<this.entered || d.onsetFrame<=this.lastOnset : time<=this.watermark) return
    const slot=mode==='wait'?this.current:this.locate(time)
    const connected=slot && mode!=='rhythm' && unpicked(slot.target.notes[0]!)
    if(d.continuous && !connected)return
    // Left-hand impacts sometimes also trip the attack detector. Do not
    // count the same arrival twice or charge it to a neighbouring beat.
    if(!d.continuous && mode!=='wait' && !connected && this.arrivals.length){
      const at=(time-this.start+this.span)%this.span
      let lo=0,hi=this.arrivals.length
      while(lo<hi){
        const mid=(lo+hi)>>>1
        if(this.arrivals[mid]!<at)lo=mid+1
        else hi=mid
      }
      const distance=Math.min((this.arrivals[lo]??Infinity)-at,at-(this.arrivals[lo-1]??-Infinity))
      if(distance<=.09 && (!slot || distance<Math.abs(time-slot.time)))return
    }
    const reliable=!d.gap && (mode==='rhythm' || (d.hz!==null && d.hz>0 && Number.isFinite(d.hz) && d.confidence>=.8))
    if(!reliable){
      if(slot) {slot.weak=true; if(d.gap && mode!=='wait') slot.gap=true}
      return
    }
    if(!d.continuous){
      this.consumed.add(d.onsetFrame)
      this.lastOnset=d.onsetFrame
    }
    if(!slot){
      if(time>=this.resumeAt-.18 && time<=this.end+.18) this.extras.push(d)
      return
    }
    if(slot.gap) return
    const deltaMs=1000*(time-slot.time)
    const timing=Math.abs(deltaMs)<=80+epsilon?'hit':deltaMs<0?'early':'late'
    if(mode==='rhythm'){
      slot.attempts++
      this.finish(slot,timing,time,{deltaMs})
      return {verdict:timing,deltaMs} as const
    }
    const cents=1200*Math.log2(d.hz!/frequencyHz(slot.target.notes[0]!.midi))
    const correct=Math.abs(cents)<=50+epsilon
    if(connected && !correct){
      // The departure and intermediate slide pitches are not attempts.
      // Allow a later stable landing to supersede an off-pitch plateau.
      if(mode==='tempo' && deltaMs>=0)slot.wrong??={cents,deltaMs}
      if(d.continuous || mode==='tempo')return
    }
    slot.attempts++
    if(mode==='wait'){
      if(correct) this.finish(slot,'hit',time,{cents})
      return {cents,verdict:correct?'hit':'wrongPitch'} as const
    }
    const verdict=!correct?'wrongPitch':timing
    this.finish(slot,verdict,time,{cents,deltaMs})
    return {verdict,cents,deltaMs} as const
  }
  gap(fromFrame:number,toFrame:number){
    if(this.plan.mode==='wait') return
    const seconds=(frame:number)=>frame/this.plan.sampleRate-this.plan.offsetMs/1000
    const from=Math.max(this.gapUntil,seconds(fromFrame)-lookback)
    this.gapUntil=seconds(toFrame)
    for(let i=this.cursor;i<this.slots.length;i++){
      const s=this.slots[i]!
      if(s.time-s.left>this.gapUntil) break
      if(s.time+s.right>=from) s.gap=true
    }
  }
  processed(frame:number){
    if(this.plan.mode==='wait') return
    this.watermark=Math.max(this.watermark,frame/this.plan.sampleRate-lookback-this.plan.offsetMs/1000)
    while(this.current && this.current.time+this.current.right<this.watermark-epsilon){
      const s=this.current
      if(s.wrong && !s.gap){
        s.attempts++
        this.finish(s,'wrongPitch',this.watermark,s.wrong)
      }else this.finish(s,s.weak || s.gap?'uncertain':'miss',this.watermark)
    }
  }
  pause(now:number){
    if(this.plan.mode!=='wait') this.stop(now)
    else this.carriedMs+=Math.max(0,1000*(now-this.entered))
  }
  stop(now:number,failure=false){
    while(this.current){
      const s=this.current
      if(this.plan.mode!=='wait' && s.time-s.left>now) break
      this.finish(s,failure?'uncertain':'skipped',now)
      s.result!.interrupted=true
      if(this.plan.mode==='wait') break
    }
  }
}

function median(values:number[]){
  if(!values.length) return null
  values.sort((a,b)=>a-b)
  return (values[Math.floor((values.length-1)/2)]!+values[Math.floor(values.length/2)]!)/2
}
export function summary(rows:Attempt[]){
  const counts:Record<Verdict,number>={hit:0,early:0,late:0,wrongPitch:0,miss:0,uncertain:0,skipped:0}
  const deviations:number[]=[]
  let attempts=0,first=0,dwellMs=0,manualSkips=0
  for(const r of rows){
    counts[r.verdict]++
    attempts+=r.attempts
    dwellMs+=r.dwellMs
    if(r.verdict==='hit' && r.attempts===1) first++
    if(r.verdict==='skipped' && !r.interrupted) manualSkips++
    if(r.deltaMs!==undefined && ['hit','early','late'].includes(r.verdict)) deviations.push(r.deltaMs)
  }
  const good=counts.hit+counts.early+counts.late
  const valid=good+counts.wrongPitch+counts.miss
  const completed=counts.hit+manualSkips
  return {counts,valid,attempts,dwellMs,manualSkips,first:completed?first/completed:null,
    coverage:rows.length?valid/rows.length:null,pitch:valid?good/valid:null,hit:valid?counts.hit/valid:null,
    median:median(deviations),absolute:median(deviations.map(Math.abs))}
}
