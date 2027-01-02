import {STANDARD_TUNING,type GuitarString,type Note,type PracticeScore,type Target} from '@guitar/core'
import {dictionary} from '../drills/dictionary'

export const songModes=['曲谱','节奏练习','和弦练习'] as const
export type SongMode=typeof songModes[number]
export type SongShape=Target & {source?:'原谱和弦图'|'和弦库手型'|'原谱和弦名'|'推算和弦'}
export function songMode(value?:string|null):SongMode{
  return songModes.find(m=>m===value)??'曲谱'
}

const roots=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']
const qualities:Record<string,string>={
  '0,4,7':'','0,3,7':'m','0,3,6':'dim','0,4,7,10':'7','0,3,7,10':'m7','0,4,7,11':'maj7'
}
// Only name complete, unambiguous pitch sets. MIDI already includes the capo.
function chordName(notes:Note[]){
  const pitches=[...new Set(notes.map(n=>n.midi%12))]
  for(const root of pitches){
    const key=pitches.map(p=>(p-root+12)%12).sort((a,b)=>a-b).join()
    if(Object.hasOwn(qualities,key))return roots[root]!+qualities[key]
  }
  return pitches.length<=2?pitches.map(p=>roots[p]).join('·'):'组合'
}

// A bass change can begin a second arpeggio before a string changes fret.
// Prefer the half-bar boundary when both halves form different playable grips.
function halfBarChange(source:PracticeScore,index:number,bar:PracticeScore['bars'][number]){
  const mid=(bar.start+bar.end)/2
  const left=new Map<number,number>(),right=new Map<number,number>()
  for(let i=index;i<source.targets.length;i++){
    const t=source.targets[i]!
    if(t.start>=bar.end)break
    if(t.notes.length!==1)return
    const n=t.notes[0]!, hand=t.start<mid?left:right
    if(hand.has(n.string) && hand.get(n.string)!==n.fret)return
    hand.set(n.string,n.fret)
  }
  // Picking a different subset of a written chord doesn't change the grip.
  const first=source.targets[index]
  if(first?.chordLabel && matchingDiagram(source,first,[...left,...right]))return
  if(left.size>=3 && right.size>=3 &&
    (left.size!==right.size || [...left].some(([s,f])=>right.get(s)!==f)))return mid
}

// Older library entries kept only the GP5 label. Use a known open shape
// only for standard tuning and only when all the written notes agree.
function matchingDiagram(source:PracticeScore,first:Target,played:[number,number][]){
  const fits=(frets:number[])=>played.every(([string,fret])=>frets[string-1]===fret)
  if(first.chordFrets){
    // Some GP5 writers store the diagram in the opposite string order.
    const frets=first.chordFrets
    if(fits(frets))return frets
    const reversed=frets.slice().reverse()
    return fits(reversed)?reversed:undefined
  }
  if(!source.tuning.every((n,i)=>n===STANDARD_TUNING[i]))return
  const chord=dictionary.find(c=>c.name===first.chordLabel)
  if(!chord)return
  const frets=source.tuning.map((_,i)=>i+1>chord.bass?-1:chord.grip.find(p=>p.string===i+1)?.fret??0)
  return fits(frets)?frets:undefined
}

function heldShape(source:PracticeScore,shape:Target,frets:number[]){
  const notes=shape.notes.slice()
  frets.forEach((fret,i)=>{
    if(fret<0 || notes.some(n=>n.string===i+1))return
    notes.push({string:(i+1) as GuitarString,fret,midi:source.tuning[i]!+source.capo+fret,tieIn:false,end:shape.end})
  })
  return {...shape,notes:notes.sort((a,b)=>b.string-a.string)}
}

// Keep the original bar/tempo map. Collapse compatible runs of picked notes
// to a single grip, never borrowing strings from a different bar or track.
export function chordPractice(source:PracticeScore){
  const targets:Target[]=[], picked=new Set<string>(), hands=new Map<string,SongShape>()
  let index=0
  for(const bar of source.bars){
    const split=halfBarChange(source,index,bar)
    let cursor=bar.start
    const rest=(end:number)=>{
      if(end>cursor)targets.push({id:'rest-'+cursor,sourceBar:bar.sourceBar??0,start:cursor,end,grade:'rest',notes:[]})
      cursor=end
    }
    const grip=new Map<number,Note>()
    let first:Target|undefined, end=0, mutedBass=false
    function flush(){
      const diagram=first?.chordLabel && grip.size && !mutedBass
        ? matchingDiagram(source,first,[...grip].map(([s,n])=>[s,n.fret])):undefined
      if(first && (diagram || grip.size>=3 || (grip.size>=2 && (first.notes.length>1 || mutedBass)))){
        rest(first.start)
        const notes=[...grip.values()].sort((a,b)=>b.string-a.string).map(n=>({...n,end}))
        if(first.notes.length===1)picked.add(first.id)
        const shape:Target={...first,notes,end,grade:'display',chordLabel:first.chordLabel||chordName(notes)}
        targets.push(shape)
        // A picked pattern can have an explicit diagram. Grouping attacks
        // and identifying where the shape came from are separate decisions.
        const hand=diagram?heldShape(source,shape,diagram):shape
        hands.set(first.id,{...hand,source:diagram
          ? first.chordFrets?'原谱和弦图':'和弦库手型'
          : first.chordLabel?'原谱和弦名':'推算和弦'})
        cursor=end
      }
      first=undefined
      mutedBass=false
      grip.clear()
    }
    while(index<source.targets.length && source.targets[index]!.start<bar.end){
      const t=source.targets[index++]!
      const notes=t.notes.filter(n=>!n.tieIn && n.technique!=='dead')
      const n=notes[0]
      // A muted bass can start a picking pattern. Keep its timing and string
      // in the right hand without inventing a fretted note for the left.
      if(t.notes.length===1 && t.notes[0]!.technique==='dead' && (t.start===bar.start || t.start===split)){
        flush()
        first=t
        mutedBass=true
        end=t.end
        continue
      }
      // A slide, muted stroke or sustain is not evidence of a held grip.
      if(!n || notes.some(note=>note.incoming || note.outgoing) ||
        (notes.length===1 && (n.technique || t.grade!=='single'))){flush();continue}
      const frets=[...grip.values(),n].map(v=>v.fret).filter(Boolean)
      if(notes.length>1 || t.chordLabel || t.start>end || t.start===split ||
        (grip.has(n.string) && grip.get(n.string)!.fret!==n.fret) ||
        Math.max(...frets)-Math.min(...frets)>3)flush()
      first??=t
      for(const note of notes)if(note.finger || !grip.has(note.string))grip.set(note.string,note)
      end=Math.min(t.end,source.targets[index]?.start??bar.end,bar.end)
      if(notes.length>1)flush()
    }
    flush()
    rest(bar.end)
  }
  // The left hand holds one shape while the right hand follows the actual
  // notes. Keep a shared shape reference for each attack, including repeats.
  const attacks:Target[]=[], shapes:SongShape[]=[]
  let cursor=0
  for(const shape of targets){
    // Diagram-only strings must never become attacks or scoring targets.
    const hand=hands.get(shape.id)??shape
    if(!picked.has(shape.id)){
      attacks.push(shape)
      shapes.push(hand)
      continue
    }
    while(cursor<source.targets.length && source.targets[cursor]!.start<shape.end){
      const t=source.targets[cursor++]!
      if(t.start<shape.start)continue
      attacks.push(t.start===shape.start?{...t,chordLabel:shape.chordLabel!}:t)
      shapes.push(hand)
    }
  }
  return {score:{...source,targets},playback:{...source,targets:attacks},shapes}
}
