import {techniqueNames,unpicked,type GuitarString,type Note,type Target} from '@guitar/core'

export const names={P:'拇指',I:'食指',M:'中指',A:'无名指',C:'小指'}
export type PickingFinger=keyof typeof names
export type Contact={string:GuitarString,finger:PickingFinger}
export type Action={
  contacts:Contact[]
  direction:Target['direction']
  label:string
  source:string
}
const fingers=['P','I','M','A'] as const
const preferred=(s:number)=>Math.max(0,4-s)

// Preserve explicit fingering. For a pinch, reserve a separate finger per
// string, keeping the thumb on the bass side even with several bass notes.
function assign(notes:Note[]):Contact[]{
  const used=new Set(notes.map(n=>n.pickingFinger).filter(Boolean))
  const free=fingers.filter(f=>!used.has(f))
  let remaining=notes.filter(n=>!n.pickingFinger).length
  return notes.map(n=>{
    if(n.pickingFinger)return {string:n.string,finger:n.pickingFinger}
    const ideal=preferred(n.string)
    const index=free.findIndex(f=>fingers.indexOf(f)>=ideal)
    const pos=Math.max(0,Math.min(index<0?free.length-1:index,free.length-remaining))
    remaining--
    const finger=free.splice(pos,1)[0]??'C'
    return {string:n.string,finger}
  })
}

export function picking(target:Target,lesson=false,preview=false):Action{
  const notes=target.notes.filter(n=>!n.tieIn && !unpicked(n))
  const arrival=target.notes.find(unpicked)?.incoming
  if(!notes.length && arrival)return {label:techniqueNames[arrival.kind]+' · 不再拨',contacts:[],direction:undefined,source:'保持'}
  if(!notes.length)return {label:target.notes.length?'延音':'休止',contacts:[],direction:undefined,source:''}
  const muted=notes.every(n=>n.technique==='dead')
  const preset=lesson && notes.length>1
  const direction=preview?undefined:target.direction ?? (preset?(notes[0]!.string<notes[1]!.string?'up':'down')
    :notes.length>4 && !notes.every(n=>n.pickingFinger)?'down':undefined)
  notes.sort((a,b)=>direction==='up'?a.string-b.string:b.string-a.string)
  const source=lesson?'练习':target.direction || notes.every(n=>n.pickingFinger)?'原谱':'建议'
  if(direction){
    const contacts=notes.map(n=>({string:n.string,finger:'I' as const}))
    const action=(direction==='up'?'上':'下')+(notes.length===1?'拨':'扫')
    const range=notes[0]!.string+(notes.length>1?'→'+notes.at(-1)!.string:'')
    return {direction,source,contacts,label:action+' '+range+' 弦'}
  }
  const contacts=assign(notes)
  const first=contacts[0]!
  const label=muted?'闷拨 '+contacts.map(p=>p.string).join('·')+' 弦'
    :contacts.length===1?first.finger+' '+names[first.finger]+' '+first.string+' 弦'
    :'齐拨 '+contacts.map(p=>p.string).join('·')+' 弦'
  return {direction,contacts,label,source}
}
