import { PPQ, STANDARD_TUNING, type PracticeScore } from '@guitar/core'
import { pitch, type Step } from './exercise'

export function lessonScore(id: string, steps: Step[], tempos = [{tick:0,bpm:80}]): PracticeScore {
  return {
    schema:1,id,trackId:'guitar',capo:0,tuning:[...STANDARD_TUNING],tempos,warnings:[],
    bars:Array.from({length:steps.length/4},(_,i)=>({
      id:String(i+1),start:i*4*PPQ,end:(i+1)*4*PPQ,num:4,den:4
    })),
    targets:steps.map(({name,grip,strokes},i)=>({
      id:id+'-'+i,sourceBar:Math.floor(i/4)+1,start:i*PPQ,end:(i+1)*PPQ,
      chordLabel:name,grade:!strokes.length?'rest':name || strokes.length>1?'display':'single',
      notes:strokes.map(note=>{
        const stop = grip.find(p=>p.string===note.string)
        return {...note,midi:pitch(note),tieIn:false,...(stop && {finger:stop.finger})}
      })
    }))
  }
}
