import { centres, type Grip } from './exercise'
import type {Connection} from '@guitar/core'

export const colors = ['#ec9513','#ef6052','#008caa','#8551d2']

// Nut and effective scale length in the instrument artwork's coordinates.
export const fretWire = (n:number) => 830 + 3500*(1-2**(-n/12))
export function contactX(fret:number, fraction = .75) {
  return mix(fretWire(fret-1),fretWire(fret),fraction)
}

// Pan the neck to keep the four playable frets in the hand camera. The
// fret spacing shrinks geometrically, so one affine transform also maps
// the hand rig, including its animated fingertips, onto the physical frets.
export function neckView(capo:number,base:number){
  const zero=capo+base
  const scale=Math.max(.79,2**(-zero/12))
  const origin=capo?Math.min(960,fretWire(zero)):fretWire(0)
  const offset=origin-scale*fretWire(0)
  const wire=(physical:number)=>offset+scale*fretWire(physical-zero)
  return {scale,offset,wire}
}

export function targets(grip: Grip) {
  const stops = grip.map(p => {
    // Offset adjacent fingertips within fret two for Am, keeping the
    // common middle finger planted through the C -> Am transition.
    const offset = p.fret===2 && p.string===4 ? .54 : p.fret===2 && p.finger===3 ? .89 : .75
    const x = contactX(p.fret,offset)
    return { ...p, x, y: centres[p.string-1]! }
  })
  const average = stops.reduce((sum,p) => sum + p.x - (p.finger-2.5)*106,0) / Math.max(stops.length,1)
  const centre = Math.min(1350,Math.max(1150,average))
  // The little finger rests closer to the strings as the hand reaches across.
  const reach = stops.reduce((sum,p) => sum + p.y,0) / Math.max(1,stops.length)
  const roll = Math.max(-1, Math.min(1,(reach-335)/155))
  const pads = [1,2,3,4].map(finger => {
    const p = stops.find(s => s.finger === finger)
    return p ? { x:p.x,y:p.y,press:1,lift:0,barre:p.barreTo?p.y-centres[p.barreTo-1]!:0 } :
      { x:centre + (finger-2.5)*124,y:[270,307,288,242][finger-1]! + roll*28,press:0,lift:64,barre:0 }
  })
  return separate({ centre,pads,roll })
}
type Pad = {x:number,y:number,press:number,lift:number,barre:number}
export type Pose = {centre:number,roll:number,pads:Pad[]}

// Keep planted fingertips fixed. Resolve close passes by lifting the free
// finger towards the viewer instead of sliding the target off its fret.
function separate(pose:Pose): Pose {
  const order = pose.pads.map((pad,i)=>({pad,i})).sort((a,b)=>b.pad.press-a.pad.press)
  for (let i=1;i<order.length;i++) {
    const free = order[i]!
    if (free.pad.press===1) continue
    for (const other of order.slice(0,i)) {
      const p = free.pad, q = other.pad
      const clearance = free.i===3 || other.i===3 ? 72 : 79
      const d = clearance**2-(p.x-q.x)**2-(p.y-q.y)**2
      if (d>0 && (p.lift-q.lift)**2<d)
        free.pad = pose.pads[free.i] = {...p,lift:q.lift+Math.sqrt(d)}
    }
  }
  return pose
}

const mix = (a:number,b:number,t:number) => a+(b-a)*t
function ease(x:number) {
  const t = Math.max(0,Math.min(1,x))
  return t*t*t*(10+t*(-15+6*t))
}

export function interpolate(from:Pose,to:Pose,t:number): Pose {
  if (t >= 1) return to
  if (t <= 0) return from
  const wrist = ease((t-.06)/.88)
  return separate({
    centre: mix(from.centre,to.centre,wrist),
    roll: mix(from.roll,to.roll,wrist),
    pads: from.pads.map((p,i) => {
      const q = to.pads[i]!
      const distance = Math.hypot(q.x-p.x,q.y-p.y)
      if (distance === 0 && p.press === q.press && p.lift === q.lift && p.barre===q.barre) return p
      // Longer reaches start earlier. Release pressure before lateral travel,
      // then seat the fingertip before transferring pressure to the string.
      const delay = .025*i + .07*Math.max(0,1-distance/180)
      const u = (t-delay)/(1-delay-.018*(3-i))
      const travel = ease((u-.22)/.56)
      const arc = ease(u/.39) * (1-ease((u-.53)/.43))
      const height = Math.min(84,24+distance*.32) * Math.max(p.press,q.press)
      const curve = 4*travel*(1-travel)
      const bend = (i-1.5)*6*curve
      return {
        x:mix(p.x,q.x,travel) + bend,
        y:mix(p.y,q.y,travel) - height*.32*curve,
        lift:mix(p.lift,q.lift,travel) + height*arc,
        barre:mix(p.barre,q.barre,travel),
        press:p.press*(1-ease(u/.27)) + q.press*ease((u-.74)/.26),
      }
    }),
  })
}

export function connectedPose(from:Pose,to:Pose,progress:number,kind:Connection['kind']):Pose{
  const t=Math.min(1,Math.max(0,progress))
  if(t===1)return to
  const pose=interpolate(from,to,t)
  pose.pads=pose.pads.map((p,i)=>{
    const a=from.pads[i]!,b=to.pads[i]!
    if(a.press && b.press && a.y===b.y)
      return {...b,x:mix(a.x,b.x,t)}
    if(kind==='hammer' && b.press && !a.press){
      const strike=ease((t-.52)/.48)
      return {...b,x:mix(a.x,b.x,ease(t/.5)),y:mix(a.y,b.y,ease(t/.5)),
        lift:(1-strike)*(a.lift+42*Math.sin(Math.PI*t)),press:strike}
    }
    if(kind==='pull' && a.press && !b.press){
      const release=ease((t-.45)/.55)
      return {...a,x:mix(a.x,b.x,release),y:mix(a.y,b.y,release)-26*Math.sin(Math.PI*t),
        lift:release*b.lift,press:1-release}
    }
    return p
  })
  return separate(pose)
}

export function transitionSeconds(from: Grip, to: Grip, period = .75) {
  const a = targets(from)
  const b = targets(to)
  const distance = Math.max(...a.pads.map((p,i) =>
    Math.hypot(b.pads[i]!.x-p.x,b.pads[i]!.y-p.y)))
  return Math.min(period*.48, .185 + distance*.00045, .34)
}
