import {expect,it} from 'vitest'
import type {Target,GuitarString} from '@guitar/core'
import {picking} from '../src/picking'
import {lessonScore} from '../src/lesson'
import {lessons} from '../src/exercise'

function target(...strings:GuitarString[]):Target{
  return {id:'a',sourceBar:1,start:0,end:480,grade:'display',
    notes:strings.map(string=>({string,fret:0,midi:52,tieIn:false}))}
}
it('assigns PIMA to single notes and shows muted attacks without re-plucking ties',()=>{
  const strings=[6,5,4,3,2,1] as const
  expect(strings.map(s=>picking(target(s)).contacts[0]!.finger)).toEqual(['P','P','P','I','M','A'])
  const t=target(1,2)
  t.notes[0]!.tieIn=true
  t.notes[1]!.technique='dead'
  expect(picking(t).contacts).toEqual([{string:2,finger:'M'}])
  expect(picking(t).label).toContain('闷拨')
  expect(picking(target()).label).toBe('休止')
})
it('keeps original fingers, chooses distinct fingers for simultaneous strings and respects sweep order',()=>{
  const t=target(1,5,4)
  t.notes[0]!.pickingFinger='M'
  expect(picking(t).contacts).toEqual([{string:5,finger:'P'},{string:4,finger:'I'},{string:1,finger:'M'}])
  t.direction='up'
  expect(picking(t).contacts.map(c=>c.string)).toEqual([1,4,5])
  expect(picking(t).source).toBe('原谱')
  expect(t.notes.map(n=>n.string)).toEqual([1,5,4])
})
it('shows the actual stroke directions of chord and alternate finger drills',()=>{
  const classic=lessonScore('test',lessons.和弦练习)
  expect(picking(classic.targets[1]!,true).direction).toBe('down')
  expect(picking(classic.targets[3]!,true).direction).toBe('up')
  const alternate=lessonScore('test',lessons.空弦练习.map((s,i)=>({...s,cue:i%2?'右中指':'右食指'})))
  expect(alternate.targets.map(t=>picking(t,true).contacts[0]!.finger).join('')).toBe('IMIMIMIM')
})
