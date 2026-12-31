import { describe, expect, it } from 'vitest'
import { frequencyHz, STANDARD_TUNING, VirtualClock, type AudioClock } from '../src'

describe('virtual audio time', () => {
  it('moves only on explicit steps and accepts an exact boundary', () => {
    const clock = new VirtualClock()
    const reader: AudioClock = clock
    expect(reader.currentTime).toBe(0)
    clock.advanceBy(0.025)
    clock.advanceBy(0.075)
    expect(reader.currentTime).toBeCloseTo(0.1)
    clock.advanceTo(1.5)
    clock.advanceTo(1.5)
    expect(reader.currentTime).toBe(1.5)
    expect(new VirtualClock().currentTime).toBe(0)
  })

  it.each([-1, NaN, Infinity, -Infinity])('rejects invalid steps (%s) atomically', step => {
    const clock = new VirtualClock()
    clock.advanceTo(2)
    expect(() => clock.advanceBy(step)).toThrow(RangeError)
    expect(() => clock.advanceTo(step)).toThrow(RangeError)
    expect(clock.currentTime).toBe(2)
  })
})

it('maps high to low open strings at A4 = 440 Hz', () => {
  expect(STANDARD_TUNING.map(midi => frequencyHz(midi).toFixed(2)))
    .toEqual(['329.63', '246.94', '196.00', '146.83', '110.00', '82.41'])
  expect(frequencyHz(69)).toBe(440)
  for (const midi of [-1, 128, 1.5, NaN]) expect(() => frequencyHz(midi)).toThrow()
})
