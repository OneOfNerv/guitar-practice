// AudioContext implements this read-only port directly. Time is in seconds.
export interface AudioClock {
  readonly currentTime: number
}

export class VirtualClock implements AudioClock {
  #seconds = 0

  get currentTime(): number {
    return this.#seconds
  }

  advanceBy(seconds: number): void {
    this.advanceTo(this.#seconds + seconds)
  }

  advanceTo(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < this.#seconds) {
      throw new RangeError('Clock time must be finite and monotonic')
    }
    this.#seconds = seconds
  }
}
