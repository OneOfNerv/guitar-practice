import { PPQ, STANDARD_TUNING, type PracticeScore } from '@guitar/core'
import { pitch, type Step } from './exercise'

export function lessonScore(id: string, steps: Step[], tempos = [{tick:0,bpm:80}], division=1): PracticeScore {
  const size=division*4, unit=PPQ/division
  if(steps.length%size) throw new RangeError('Incomplete measure')
  return {
    schema:1,id,trackId:'guitar',capo:0,tuning:[...STANDARD_TUNING],tempos,warnings:[],
    bars:Array.from({length:steps.length/size},(_,i)=>({
      id:String(i+1),start:i*4*PPQ,end:(i+1)*4*PPQ,num:4,den:4
    })),
    targets:steps.map(({name,grip,strokes,accent,cue},i)=>({
      id:id+'-'+i,sourceBar:Math.floor(i/size)+1,start:i*unit,end:(i+1)*unit,...(accent && {accent}),
      chordLabel:name,grade:!strokes.length?'rest':name || strokes.length>1?'display':'single',
      ...(cue?.startsWith('↑')?{direction:'up' as const}:cue?.startsWith('↓')?{direction:'down' as const}:{}),
      notes:strokes.map(note=>{
        const stop = grip.find(p=>p.string===note.string)
        const pickingFinger=cue==='右食指'?'I':cue==='右中指'?'M':undefined
        return {...note,midi:pitch(note),tieIn:false,...(stop && {finger:stop.finger}),...(pickingFinger && {pickingFinger})}
      })
    }))
  }
}
