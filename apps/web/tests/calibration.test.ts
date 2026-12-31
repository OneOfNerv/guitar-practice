import { expect, test } from 'vitest'
import {click,deltaMs,echo,estimate} from '../src/audio/calibration'

test('recover an inverted echo and reject silence',()=>{
  for(const rate of [44100,48000]){
    const audio=new Float32Array(rate/2), pulse=click(rate)
    expect(echo(audio,pulse)).toBe(-1)
    audio.set(pulse.map(x=>-.12*x),rate*.09)
    expect(echo(audio,pulse)).toBe(rate*.09)
    expect(deltaMs(rate*1.125,rate,1,90)).toBe(35)
  }
})

test('require eight consistent observations',()=>{
  const samples=[89,90,93,87,92,88,95,91]
  expect(estimate(samples,'speaker')).toBe(90.5)
  expect(estimate(samples.slice(1),'speaker')).toBeNull()
  samples[0]=180
  expect(estimate(samples,'speaker')).toBeNull()
  expect(estimate(samples,'tap')).toBe(91.5)
  samples[0]=NaN
  expect(estimate(samples,'tap')).toBeNull()
})
