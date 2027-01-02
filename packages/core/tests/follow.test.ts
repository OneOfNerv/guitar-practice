import {expect,it} from 'vitest'
import {FollowTransport,SimulatedInput,frequencyHz,summary,type Detection,type Plan,type PracticeScore} from '../src'

function score(n=10,bpm=120):PracticeScore{
  return {schema:1,id:'test',trackId:'1',tuning:[64,59,55,50,45,40],capo:0,warnings:[],
    tempos:[{tick:0,bpm}],bars:[{id:'a',start:0,end:n*960,num:n,den:4}],
    targets:Array.from({length:n},(_,i)=>({id:String(i),sourceBar:1,start:i*960,end:(i+1)*960,
      grade:'single',notes:[{string:1,fret:0,midi:64,tieIn:false}]}))}
}
const plan:Plan={mode:'tempo',from:1,to:1,rate:1,rounds:1,sampleRate:48000,offsetMs:0,epoch:2}
function event(sec:number,hz:number|null=frequencyHz(64),confidence=1):Detection{
  const onsetFrame=Math.round(sec*48000)
  return {epoch:2,onsetFrame,emittedFrame:onsetFrame+4200,hz,confidence,rmsDbfs:-22,gap:false}
}
function connected(){
  const s=score(4)
  for(const [i,kind] of (['hammer','slide','pull'] as const).entries()){
    const a=s.targets[i]!.notes[0]!,b=s.targets[i+1]!.notes[0]!
    b.fret=[2,4,0][i]!
    b.midi+=b.fret
    a.outgoing=b.incoming={kind,from:a.fret,to:b.fret,start:i*960,end:(i+1)*960}
  }
  return s
}
it('requires a fresh first attack but accepts stable arrivals and ignores passing slide pitches',()=>{
  const run=new FollowTransport(connected(),{...plan,mode:'wait'},0)
  const tone=(time:number,midi:number)=>run.input({...event(time,frequencyHz(midi)),continuous:true})
  tone(.1,64)
  expect(run.results).toHaveLength(0)
  run.input(event(.2))
  tone(.3,64)
  tone(.4,66)
  tone(.5,67)
  tone(.6,68)
  tone(.7,64)
  expect(run.results.map(r=>r.attempts)).toEqual([1,1,1,1])
  expect(run.done).toBe(true)
})
it('scores landing time and pitch, without extra attacks or automatic credit for a missed landing',()=>{
  const run=new FollowTransport(connected(),plan,0)
  run.input(event(run.start))
  const tone=(time:number,midi:number)=>run.input({...event(run.start+time,frequencyHz(midi)),continuous:true})
  tone(.61,66)
  run.input(event(run.start+.55,frequencyHz(66)))
  tone(1,67)
  tone(1.03,68)
  tone(1.53,66)
  run.processed(run.drainEnd*48000+1)
  expect(run.results.map(r=>r.verdict)).toEqual(['hit','late','hit','wrongPitch'])
  expect(run.extras).toHaveLength(0)
  const rhythm=new FollowTransport(connected(),{...plan,mode:'rhythm'},0)
  rhythm.input(event(rhythm.start))
  rhythm.input(event(rhythm.start+.5))
  expect(rhythm.extras).toHaveLength(0)
  expect(rhythm.slots).toHaveLength(1)
})
it('rhythm judges each chord onset once without pitch, ignoring rests, ties and dead notes',()=>{
  const s=score(6)
  s.targets[0]!.grade='display'
  s.targets[0]!.notes.push({string:2,fret:0,midi:59,tieIn:false})
  s.targets[1]!.grade='rest'
  s.targets[2]!.notes[0]!.tieIn=true
  s.targets[3]!.notes[0]!.technique='dead'
  const run=new FollowTransport(s,{...plan,mode:'rhythm'},0)
  expect(run.slots.map(s=>s.target.id)).toEqual(['0','4','5'])
  run.input(event(run.start,null,0))
  run.input(event(run.start,123))
  run.input(event(run.start+1.88,null,0))
  run.input(event(run.start+2.6,123))
  expect(run.results.map(r=>r.verdict)).toEqual(['hit','early','late'])
  expect(run.results.every(r=>r.cents===undefined)).toBe(true)
  expect(run.extras).toHaveLength(0)
})
it('section 8: scores ten targets through the shared simulated detection path',()=>{
  const run=new FollowTransport(score(),plan,0)
  const input=new SimulatedInput(e=>run.input(e))
  const at=(i:number)=>run.slots[i]!.time
  for(const [i,ms] of [0,20,-80,80,35,-120,110].entries()) input.inject(event(at(i)+ms/1000))
  input.inject(event(at(7),frequencyHz(76)))
  input.inject(event(at(9),330,.55))
  run.processed(run.drainEnd*48000+1)
  const stats=summary(run.results)
  expect(stats.counts).toEqual({hit:5,early:1,late:1,wrongPitch:1,miss:1,uncertain:1,skipped:0})
  expect(stats.coverage).toBe(.9)
  expect(stats.pitch).toBe(7/9)
  expect(stats.hit).toBe(5/9)
  expect(stats.median).toBeCloseTo(20)
  expect(stats.absolute).toBeCloseTo(80)
})
it('assigns a seam midpoint to the earlier round once, tracks extras and rejects stale epochs',()=>{
  const run=new FollowTransport(score(1,240),{...plan,rounds:2},0)
  const mid=event(run.start+.125)
  run.input({...mid,epoch:1})
  run.input(mid)
  run.input(mid)
  expect(run.results.map(r=>[r.iteration,r.verdict])).toEqual([[0,'late']])
  run.input(event(run.start+.25,110))
  expect(run.results[1]?.verdict).toBe('wrongPitch')
  const extra=new FollowTransport(score(),plan,0)
  extra.input(event(extra.start+.22))
  expect(extra.extras).toHaveLength(1)
})
it('uses onset, not arrival, subtracts offset and waits for stable pitch before settlement',()=>{
  const run=new FollowTransport(score(2),{...plan,offsetMs:90},0)
  run.input(event(run.start+.125,null))
  run.processed((run.start+.3)*48000)
  expect(run.results).toHaveLength(0)
  run.input(event(run.start+.125))
  expect(run.results[0]!.deltaMs).toBeCloseTo(35)
  run.gap((run.start+.51)*48000,(run.start+.65)*48000)
  run.processed(run.drainEnd*48000+1)
  expect(run.results[1]?.verdict).toBe('uncertain')
})
it('wait mode retries octave errors, ignores sustained sound and skips non-singles across rounds',()=>{
  const s=score(4)
  s.targets[0]!.grade='display'
  s.targets[1]!.grade='rest'
  s.targets[2]!.notes[0]!.tieIn=true
  const run=new FollowTransport(s,{...plan,mode:'wait',rounds:2},1)
  expect(run.position(10).tick).toBe(2880)
  run.input(event(1.1,330,.79))
  run.input(event(1.2,frequencyHz(52)))
  expect(run.done).toBe(false)
  const correct=event(2,frequencyHz(64)*2**(50/1200))
  run.input(correct)
  run.input(correct)
  expect(run.current!.iteration).toBe(1)
  run.skip(3)
  expect(summary(run.results)).toMatchObject({first:0,attempts:2,dwellMs:2000,counts:{hit:1,skipped:1}})
  s.targets[3]!.grade='display'
  expect(()=>new FollowTransport(s,plan,0)).toThrow(/单音/)
})
it('distinguishes interruption, timeout and zero valid data without marking future targets',()=>{
  for(const failure of [true,false]){
    const run=new FollowTransport(score(),plan,0)
    run.stop(run.start+.1,failure)
    expect(run.results.map(r=>r.verdict)).toEqual([failure?'uncertain':'skipped'])
    expect(summary(run.results)).toMatchObject({hit:null,pitch:null,coverage:0,median:null})
  }
  expect(summary([]).coverage).toBeNull()
  expect(new FollowTransport(score(2,960),plan,0).tooFast).toBe(true)
})
it('keeps beat clicks and cursor aligned through a tempo change and a loop',()=>{
  const s=score(4)
  s.tempos.push({tick:1920,bpm:60})
  const run=new FollowTransport(s,{...plan,rate:.5,rounds:2},0)
  expect(run.span).toBe(6)
  expect(run.position(run.start+8)).toMatchObject({iteration:1,tick:1920})
  expect(run.clicks.slice(4).map(c=>c.time-run.start)).toEqual([0,1,2,4,6,7,8,10])
})
it('resumes on a fresh capture clock without counting paused time or accepting old input',()=>{
  const s=score(2)
  const before=new FollowTransport(s,{...plan,mode:'wait'},4)
  before.input(event(4.5,110))
  before.pause(5)
  const after=new FollowTransport(s,{...plan,mode:'wait',epoch:3},1,before)
  after.input(event(1.1))
  expect(after.results).toHaveLength(0)
  after.input({...event(1.5),epoch:3})
  expect(after.results[0]).toMatchObject({attempts:2,dwellMs:1500,verdict:'hit'})
})
it('recounts before a new tempo epoch and retains prior results across a rate change',()=>{
  const s=score(3)
  const before=new FollowTransport(s,plan,10)
  before.input(event(before.start))
  before.pause(before.start+.5)
  const after=new FollowTransport(s,{...plan,epoch:3,rate:.5},1,before)
  expect(after.position(1)).toMatchObject({count:3,tick:1920})
  expect(after.clicks).toHaveLength(4)
  after.input({...event(after.clicks.at(-1)!.time),epoch:3})
  expect(after.results.map(r=>r.verdict)).toEqual(['hit','skipped','hit'])
})
