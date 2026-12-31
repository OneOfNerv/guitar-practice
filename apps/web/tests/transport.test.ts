import { expect, it } from 'vitest'
import { PPQ, PracticeTransport, SimulatedInput, TempoMap, VirtualClock, type Cue } from '@guitar/core'
import { lessons } from '../src/exercise'
import { lessonScore } from '../src/lesson'

const changes = [{tick:0,bpm:80},{tick:3840,bpm:120}]
const fixture = (tempos = [{tick:0,bpm:80}]) => lessonScore('open',lessons.空弦练习,tempos)
class Sink extends VirtualClock {
  events: Cue[] = []
  async resume() {}
  cancel() { this.events = this.events.filter(e=>e.time<this.currentTime) }
  schedule(event: Cue) { this.events.push(event) }
}

it('maps segmented time in both directions and rejects invalid segments',()=>{
  const map = new TempoMap(changes)
  for (let i=0;i<=7680;i++) expect(map.ticks(map.seconds(i))).toBeCloseTo(i,7)
  expect(map.seconds(7680)).toBe(5)
  expect(map.seconds(7680)/.5).toBe(10)
  for (const points of [[],[{tick:1,bpm:80}],[...changes,...changes],[{tick:0,bpm:0}]])
    expect(()=>new TempoMap(points)).toThrow()
})

it.each([1,.5])('schedules 100 exact cycles at %ix without doubling the seam',async rate=>{
  const sink = new Sink()
  const transport = new PracticeTransport(fixture(),sink)
  transport.leadIn = false
  transport.setRate(rate)
  await transport.play()
  const duration = 6/rate
  for (let n=0;n<duration*100*40-3;n++) {
    sink.advanceTo(n/40)
    transport.pump()
    transport.pump()
  }
  expect(sink.events).toHaveLength(800)
  for (const [i,event] of sink.events.entries()) {
    expect(event.time).toBeCloseTo(.035+i*duration/8,8)
    expect(event.beat).toBe(i%8)
    expect(event.iteration).toBe(Math.floor(i/8))
  }
  expect(transport.snapshot(.035+duration*100)).toMatchObject({tick:0,iteration:100})
})

it('preserves 1920 ticks on a rate change and resumes inside a beat',async()=>{
  const sink = new Sink()
  const t = new PracticeTransport(fixture(changes),sink)
  t.leadIn = false
  await t.play()
  sink.advanceTo(1.535)
  t.setRate(.5)
  expect(t.snapshot().tick).toBeCloseTo(1920)
  expect(t.snapshot(4.535).tick).toBeCloseTo(3840)
  sink.advanceBy(.25)
  t.pause()
  const saved = t.snapshot().tick
  expect(saved).toBeCloseTo(2080)
  sink.advanceBy(5)
  await t.play()
  expect(t.snapshot(sink.currentTime+.035).tick).toBeCloseTo(saved)
  t.setLoop({start:4*PPQ,end:8*PPQ})
  expect(t.snapshot().tick).toBe(3840)
  expect(()=>t.setLoop({start:PPQ,end:PPQ})).toThrow()
  t.seek(0)
  await t.play()
  expect(t.snapshot().tick).toBe(3840)
  sink.advanceBy(20.035)
  t.pump()
  expect(sink.events.at(-1)).toMatchObject({iteration:5,beat:4})
})

it('counts only on first play and restart, interrupts, invalidates pending play',async()=>{
  const sink = new Sink()
  const t = new PracticeTransport(fixture(),sink)
  const pending = t.play()
  t.pause()
  await pending
  expect(sink.events).toHaveLength(0)
  await t.play()
  expect(t.remaining()).toBe(4)
  sink.advanceTo(3.5)
  t.pause()
  await t.play()
  expect(t.remaining()).toBe(0)
  t.interrupt()
  expect(t.snapshot().phase).toBe('interrupted')
  await t.play()
  expect(t.remaining()).toBe(4)
})

it('distinguishes rests, fretted singles, repeated targets and display chords',()=>{
  const a = lessons.指法示范[0]!
  const score = lessonScore('test',[a,a,{...a,strokes:[]},lessons.和弦练习[1]!])
  expect(score.targets.map(t=>t.grade)).toEqual(['single','single','rest','display'])
  expect(new Set(score.targets.map(t=>t.id)).size).toBe(4)
  expect(score.targets[0]!.notes[0]).toMatchObject({midi:41,fret:1})
  const inputs: string[] = []
  new SimulatedInput(e=>inputs.push(e.source)).inject({
    epoch:0,onsetFrame:20,emittedFrame:120,hz:110,rmsDbfs:-24,confidence:1,gap:false
  })
  expect(inputs).toEqual(['simulated'])
})

it('preserves the remaining fraction of a count-in without a second accent', async()=>{
  const sink = new Sink()
  const t = new PracticeTransport(fixture(),sink)
  await t.play()
  sink.advanceTo(.41)
  t.setRate(.5)
  expect(sink.events.map(e=>e.beat)).toEqual([0,1,2,3])
  expect(sink.events[1]!.time).toBeCloseTo(1.16)
  expect(t.snapshot(5.66).tick).toBeCloseTo(0)
  expect(t.snapshot(5.67).phase).toBe('running')
})

it('replaces queued beats on rate changes without a second attack',async()=>{
  const sink = new Sink()
  const t = new PracticeTransport(fixture(),sink)
  t.leadIn = false
  await t.play()
  sink.advanceTo(.72)
  t.pump()
  expect(sink.events).toHaveLength(2)
  t.setRate(.5)
  expect(sink.events).toHaveLength(1)
  sink.advanceTo(.80)
  t.pump()
  expect(sink.events[1]!.time).toBeCloseTo(.85)
  expect(sink.events[1]!.epoch).not.toBe(sink.events[0]!.epoch)
})
