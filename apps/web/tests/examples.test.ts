import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readGp5 } from '@guitar/gp-adapter'
import { EXAMPLES, decodeBase64 } from '../src/library/examples'

it('内置示例谱可解码并解析，速度与变调夹与清单一致',()=>{
  expect(EXAMPLES.map(e=>e.title)).toEqual(['南方姑娘','我们的时光','董小姐','斑马斑马'])
  for(const example of EXAMPLES){
    const text=readFileSync(new URL('../public/examples/'+example.file,import.meta.url),'utf8')
    const bytes=decodeBase64(text)
    expect(String.fromCharCode(...bytes.subarray(1,25))).toMatch(/^FICHIER GUITAR PRO v5\./)
    const file=readGp5(bytes)
    expect(file.info.initialBpm).toBe(example.bpm)
    const track=file.info.tracks.findIndex(t=>!t.reason)
    expect(track).toBeGreaterThanOrEqual(0)
    expect(file.info.tracks[track]!.capo).toBe(example.capo)
    const score=file.convert(track,example.id,true)
    expect(score.id).toBe(example.id)
    expect(score.bars.length).toBeGreaterThan(0)
    expect(score.targets.some(t=>t.chordLabel)).toBe(true)
  }
})
