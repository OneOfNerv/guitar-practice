export * from './contracts'
export * from './clock'

export const TICKS_PER_QUARTER = 960
export const STANDARD_TUNING = [64, 59, 55, 50, 45, 40] as const

export function frequencyHz(midi: number): number {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) {
    throw new RangeError('MIDI note must be an integer in [0, 127]')
  }
  return 440 * 2 ** ((midi - 69) / 12)
}
