import { PracticeTransport, type PracticeScore } from '@guitar/core'
import { GuitarPlayer } from './acoustic'

// One audio context per page. A new exercise replaces the transport, while
// the synthesized samples and the user's audio route remain available.
export class PracticeSession {
  readonly player = new GuitarPlayer()
  transport: PracticeTransport
  private timer = 0
  private request = 0

  constructor(score: PracticeScore) {
    this.player.score = score
    this.transport = new PracticeTransport(score,this.player)
  }

  load(score: PracticeScore, rate: number) {
    this.stopPump()
    this.transport.dispose()
    this.player.score = score
    this.transport = new PracticeTransport(score,this.player)
    this.transport.setRate(rate)
  }

  private stopPump() {
    this.request++
    window.clearInterval(this.timer)
  }

  async play(countIn: boolean) {
    this.stopPump()
    const token = this.request
    this.player.cancel(false)
    const t = this.transport
    t.leadIn = countIn
    await t.play()
    if (token !== this.request) return
    // Only wake the scheduler. Time always comes from the audio context.
    this.timer = window.setInterval(()=>t.pump(),25)
  }

  pause() {
    this.stopPump()
    this.transport.pause()
  }

  dispose() {
    this.stopPump()
    this.transport.dispose()
    this.player.dispose()
  }
}
