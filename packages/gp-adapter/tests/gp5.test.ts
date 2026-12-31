import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { importer,model } from '@coderline/alphatab/core'
import { PracticeTransport, TempoMap, type Cue } from '@guitar/core'
import { readGp5 } from '../src'

const bytes=readFileSync(new URL('./study.gp5',import.meta.url))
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
