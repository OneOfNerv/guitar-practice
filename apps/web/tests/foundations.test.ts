import {expect, it} from 'vitest'
import {foundations} from '../src/drills/foundations'

const stepsFor=(title:string)=>foundations.find(d=>d.title===title)!.steps
const stringsFor=(title:string)=>stepsFor(title).map(s=>s.strokes[0]!.string)

it('uses distinct complete bars with a playable single note and an action on every subdivision',()=>{
  const content=new Set<string>()
  for(const {steps,division=1} of foundations){
    expect(steps.length%(division*4)).toBe(0)
    expect(steps.length).toBeGreaterThanOrEqual(8*division)
    content.add(JSON.stringify(steps.map(s=>s.strokes)))
    for(const {cue,strokes,grip} of steps){
      expect(cue).toBeTruthy()
      expect(strokes).toHaveLength(1)
      const {string,fret}=strokes[0]!
      const contact=grip.find(p=>p.string===string)
      expect(contact?.fret??0).toBe(fret)
      expect(contact?.finger??0).toBe(fret)
      expect(new Set(grip.map(p=>p.finger)).size).toBe(grip.length)
      expect(new Set(grip.map(p=>p.string)).size).toBe(grip.length)
    }
  }
  expect(content.size).toBe(foundations.length)
})

it('keeps a left-hand anchor in place during adjacent open notes and finger changes',()=>{
  for(const [i,step] of stepsFor('邻弦清音').entries()){
    const anchor=i<8?2:3
    expect(step.grip).toEqual([{string:anchor,fret:anchor-1,finger:anchor-1}])
    if(i%2){
      expect(Math.abs(step.strokes[0]!.string-anchor)).toBe(1)
      expect(step.strokes[0]!.fret).toBe(0)
    }
  }
  for(const step of stepsFor('食指固定换指')){
    expect(step.grip).toContainEqual({finger:1,string:2,fret:1})
  }
})

it('changes the picking direction on every note even across three-note string groups',()=>{
  const strokes=stepsFor('每弦三音换向')
  expect(strokes.filter((_,i)=>i%3===0).map(s=>s.strokes[0]!.string)).toEqual([4,3,2,1,1,2,3,4])
  for(const {title,steps} of foundations.filter(d=>d.steps[0]!.cue?.includes('拨'))){
    const up=title==='上拨起拍'
    steps.forEach((s,i)=>expect(s.cue).toBe((i%2===0)===up?'↑ 上拨':'↓ 下拨'))
  }
  const jumps=stringsFor('隔弦跳拨')
  for(let i=0;i<jumps.length;i+=2)expect(jumps[i]!-jumps[i+1]!).toBe(2)
})

it('alternates the thumb independently of a reversing upper voice',()=>{
  const strings=stringsFor('拇指与高音轮换')
  expect(strings.filter((_,i)=>i%2===0)).toEqual([6,4,6,4,6,4,6,4,5,4,5,4,5,4,5,4])
  expect(strings.filter((_,i)=>i%2===1)).toEqual([3,2,1,2,1,2,3,2,3,2,1,2,1,2,3,2])
})
