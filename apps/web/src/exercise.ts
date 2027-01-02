import { STANDARD_TUNING, type GuitarString, type Finger, type Note } from '@guitar/core'

export type Stop = { finger: Finger, string: GuitarString, fret: number, barreTo?:GuitarString }
export type Grip = readonly Stop[]
export type Stroke = { string: GuitarString, fret: number, midi?: number } & Pick<Note,'incoming'|'outgoing'>
export type Step = { cue?:string, accent?:boolean, name: string, grip: Grip, strokes: Stroke[] }
export const centres = [251, 300, 347, 394, 442, 491]
export const duration = .75
export const stringsByPitch = [6,5,4,3,2,1] as const
export const pitch = (s: Stroke) => s.midi ?? (STANDARD_TUNING[s.string - 1]! + s.fret)

function stop(finger: Finger, string: GuitarString, fret: number): Stop {
  return { finger, string, fret }
}

export function pluck(grip: Grip, string: GuitarString): Stroke {
  return { string, fret: grip.find(p => p.string === string)?.fret ?? 0 }
}

const index = stop(1,2,1)
const middle = stop(2,4,2)
export const chords = [
  { name: 'C', bass: 5, grip: [index, middle, stop(3,5,3)] },
  { name: 'Am', bass: 5, grip: [index, middle, stop(3,3,2)] },
  { name: 'Fmaj7', bass: 4, grip: [index, stop(2,3,2), stop(3,4,3)] },
  { name: 'G6', bass: 6, grip: [stop(2,5,2), stop(3,6,3)] },
] as const

export const harmony: Step[] = chords.flatMap(({ name, bass, grip }) => {
  const down = stringsByPitch.filter(s => s <= bass)
  const pattern: GuitarString[][] = [[bass], down, [3], [1,2,3]]
  return pattern.map(group => ({ name, grip, strokes: group.map(s => pluck(grip, s)) }))
})

const sequence = [6,5,4,3,2,1,2,3] as const
function singles(fretted: boolean): Step[] {
  return sequence.map((string, i) => {
    const finger = (i < 4 ? i+1 : 8-i) as Finger
    const grip = fretted ? [stop(finger, string, finger)] : []
    return { name: '', grip, strokes: [pluck(grip, string)] }
  })
}


export const defaultPattern='60 62 63 50 52 53 40 42'
export function patternSteps(text:string):Step[]{
  const tokens=text.trim().split(/\s+/)
  if(!tokens.length || tokens.length%4 || tokens.length>64 || tokens.some(t=>!(/^[1-6][0-4]$/).test(t))) return []
  return tokens.map(t=>{
    const string=Number(t[0]) as GuitarString, fret=Number(t[1])
    return {name:'',grip:fret?[stop(fret as Finger,string,fret)]:[],strokes:[{string,fret}]}
  })
}
export const lessons = {
  和弦练习: harmony, 指法示范: singles(true), 空弦练习: singles(false),
  爬格子:patternSteps('61 62 63 64 51 52 53 54 41 42 43 44 31 32 33 34'),
  自定义训练:patternSteps(defaultPattern)
}
export type Mode = keyof typeof lessons
