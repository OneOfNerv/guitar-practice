import {it,expect} from 'vitest'
import {PPQ} from '@guitar/core'
import {lessonScore} from '../src/lesson'
import {byTitle,drills} from '../src/drills/catalog'
import {rhythms} from '../src/drills/rhythm'
import {buildCustom,templates} from '../src/drills/custom'
import {GuitarPlayer} from '../src/acoustic'

it('has unique addresses, complete measures and per-event cues',()=>{
  expect(byTitle.size).toBe(drills.length)
  for(const d of drills){
    const n=d.division??1
    expect(d.bpm%4).toBe(0)
    expect(d.steps.length%(4*n),d.title).toBe(0)
    expect(d.steps.every(s=>s.cue),d.title).toBe(true)
    const score=lessonScore(d.title,d.steps,undefined,n)
    expect(score.targets.at(-1)?.end).toBe(score.bars.at(-1)?.end)
    expect(score.targets.every((t,i)=>t.start===i*PPQ/n && t.end-t.start===PPQ/n)).toBe(true)
  }
})
it('schedules only quarter-note clicks, picks all sounding cells and applies accents',()=>{
  for(const d of rhythms){
    const player=new GuitarPlayer()
    player.score=lessonScore(d.title,d.steps,undefined,d.division)
    const clicks:number[]=[],picks:[number,number][]=[]
    Object.assign(player,{sound:(voice:unknown,time:number,volume:number)=>{
      if(typeof voice==='number')clicks.push(time)
      else picks.push([time,volume])
    }})
    const n=d.division??1
    d.steps.forEach((_,beat)=>player.schedule({beat,time:beat/n,end:100,countIn:false,epoch:0,iteration:0}))
    expect(clicks).toEqual(Array.from({length:d.steps.length/n},(_,i)=>i))
    expect(picks).toEqual(d.steps.flatMap((s,i)=>s.strokes.length?[[i/n,s.accent?1.45*.54:.54]]:[]))
  }
})
it('separates offbeats, displaced accents and silence',()=>{
  const events=(title:string)=>byTitle.get(title)!.steps.map(s=>s.accent?'X':s.strokes.length?'x':'-').join('')
  expect(events('纯反拍')).toBe('-X-X-X-X-X-X-X-X')
  expect(events('三三二分组')).toBe('XxxXxxXxXxxXxxXx')
  expect(events('弱起接正拍')).toBe('-------xXxxxxxxx')
  expect(events('十六分缺口').match(/-/g)).toHaveLength(8)
})
it('keeps custom silences and accents in time and rejects incomplete bars',()=>{
  for(const recipe of templates)expect(buildCustom(recipe).length).toBeGreaterThan(0)
  const recipe=templates[1]!
  expect(buildCustom(recipe)[0]?.accent).toBe(true)
  expect(buildCustom(recipe)[1]?.strokes).toHaveLength(0)
  for(const pattern of ['60 60 60 60','- - - - - - - -','!70 - - - - - - -']){
    expect(buildCustom({...recipe,pattern})).toHaveLength(0)
  }
})
