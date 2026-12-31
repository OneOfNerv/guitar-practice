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
  const pads = [1,2,3,4].map(finger => {
    const p = stops.find(s => s.finger === finger)
    return p ? { x:p.x,y:p.y,press:1,lift:0 } :
      { x:centre + (finger-2.5)*124,y:196 + 10*(finger-2.5)**2,press:0,lift:0 }
  })
  return { centre,pads }
}
export type Pose = ReturnType<typeof targets>

const mix = (a:number,b:number,t:number) => a+(b-a)*t
function ease(x:number) {
  const t = Math.max(0,Math.min(1,x))
  return t*t*(3-2*t)
}

export function interpolate(from:Pose,to:Pose,t:number): Pose {
  if (t >= 1) return to
  if (t <= 0) return from
  return {
    centre: mix(from.centre,to.centre,ease(t)),
    pads: from.pads.map((p,i) => {
      const q = to.pads[i]!
      const u = Math.min(1,Math.max(0,(t-i*.035)/.895))
      const slide = ease((u-.1)/.8)
      const distance = Math.hypot(q.x-p.x,q.y-p.y)
      const arc = Math.sin(Math.PI*u)**2 * Math.min(1,distance/78)
      return {
        x:mix(p.x,q.x,slide),
        y:mix(p.y,q.y,slide) - 38*arc,
        lift:mix(p.lift,q.lift,slide) + 76*arc,
        press:mix(p.press,q.press,slide),
      }
    }),
  }
}
