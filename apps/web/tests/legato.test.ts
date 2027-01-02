import {expect,it} from 'vitest'
import type {Connection,Target} from '@guitar/core'
import {connectedHand} from '../src/library/fingering'
import {connectedPose,targets} from '../src/pose'
import {picking} from '../src/picking'

function pair(kind:Connection['kind'],from:number,to:number){
  const link={kind,from,to,start:0,end:480}
  const pose=(fret:number)=>targets(connectedHand({string:4,fret},link).display)
  const target:Target={id:'landing',sourceBar:1,start:480,end:960,grade:'single',
    notes:[{string:4,fret:to,midi:50+to,tieIn:false,incoming:link}]}
  return {target,from:pose(from),to:pose(to),mid:connectedPose(pose(from),pose(to),.5,kind)}
}

it('slides with one finger in contact, and only re-picks a shift slide',()=>{
  for(const kind of ['slide','shift'] as const){
    const {target,from,to,mid}=pair(kind,8,5)
    const pad=mid.pads.find(p=>p.press)!
    expect(pad).toMatchObject({lift:0,press:1})
    expect(pad.x).toBeCloseTo((from.pads.find(p=>p.press)!.x+to.pads.find(p=>p.press)!.x)/2)
    expect(picking(target).contacts).toHaveLength(kind==='slide'?0:1)
  }
})

it('keeps the low finger planted through a hammer and pull and only picks other strings',()=>{
  for(const kind of ['hammer','pull'] as const){
    const {target,mid,from}=kind==='hammer'?pair(kind,2,4):pair(kind,4,2)
    expect(mid.pads[0]).toEqual(from.pads[0])
    if(kind==='hammer')expect(mid.pads[2]!.lift).toBeGreaterThan(60)
    else expect(mid.pads[2]!.y).toBeLessThan(from.pads[2]!.y)
    expect(picking(target).contacts).toHaveLength(0)
    target.notes.push({string:1,fret:0,midi:64,tieIn:false})
    expect(picking(target).contacts.map(n=>n.string)).toEqual([1])
  }
})
