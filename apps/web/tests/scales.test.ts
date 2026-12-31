import {describe,expect,it} from 'vitest'
import {scaleDrills} from '../src/drills/scales'
import {pitch} from '../src/exercise'

const pitches=(title:string)=>scaleDrills.find(d=>d.title===title)!.steps.map(s=>pitch(s.strokes[0]!))
const tonic:Record<string,number>={A:9,C:0,D:2,E:4,G:7}

describe('first-position scale drills',()=>{
  it('matches every displayed note and degree to the audible MIDI pitch',()=>{
    const degrees=['1','♭2','2','♭3','3','4','♭5','5','♭6','6','♭7','7']
    const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','B♭','B']
    for(const drill of scaleDrills){
      expect(drill.steps.length).toBeGreaterThan(0)
      expect(drill.steps.length%(4*(drill.division??1))).toBe(0)
      for(const step of drill.steps){
        expect(step.strokes).toHaveLength(1)
        const note=step.strokes[0]!
        const n=pitch(note)
        const degree=degrees[(n-tonic[drill.title[0]!]!)%12]
        expect(step.cue).toBe(degree+' · '+names[n%12]+(Math.floor(n/12)-1))
        expect(note.fret).toBeLessThanOrEqual(4)
        expect(step.grip).toEqual(note.fret?[{...note,finger:note.fret}]:[])
      }
    }
  })

  it('follows the stated intervals and sequence direction',()=>{
    const c=[48,50,52,53,55,57,59,60,62,64,65]
    expect(pitches('C大调音阶')).toEqual(c.slice(0,8))
    expect(pitches('C 大调下行')).toEqual(c.slice(0,8).reverse())
    expect(pitches('C 大调三度')).toEqual(c.slice(0,8).flatMap((n,i)=>[n,c[i+2]]))
    expect(pitches('C 大调四音模进')).toEqual(c.slice(0,8).flatMap((_,i)=>c.slice(i,i+4)))
    expect(pitches('A 小调下行三度')).toEqual([60,57,59,55,57,53,55,52,53,50,52,48,50,47,48,45])
    expect(pitches('G 大调主音支点').filter((_,i)=>i%2===0)).toEqual(Array(8).fill(43))
  })

  it('preserves both pentatonic sets and the intended chromatic alterations',()=>{
    const pcs=(title:string)=>new Set(pitches(title).map(n=>n%12))
    for(const title of ['C 大调五声','A 小调五声回转'])expect(pcs(title)).toEqual(new Set([0,2,4,7,9]))
    expect(pcs('D 大调双升号')).toEqual(new Set([2,4,6,7,9,11,1]))
    expect(pitches('A 和声小调').slice(0,8)).toEqual([52,53,55,57,52,53,56,57])
    const blues=pitches('E 布鲁斯蓝音')
    expect(blues.slice(8)).toEqual(blues.slice(0,8).map(n=>n+12))
    expect(blues.slice(2,5)).toEqual([45,46,47])
  })
})
