export function frequencyHz(midi: number): number {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) {
    throw new RangeError('MIDI note must be an integer in [0, 127]')
  }
  return 440 * 2 ** ((midi - 69) / 12)
}
