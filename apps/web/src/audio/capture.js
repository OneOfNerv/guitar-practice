class Capture extends AudioWorkletProcessor {
  constructor({ processorOptions: { epoch } }) {
    super()
    this.epoch = epoch
    this.pool = Array.from({ length: 8 }, () => new Float32Array(512))
    this.used = this.drops = 0
    this.port.onmessage = ({data}) => {
      this.pipe = data
      data.onmessage = e => this.pool.push(e.data)
    }
  }
  process(inputs, outputs) {
    outputs[0][0].fill(0)
    const input = inputs[0]?.[0]
    if (!this.pipe || !input?.length) return true
    if (this.next !== undefined && currentFrame !== this.next) {
      this.used = 0
      this.drops++
    }
    this.next = currentFrame + input.length
    for (let i = 0; i < input.length; i++) {
      if (!this.block) {
        this.block = this.pool.pop()
        if (!this.block) {
          this.drops++
          break
        }
      }
      if (!this.used) this.start = currentFrame + i
      this.block[this.used++] = input[i]
      if (this.used === this.block.length) {
        this.pipe.postMessage({epoch:this.epoch, frame0:this.start, sampleRate,
          gap:this.drops > 0, drops:this.drops, pcm:this.block, pending:7-this.pool.length},
          [this.block.buffer])
        this.block = null
        this.used = this.drops = 0
      }
    }
    return true
  }
}
registerProcessor('capture', Capture)
