export type Method = 'speaker' | 'tap' | 'manual'

export function click(rate: number) {
  const n = Math.round(rate * .008)
  return Float32Array.from({length:n}, (_, i) =>
    .32 * Math.sin(Math.PI*i/n) * Math.sin(2*Math.PI*i/rate*(900+1500*i/n)))
}

// Find the strongest matching sweep, rejecting quiet or uncorrelated input.
export function echo(signal: Float32Array, pulse: Float32Array) {
  const energy = pulse.reduce((s,x) => s+x*x, 0)
  let best = 0, index = -1
  for (let i=0; i<=signal.length-pulse.length; i++) {
    let dot=0, power=0
    for (let j=0; j<pulse.length; j++) {
      const x=signal[i+j]!
      dot+=x*pulse[j]!
      power+=x*x
    }
    if (power > pulse.length*1e-6 && Math.abs(dot)>best && dot*dot > .16*energy*power) {
      best=Math.abs(dot)
      index=i
    }
  }
  return index
}

export function estimate(samples: number[], method: Exclude<Method,'manual'>) {
  if (samples.length!==8 || !samples.every(Number.isFinite)) return null
  const sorted=[...samples].sort((a,b)=>a-b)
  if (sorted[7]!-sorted[0]! > (method==='speaker' ? 30 : 150)) return null
  return Math.round((sorted[3]!+sorted[4]!)*5)/10
}

export function deltaMs(onsetFrame:number, rate:number, scheduled:number, offset:number) {
  return 1000*(onsetFrame/rate-scheduled)-offset
}
