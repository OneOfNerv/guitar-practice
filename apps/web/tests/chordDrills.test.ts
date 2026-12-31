import { expect, it } from 'vitest'
import { pitch, pluck, stringsByPitch } from '../src/exercise'
import { chordDrills } from '../src/drills/chords'
import { dictionary, voicings, type ChordName } from '../src/drills/dictionary'

const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']

it('checks chord quality, bass and fingering independently of the chord labels',()=>{
  expect(new Set(dictionary.map(c=>c.name)).size).toBe(16)
  for(const {name,grip,bass} of dictionary){
    expect(new Set(grip.map(p=>p.string)).size).toBe(grip.length)
    expect(new Set(grip.map(p=>p.finger)).size).toBe(grip.length)
    expect(grip.every(p=>p.string<=bass && p.fret>0 && p.fret<=4)).toBe(true)
    const pitches=stringsByPitch.filter(s=>s<=bass).map(s=>pitch(pluck(grip,s)))
    const root=pitches[0]!
    expect(names[root%12]).toBe(name[0])
    const intervals=new Set(pitches.map(n=>(n-root)%12))
    const expected=[0,/^[A-G]m(?!aj)/.test(name)?3:4,7]
    if(name.endsWith('7'))expected.push(name.endsWith('maj7')?11:10)
    if(name.endsWith('6'))expected.push(9)
    expect(intervals,name).toEqual(new Set(expected))
  }
})

it('keeps the displayed shape for every pick and obeys sweep direction and string boundaries',()=>{
  const used=new Set<string>()
  for(const drill of chordDrills){
    expect(drill.steps.length%(4*(drill.division??1))).toBe(0)
    for(const {name,grip,strokes,cue} of drill.steps){
      used.add(name)
      const chord=voicings[name as ChordName]
      expect(grip).toEqual(chord.grip)
      expect(strokes.every(note=>note.string<=chord.bass && pluck(grip,note.string).fret===note.fret)).toBe(true)
      const strings=strokes.map(n=>n.string)
      if(cue?.startsWith('↑'))expect(strings).toEqual([1,2,3])
      else if(cue==='↓ 高三弦')expect(strings).toEqual([3,2,1])
      else if(cue?.startsWith('↓'))expect(strings).toEqual(stringsByPitch.filter(s=>s<=chord.bass))
      else if(cue?.startsWith('根音'))expect(strings).toEqual([chord.bass])
      else expect(cue).toBe('拨 '+strings[0]+' 弦')
    }
  }
  expect(used).toEqual(new Set(dictionary.map(c=>c.name)))
})

it('trains the promised anchors, alternating fifths, and accents on beats two and four',()=>{
  const steps=(title:string)=>chordDrills.find(d=>d.title===title)!.steps
  for(const [title,fingers] of [['C 与 Am 保留两指',[1,2]],['D 与 Dm 固定无名指',[3]]] as const){
    const drill=steps(title)
    expect(drill[0]!.name).not.toBe(drill[4]!.name)
    for(const finger of fingers){
      const stops=drill.map(step=>step.grip.find(p=>p.finger===finger))
      expect(stops[0]).toBeDefined()
      for(const stop of stops)expect(stop).toEqual(stops[0])
    }
  }
  const bass=steps('交替低音分解').filter((_,i)=>i%4===0).map(s=>pitch(s.strokes[0]!))
  for(let i=0;i<bass.length;i+=2)expect(bass[i+1]!-bass[i]!).toBe(7)
  const accents=steps('七和弦重拍切换')
  accents.forEach((step,i)=>expect(!!step.accent).toBe(i%4===2))
})
