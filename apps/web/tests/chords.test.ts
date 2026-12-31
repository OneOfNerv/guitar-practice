import { describe, expect, it } from 'vitest'
import { render, renderClicks } from '../src/acoustic'
import { chords, harmony, pitch, duration, lessons } from '../src/exercise'
import { targets, interpolate, transitionSeconds, fretWire, contactX } from '../src/pose'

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

it('unloads the moving finger before travel and seats it at the beat', () => {
  const a = targets(chords[0].grip)
  const b = targets(chords[1].grip)
  const start = interpolate(a,b,.16).pads[2]!
  expect(start.press).toBeLessThan(1)
  expect(start.x).toBe(a.pads[2]!.x)
  const airborne = interpolate(a,b,.5).pads[2]!
  expect(airborne.press).toBe(0)
  expect(airborne.lift).toBeGreaterThan(60)
  for (const from of chords) for (const to of chords) {
    expect(transitionSeconds(from.grip,to.grip,.375)).toBeLessThan(.19)
    expect(interpolate(targets(from.grip),targets(to.grip),1)).toEqual(targets(to.grip))
  }
})

it.each([40,85,160])('places accented clicks at the rounded sample offsets for %i BPM', bpm => {
  const rate = 44100
  const length = Math.round(8*rate*60/bpm)
  const clicks = renderClicks(length,8,rate)
  const peaks = Array.from({length:8},(_,i) => {
    const onset = Math.round(length*i/8)
    expect(clicks[onset]).toBe(0)
    expect(clicks[onset+1]).toBeGreaterThan(0)
    expect(clicks[onset+rate/10]).toBe(0)
    return Math.max(...clicks.slice(onset,onset+3000))
  })
  expect(peaks[0]).toBeGreaterThan(peaks[1]!*1.3)
  expect(peaks.slice(4)).toEqual(peaks.slice(0,4))
})

it('keeps fingertips apart while anchoring contacts in their frets',()=>{
  for (let fret=1;fret<=12;fret++) {
    expect(contactX(fret)).toBeGreaterThan(fretWire(fret-1))
    expect(contactX(fret)).toBeLessThan(fretWire(fret))
  }
  expect(fretWire(12)-fretWire(0)).toBeCloseTo(1750)
  for (const from of chords) for (const to of chords) {
    const a = targets(from.grip), b = targets(to.grip)
    for (let f=0;f<=30;f++) {
      const pose = interpolate(a,b,f/30)
      pose.pads.forEach((p,i)=>{
        for (const q of pose.pads.slice(i+1))
          expect(Math.hypot(p.x-q.x,p.y-q.y,p.lift-q.lift)).toBeGreaterThan(71.99)
      })
    }
  }
})
