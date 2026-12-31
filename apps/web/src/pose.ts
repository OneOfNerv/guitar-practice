import { centres, type Grip } from './exercise'

export const colors = ['#ec9513','#ef6052','#008caa','#8551d2']

export function targets(grip: Grip) {
  const stops = grip.map(p => {
    // Offset adjacent fingertips within fret two for Am, keeping the
    // common middle finger planted through the C -> Am transition.
    let x = [987,1168,1348,1515][p.fret-1]!
    if (p.fret === 2 && p.string === 4) x = 1126
    if (p.fret === 2 && p.finger === 3) x = 1190
    return { ...p, x, y: centres[p.string-1]! }
  })
  const average = stops.reduce((sum,p) => sum + p.x - (p.finger-2.5)*106,0) / Math.max(stops.length,1)
  const centre = Math.min(1350,Math.max(1150,average))
  // The little finger rests closer to the strings as the hand reaches across.
  const reach = stops.reduce((sum,p) => sum + p.y,0) / Math.max(1,stops.length)
  const roll = Math.max(-1, Math.min(1,(reach-335)/155))
  const pads = [1,2,3,4].map(finger => {
    const p = stops.find(s => s.finger === finger)
    return p ? { x:p.x,y:p.y,press:1,lift:0 } :
      { x:centre + (finger-2.5)*124,y:[238,260,246,221][finger-1]! + roll*30,press:0,lift:38 }
  })
  return { centre,pads,roll }
}
export type Pose = ReturnType<typeof targets>

const mix = (a:number,b:number,t:number) => a+(b-a)*t
function ease(x:number) {
  const t = Math.max(0,Math.min(1,x))
  return t*t*t*(10+t*(-15+6*t))
}

export function interpolate(from:Pose,to:Pose,t:number): Pose {
  if (t >= 1) return to
  if (t <= 0) return from
  const wrist = ease((t-.06)/.88)
  return {
    centre: mix(from.centre,to.centre,wrist),
    roll: mix(from.roll,to.roll,wrist),
    pads: from.pads.map((p,i) => {
      const q = to.pads[i]!
      const distance = Math.hypot(q.x-p.x,q.y-p.y)
      if (distance === 0 && p.press === q.press && p.lift === q.lift) return p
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
        press:p.press*(1-ease(u/.27)) + q.press*ease((u-.74)/.26),
      }
    }),
  }
}

export function transitionSeconds(from: Grip, to: Grip, period = .75) {
  const a = targets(from)
  const b = targets(to)
  const distance = Math.max(...a.pads.map((p,i) =>
    Math.hypot(b.pads[i]!.x-p.x,b.pads[i]!.y-p.y)))
  return Math.min(period*.48, .185 + distance*.00045, .34)
}
