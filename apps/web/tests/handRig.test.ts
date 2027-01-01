import { expect, it } from 'vitest'
import { chords, type Grip } from '../src/exercise'
import { fretRig, pickRig, type Digit, type PickTip } from '../src/handRig'
import { interpolate, targets } from '../src/pose'

function lengths({joints}:Digit) {
  return joints.slice(1).map((joint,i)=>joint.distanceTo(joints[i]!))
}

it('keeps phalanges rigid through lifts and preserves common C and Am contacts',()=>{
  const initial=targets(chords[0].grip)
  const bones=fretRig(initial).fingers.map(lengths)
  for(let step=0;step<=20;step++){
    const pose=interpolate(initial,targets(chords[1].grip),step/20)
    const {fingers}=fretRig(pose)
    fingers.forEach((finger,i)=>{
      const tip=finger.joints[3]
      const contact=i<2?initial.pads[i]!:pose.pads[i]!
      expect(tip.x).toBe(contact.x)
      expect(tip.y).toBe(contact.y)
      lengths(finger).forEach((length,j)=>expect(length).toBeCloseTo(bones[i]![j]!,5))
    })
  }
})

it('straightens the index across a barre without moving the pad',()=>{
  const grip:Grip=[{finger:1,string:6,fret:1,barreTo:1}]
  const pose=targets(grip)
  const {joints}=fretRig(pose).fingers[0]!
  for(const joint of joints)expect(joint.x).toBe(pose.pads[0]!.x)
  expect(joints[3].y).toBe(pose.pads[0]!.y)
  expect(joints[1].z-joints[3].z).toBeLessThan(3)
})

it('places the picking index on each swept string with a moving wrist',()=>{
  const tips:PickTip[]=[
    {finger:'I',x:104,fy:0,lift:0},{finger:'M',x:145,fy:112,lift:27},
    {finger:'A',x:175,fy:132,lift:27},{finger:'C',x:209,fy:129,lift:27},
    {finger:'P',x:74,fy:51,lift:12}
  ]
  const rest=lengths(pickRig(tips,0).fingers[0]!)
  for(const y of [20,48,76,104,132,160]){
    const wrist=(y-104)*.67
    tips[0]!.fy=y-wrist
    const {fingers}=pickRig(tips,wrist)
    const index=fingers[0]!
    expect(index.joints[3].y).toBeCloseTo(y)
    expect(index.joints[3].x).toBe(104)
    lengths(index).forEach((length,i)=>expect(length).toBeCloseTo(rest[i]!,5))
  }
})
