import { Vector3 } from 'three'
import type { Pose } from './pose'
import type { PickingFinger } from './picking'

export type Joints = [Vector3, Vector3, Vector3, Vector3]
export type Digit = { joints:Joints, radius:number, twist:number }
export type Rig = { fingers:Digit[], palm:Vector3[], depth:number }
export type PickTip = {finger:PickingFinger, x:number, fy:number, lift:number}

// Coordinates match the instrument artwork: +y down, +z towards the player.
// One flexion parameter drives both hinges. The distal joint curls less
// than the middle joint. Solve the reach before rotating into the bend plane.
export function articulate(root:Vector3, tip:Vector3, lengths:[number,number,number], side:number):Joints {
  const axis = tip.clone().sub(root)
  const reach = axis.length()
  axis.normalize()
  const up = new Vector3(side, -.18, 1)
  up.addScaledVector(axis,-up.dot(axis)).normalize()
  const [a,b,c] = lengths
  let lo=0, hi=1.84
  for(let i=0;i<13;i++){
    const angle=(lo+hi)/2
    const span=a*a+b*b+c*c+2*(a*b*Math.cos(angle)+b*c*Math.cos(.68*angle)+a*c*Math.cos(1.68*angle))
    if(span>reach*reach)lo=angle
    else hi=angle
  }
  const angle=(lo+hi)/2
  const pitch=Math.atan2(b*Math.sin(angle)+c*Math.sin(1.68*angle),
    a+b*Math.cos(angle)+c*Math.cos(1.68*angle))
  const along=(l:number,t:number)=>axis.clone().multiplyScalar(l*Math.cos(t)).addScaledVector(up,l*Math.sin(t))
  // Beyond normal reach the knuckle follows the stretch, never the contact.
  const dip=tip.clone().sub(along(c,pitch-1.68*angle))
  const pip=dip.clone().sub(along(b,pitch-angle))
  const mcp=pip.clone().sub(along(a,pitch))
  return [mcp,pip,dip,tip]
}

const fretBones:[number,number,number][]=[[165,109,80],[186,124,86],[177,116,82],[145,91,70]]
const widths=[46,47,44,38]
export function fretRig({centre,pads,roll}:Pose):Rig{
  const fingers=pads.map(({x,y,lift,press,barre},i)=>{
    const radius=widths[i]!
    const spread=i-1.5
    const baseX=centre+spread*98
    const root=new Vector3(baseX+Math.max(-38,Math.min(38,(x-baseX)*.18)),
      [84,102,111,109][i]!+roll*44,-16)
    const pad=new Vector3(x,y,radius*.82+lift-press*3)
    const lengths=fretBones[i]!
    const joints=articulate(root,pad,lengths,spread*.23)
    if(barre){
      // Flatten progressively from the tip, keeping the entire barre on the fret.
      const straight=new Vector3(0,-1,0)
      for(let j=2;j>=0;j--){
        const bone=joints[j]!,end=joints[j+1]!
        const amount=Math.min(1,barre/[190,127,46][j]!)
        bone.sub(end).normalize().lerp(straight,amount).setLength(lengths[j]!).add(end)
      }
    }
    return {radius,joints,twist:spread*.13}
  })
  // The thumb opposes the fretting fingers behind the neck.
  const palm=[new Vector3(centre+62,310,-210),new Vector3(centre+28,166,-178),
    new Vector3(centre+8,103+roll*15,-142),new Vector3(centre,74+roll*15,-94)]
  return {fingers,palm,depth:58}
}

const pickOrder:PickingFinger[]=['I','M','A','C']
export function pickRig(tips:PickTip[],wrist:number):Rig{
  const at=(x:number,y:number,z:number)=>new Vector3(x,y+wrist,z)
  const fingers=pickOrder.map((finger,i)=>{
    const {x,fy,lift}=tips.find(t=>t.finger===finger)!
    const mcp=at([152,175,199,221][i]!,[41,56,67,71][i]!,32-i*2)
    const [a,b,c]=fretBones[i]!
    const joints=articulate(mcp,at(x,fy,12+lift),[a*.273,b*.273,c*.273],.36+i*.10)
    return {radius:widths[i]!*.29,joints,twist:.12+i*.08}
  })
  const thumb=tips.find(t=>t.finger==='P')!
  const joints=articulate(at(179,-6,14),at(thumb.x,thumb.fy,15+thumb.lift),[49,39,32],-.35)
  fingers.push({radius:15.8,joints,twist:-.68})
  return {fingers,palm:[at(268,-85,6),at(244,-43,10),at(222,-8,14),at(204,21,18)],depth:20}
}
