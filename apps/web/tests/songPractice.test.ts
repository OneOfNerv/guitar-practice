import {expect,it} from 'vitest'
import {STANDARD_TUNING,type GuitarString,type PracticeScore} from '@guitar/core'
import {chordPractice} from '../src/library/songPractice'
import {fingering,changeHints} from '../src/library/fingering'
import {interpolate,targets} from '../src/pose'

function score(pattern:[GuitarString,number][]):PracticeScore{
  const end=pattern.length*480
  return {id:'user',schema:1,trackId:'3',capo:2,tuning:[...STANDARD_TUNING],warnings:[],
    bars:[{id:'1',sourceBar:1,num:4,den:4,start:0,end}],tempos:[{tick:0,bpm:95}],
    targets:pattern.map(([string,fret],i)=>({
      id:'n'+i,sourceBar:1,start:i*480,end:(i+1)*480,grade:'single',
      notes:[{string,fret,midi:STANDARD_TUNING[string-1]!+2+fret,end:(i+1)*480,tieIn:false}]
    }))}
}
it('projects picked shapes onto the original timeline, including a mid-bar bass change and capo',()=>{
  const original=score([[5,3],[4,2],[3,0],[4,2],[6,3],[4,0],[2,0],[4,0]])
  const copy=structuredClone(original)
  const result=chordPractice(original)
  expect(result.score.targets.map(t=>[t.start,t.end,t.chordLabel,t.notes.map(n=>n.string)])).toEqual([
    [0,1920,'D',[5,4,3]],[1920,3840,'A',[6,4,2]]
  ])
  expect([...result.inferred]).toEqual(['n0','n4'])
  expect(result.playback.targets.map(t=>t.notes)).toEqual(original.targets.map(t=>t.notes))
  expect(result.playback.targets.map(t=>t.start)).toEqual(original.targets.map(t=>t.start))
  expect(result.shapes.map(t=>t.id)).toEqual(['n0','n0','n0','n0','n4','n4','n4','n4'])
  expect(result.playback.targets.filter(t=>t.chordLabel)).toHaveLength(2)
  expect(result.score.targets[0]!.notes.every(n=>n.end===1920)).toBe(true)
  expect(result.score.tempos).toEqual(original.tempos)
  expect(original).toEqual(copy)
})
it('keeps named simultaneous notes, with silence for isolated notes, rests and dead strings',()=>{
  const original=score([[1,0],[2,1],[3,0],[4,0]])
  const chord=original.targets[1]!
  chord.chordLabel='原谱标注'
  chord.notes.push({...original.targets[0]!.notes[0]!,end:960})
  original.targets[2]!.notes=[]
  original.targets[3]!.notes[0]!.technique='dead'
  const {score:practice,inferred}=chordPractice(original)
  expect(practice.targets.map(t=>[t.start,t.end,t.chordLabel])).toEqual([
    [0,480,undefined],[480,960,'原谱标注'],[960,1920,undefined]
  ])
  expect(inferred.size).toBe(0)
})
it('never constructs a grip across a bar line or a fret change on one string',()=>{
  const original=score([[1,0],[2,1],[2,3],[3,0],[4,0]])
  original.bars[0]!.end=1920
  original.bars.push({id:'2',start:1920,end:2400,num:1,den:8})
  expect(chordPractice(original).score.targets.map(t=>[t.start,t.grade])).toEqual([[0,'rest'],[1920,'rest']])
})

const handFor=(pattern:[GuitarString,number][])=>fingering(score(pattern).targets.flatMap(t=>t.notes))
it('keeps a muted bass attack and the following dyad, without fretting the dead string',()=>{
  const original=score([[6,0],[4,2],[3,2],[4,2]])
  const first=original.targets[0]!
  first.grade='display'
  first.notes[0]!.technique='dead'
  const {playback,shapes}=chordPractice(original)
  expect(playback.targets.map(t=>t.id)).toEqual(original.targets.map(t=>t.id))
  expect(new Set(shapes).size).toBe(1)
  expect(shapes[0]!.notes.map(n=>n.string)).toEqual([4,3])
})
it('keeps shared fingers planted, explains the next move and leaves open strings free',()=>{
  const a=handFor([[5,3],[4,2],[3,0],[2,1],[1,0]])
  const b=handFor([[5,0],[4,2],[3,2],[2,1],[1,0]])
  expect(a.source).toBe('建议指法')
  expect(a.grip).toHaveLength(3)
  expect(changeHints(a,b)).toEqual(['食指不动','中指不动','无名指移到 3 弦 2 品'])
  const open=handFor([[3,0],[1,0]])
  expect(open.source).toBe('全部空弦')
  expect(changeHints(b,open)).toEqual(['抬起食指','抬起中指','抬起无名指'])
})
it('respects original fingers and keeps high positions relative to the four visible frets',()=>{
  const notes=score([[5,7],[3,9]]).targets.flatMap(t=>t.notes)
  notes[0]!.finger=1
  notes[1]!.finger=4
  const hand=fingering(notes)
  expect(hand.source).toBe('原谱指法')
  expect(hand.base).toBe(5)
  expect(hand.display.map(p=>[p.finger,p.fret])).toEqual([[1,2],[4,4]])
  expect(hand.grip.map(p=>p.fret)).toEqual([7,9])
  expect(handFor([[6,1],[1,8]]).source).toBe('仅示弦品')
})
it('models a barre with a single straightened finger without covering a sounding open string',()=>{
  const f=handFor([[6,1],[5,3],[4,3],[3,2],[2,1],[1,1]])
  expect(f.grip).toHaveLength(4)
  expect(f.grip[0]).toEqual({finger:1,fret:1,string:6,barreTo:1})
  const open=handFor([[6,1],[3,0],[2,1]])
  expect(open.grip.every(p=>!p.barreTo)).toBe(true)
  const a=targets(open.grip),b=targets(f.grip)
  expect(b.pads[0]!.barre).toBeGreaterThan(200)
  const mid=interpolate(a,b,.5)
  expect(mid.pads[0]!.barre).toBeGreaterThan(0)
  expect(mid.pads[0]!.barre).toBeLessThan(b.pads[0]!.barre)
})
