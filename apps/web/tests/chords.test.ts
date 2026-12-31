import { describe, expect, it } from 'vitest'
import { render } from '../src/acoustic'
import { chords, harmony, pitch, duration, lessons } from '../src/exercise'
import { targets, interpolate } from '../src/pose'

describe('chord practice', () => {
  it('strums the voiced strings only, in picking order', () => {
    expect(harmony.filter((_,i) => i%4 === 1).map(s => s.strokes.map(pitch))).toEqual([
      [48,52,55,60,64], [45,52,57,60,64], [53,57,60,64], [43,47,50,55,59,64],
    ])
    for (const [index, chord] of chords.entries()) {
      expect(harmony[4*index+3]!.strokes.map(n => n.string)).toEqual([1,2,3])
      expect(new Set(chord.grip.map(p => p.finger)).size).toBe(chord.grip.length)
    }
  })

  it('anchors shared fingers through C to Am while the ring finger lifts and lands', () => {
    const from = targets(chords[0].grip)
    const to = targets(chords[1].grip)
    for (const t of [0,.1,.5,.9,1]) {
      const pose = interpolate(from,to,t)
      expect(pose.pads.slice(0,2)).toEqual(from.pads.slice(0,2))
      if (t === .5) expect(pose.pads[2]!.lift).toBeGreaterThan(60)
    }
    expect(interpolate(from,to,1)).toEqual(to)
  })

  it.each([44100,48000])('renders finite, unclipped PCM and a tuned C3 bass at %i Hz', rate => {
    const pcm = render(harmony,rate)
    expect(pcm.length).toBe(16*duration*rate)
    expect(pcm.every(x => Number.isFinite(x) && Math.abs(x)<1)).toBe(true)
    expect(Math.abs(pcm.at(-1)!)).toBeLessThan(.001)
    const strength = (hz:number) => {
      let x=0, y=0
      for(let i=rate*.1;i<rate*.7;i++) {
        const w=2*Math.PI*hz*i/rate
        x+=pcm[i]!*Math.cos(w)
        y+=pcm[i]!*Math.sin(w)
      }
      return Math.hypot(x,y)
    }
    expect(strength(130.81)).toBeGreaterThan(Math.max(strength(123.47),strength(138.59))*5)
    expect(render(lessons.空弦练习,rate)).toHaveLength(6*rate)
  })
})

it('changes loop length without transposing the attack', () => {
  const rate = 44100
  const normal = render(lessons.空弦练习, rate)
  const slow = render(lessons.空弦练习, rate, 1.5)
  expect(slow).toHaveLength(12 * rate)
  expect(slow.slice(0,1024)).toEqual(normal.slice(0,1024))
  expect(render(harmony.slice(4,8),rate,.375)).toHaveLength(1.5 * rate)
})
