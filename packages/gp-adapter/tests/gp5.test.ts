import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { importer,model } from '@coderline/alphatab/core'
import { PracticeTransport, TempoMap, type Cue } from '@guitar/core'
import { readGp5 } from '../src'

const bytes=readFileSync(new URL('./study.gp5',import.meta.url))
it('keeps same-string connections separate on each repeat, including a trailing H/P mark',()=>{
  const parsed=importer.ScoreLoader.loadScoreFromBytes(bytes)
  const beats=parsed.tracks[0]!.staves[0]!.bars[2]!.voices[0]!.beats
  const a=beats[0]!.notes[0]!, b=beats[1]!.notes[0]!, c=beats[2]!.notes[0]!
  a.fret=2
  b.fret=5
  a.slideOutType=model.SlideOutType.Legato
  a.slideTarget=b
  b.slideOrigin=a
  c.isHammerPullOrigin=true
  const loader=vi.spyOn(importer.ScoreLoader,'loadScoreFromBytes').mockReturnValueOnce(parsed)
  try{
    const {targets}=readGp5(bytes).convert(0,'test')
    for(const i of [3,10]){
      const start=targets[i]!.start
      const first=targets[i]!.notes[0]!, middle=targets[i+1]!.notes[0]!, last=targets[i+2]!.notes[0]!
      expect(first.outgoing).toEqual({kind:'slide',from:2,to:5,start,end:start+320})
      expect(middle.incoming).toEqual(first.outgoing)
      expect(last.incoming).toMatchObject({kind:'pull',from:5,to:0,inferred:true})
      expect(targets.slice(i,i+3).map(t=>t.grade)).toEqual(['single','single','single'])
    }
  }finally{loader.mockRestore()}
})
it('uses a written hammer then pull without adding an inferred attack',()=>{
  const parsed=importer.ScoreLoader.loadScoreFromBytes(bytes)
  const beats=parsed.tracks[0]!.staves[0]!.bars[2]!.voices[0]!.beats
  beats[1]!.notes[0]!.fret=2
  for(const i of [0,1]){
    const a=beats[i]!.notes[0]!,b=beats[i+1]!.notes[0]!
    a.isHammerPullOrigin=true
    a.hammerPullDestination=b
    b.hammerPullOrigin=a
  }
  const loader=vi.spyOn(importer.ScoreLoader,'loadScoreFromBytes').mockReturnValueOnce(parsed)
  try{
    const {targets}=readGp5(bytes).convert(0,'test')
    expect(targets.slice(3,6).map(t=>t.notes[0]!.incoming?.kind)).toEqual([undefined,'hammer','pull'])
    expect(targets[4]!.notes[0]!.incoming?.inferred).toBeUndefined()
  }finally{loader.mockRestore()}
})
it('uses an explicit first-beat tempo instead of the duplicated GP5 header',()=>{
  const parsed=importer.ScoreLoader.loadScoreFromBytes(bytes)
  const changes=parsed.masterBars[0]!.tempoAutomations
  const change=new model.Automation()
  change.value=67
  change.ratioPosition=0
  changes.splice(1,0,change)
  const loader=vi.spyOn(importer.ScoreLoader,'loadScoreFromBytes').mockReturnValueOnce(parsed)
  try{
    const file=readGp5(bytes)
    expect(file.info).toMatchObject({initialBpm:67,meter:'4/4'})
    const map=new TempoMap(file.convert(0,'test').tempos)
    expect(map.bpmAt(0)).toBe(67)
    expect(map.bpmAt(5279)).toBe(67)
    expect(map.bpmAt(5280)).toBe(120)
    expect(map.bpmAt(8160)).toBe(67)
  }finally{loader.mockRestore()}
})
it('keeps a chord name over a rest without creating an attack',()=>{
  const parsed=importer.ScoreLoader.loadScoreFromBytes(bytes)
  const staff=parsed.tracks[0]!.staves[0]!
  const chord=new model.Chord()
  chord.name='G'
  staff.addChord('g',chord)
  staff.bars[1]!.voices[0]!.beats.at(-1)!.chordId='g'
  const loader=vi.spyOn(importer.ScoreLoader,'loadScoreFromBytes').mockReturnValueOnce(parsed)
  try{
    const target=readGp5(bytes).convert(0,'test').targets[2]!
    expect(target).toMatchObject({chordLabel:'G',grade:'rest',notes:[]})
  }finally{loader.mockRestore()}
})
it('keeps GP5 chord diagrams separate from the played notes',()=>{
  const parsed=importer.ScoreLoader.loadScoreFromBytes(bytes)
  const staff=parsed.tracks[0]!.staves[0]!
  const chord=new model.Chord()
  chord.name='C'
  chord.strings=[-1,3,2,0,1,0]
  staff.addChord('diagram',chord)
  staff.bars[0]!.voices[0]!.beats[0]!.chordId='diagram'
  const loader=vi.spyOn(importer.ScoreLoader,'loadScoreFromBytes').mockReturnValueOnce(parsed)
  try{
    const first=readGp5(bytes).convert(0,'test').targets[0]!
    expect(first.chordFrets).toEqual([0,1,0,2,3,-1])
    expect(first.notes).toHaveLength(1)
  }finally{loader.mockRestore()}
})
it('preserves GP5 thumb, right-hand fingers, stroke and brush direction',()=>{
  const parsed=importer.ScoreLoader.loadScoreFromBytes(bytes)
  const bars=parsed.tracks[0]!.staves[0]!.bars
  const first=bars[0]!.voices[0]!.beats[0]!
  first.notes[0]!.rightHandFinger=model.Fingers.Thumb
  const chord=bars[1]!.voices[0]!.beats[0]!
  chord.brushType=model.BrushType.BrushUp
  const lead=bars[2]!.voices[0]!.beats[0]!
  lead.pickStroke=model.PickStroke.Down
  lead.notes[0]!.rightHandFinger=model.Fingers.MiddleFinger
  const loader=vi.spyOn(importer.ScoreLoader,'loadScoreFromBytes').mockReturnValueOnce(parsed)
  try{
    const {targets}=readGp5(bytes).convert(0,'test')
    expect(targets[0]!.notes[0]!.pickingFinger).toBe('P')
    expect(targets[1]!.direction).toBe('up')
    expect(targets[3]!.direction).toBe('down')
    expect(targets[3]!.notes[0]!.pickingFinger).toBe('M')
  }finally{loader.mockRestore()}
})
it('retains explicit left-hand fingers on fretted notes only',()=>{
  const parsed=importer.ScoreLoader.loadScoreFromBytes(bytes)
  for(const bar of parsed.tracks[0]!.staves[0]!.bars)
    for(const voice of bar.voices)for(const beat of voice.beats)
      for(const note of beat.notes)note.leftHandFinger=model.Fingers.AnnularFinger
  const loader=vi.spyOn(importer.ScoreLoader,'loadScoreFromBytes').mockReturnValueOnce(parsed)
  try{
    const score=readGp5(bytes).convert(0,'test')
    expect(score.targets[0]!.notes[0]!.finger).toBeUndefined()
    expect(score.targets[1]!.notes[0]!.finger).toBe(3)
  }finally{loader.mockRestore()}
})
it('keeps notes flagged as empty in both pickup timing and regular bars',()=>{
  const original=readGp5(bytes).convert(0,'test')
  const parsed=importer.ScoreLoader.loadScoreFromBytes(bytes)
  for (const bar of parsed.tracks[0]!.staves[0]!.bars) {
    for (const voice of bar.voices) for (const beat of voice.beats) {
      if (beat.notes.length) beat.isEmpty=true
    }
  }
  const loader=vi.spyOn(importer.ScoreLoader,'loadScoreFromBytes').mockReturnValueOnce(parsed)
  try {
    expect(readGp5(bytes).convert(0,'test')).toEqual(original)
  } finally { loader.mockRestore() }
})
it('maps independent GP5 fixture to concert pitch, absolute ticks and voice durations',()=>{
  const file=readGp5(bytes)
  expect(file.info.tracks.map(t=>t.name)).toEqual(['Lead','Open'])
  const score=file.convert(0,'test')
  expect(score.tuning).toEqual([64,59,55,50,45,38])
  expect(score.capo).toBe(2)
  expect(score.bars.map(b=>[b.id,b.start,b.end])).toEqual([
    ['1-1',0,480],['2-1',480,4320],['3-1',4320,8160],['2-2',8160,12000],['3-2',12000,15840]
  ])
  expect(score.targets.slice(0,8).map(t=>[t.start,t.end,t.grade,t.notes.map(n=>[n.string,n.fret,n.midi,n.end])])).toEqual([
    [0,480,'single',[[1,0,66,480]]],
    [480,2400,'display',[[6,3,43,2400],[2,1,62,1440]]],
    [2400,4320,'rest',[]],
    [4320,4640,'single',[[3,0,57,4640]]],
    [4640,4960,'single',[[3,0,57,4960]]],
    [4960,5280,'single',[[3,0,57,5280]]],
    [5280,6240,'single',[[4,0,52,6240]]],
    [6240,8160,'display',[[5,0,47,8160]]]
  ])
  expect(score.targets).toHaveLength(15)
  expect(score.tempos.map(t=>[t.tick,t.bpm])).toEqual([[0,80],[5280,120],[8160,80],[12960,120]])
  expect(new TempoMap(score.tempos).seconds(15840)).toBeCloseTo(10.875)
  expect(file.convert(1,'b').targets[0]!.notes[0]).toMatchObject({string:6,midi:40})
})
it('schedules a selected bar with triplets and a tempo change across loop seams',async()=>{
  const cues:Cue[]=[]
  const t=new PracticeTransport(readGp5(bytes).convert(0,'a'),{
    currentTime:0,resume:async()=>{},cancel:()=>{},schedule:c=>cues.push(c)
  })
  t.leadIn=false
  t.setLoop({start:4320,end:8160})
  await t.play()
  t.pump(2.4)
  expect(cues.map(c=>Math.round((c.time-.035)*1000))).toEqual([0,250,500,750,1250,2250])
  expect(cues[4]!.noteEnds![0]).toBeCloseTo(2.285)
})
it('rejects oversized, mislabelled and truncated files',()=>{
  expect(()=>readGp5(new Uint8Array(10485761))).toThrow(/10 MiB/)
  expect(()=>readGp5(new Uint8Array(30))).toThrow(/Guitar Pro/)
  expect(()=>readGp5(bytes.subarray(0,35))).toThrow()
})

it('requires written-order consent for GP5.00 alternate endings',()=>{
  const file=readGp5(readFileSync(new URL('./ending.gp5',import.meta.url)))
  expect(file.info.needsWritten).toBe(true)
  expect(()=>file.convert(0,'a')).toThrow(/书写顺序/)
  const score=file.convert(0,'a',true)
  expect(score.bars).toHaveLength(3)
  expect(score.warnings.join()).toContain('书写顺序')
})
