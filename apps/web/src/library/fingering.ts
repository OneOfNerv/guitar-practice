import type {Connection, Finger, Note} from '@guitar/core'
import type {Grip, Stop} from '../exercise'
import {dictionary} from '../drills/dictionary'

export const fingerNames=['食指','中指','无名指','小指']
export const locationOf=(p:Stop,capo=0)=>p.string+(p.barreTo?'–'+p.barreTo:'')+' 弦 '+(p.fret+capo)+' 品'
const same=(a:Stop,b:Stop)=>a.string===b.string && a.fret===b.fret && a.barreTo===b.barreTo
const fingers:Finger[]=[1,2,3,4]

export interface Fingering {
  grip:Grip
  display:Grip
  base:number
  source:'原谱指法'|'建议指法'|'全部空弦'|'仅示弦品'|'休止'
}

// Keep both ends in one neck view. For a fretted pull-off the lower
// finger must already be down before the higher finger releases.
export function connectedHand(note:Pick<Note,'string'|'fret'>,link:Connection):Fingering {
  const {from,to,kind}=link
  const low=Math.min(from,to),high=Math.max(from,to)
  const slide=kind==='slide' || kind==='shift'
  const base=Math.max(0,high-4)
  const grip:Stop[]=[]
  const stop=(fret:number,finger:Finger)=>grip.push({string:note.string,fret,finger})
  if(note.fret){
    if(slide)stop(note.fret,2)
    else if(note.fret===low)stop(low,1)
    else{
      if(low>base)stop(low,1)
      stop(high,Math.min(4,Math.max(low?2:1,high-Math.max(base,low-1))) as Finger)
    }
  }
  const origin=note.fret && note.fret<=base?note.fret-1:base
  return {grip,base:origin,display:grip.map(s=>({...s,fret:s.fret-origin})),source:grip.length?'建议指法':'全部空弦'}
}

export function fingering(notes:Pick<Note,'string'|'fret'|'finger'>[],previous:Grip=[]):Fingering{
  const pressed=notes.filter(n=>n.fret>0).sort((a,b)=>a.fret-b.fret || b.string-a.string)
  const base=Math.max(4,...pressed.map(n=>n.fret))-4
  const empty={grip:[],display:[],base}
  if(!pressed.length)return {...empty,source:notes.length?'全部空弦':'休止'}
  const unsupported:Fingering={...empty,source:'仅示弦品'}
  if(pressed[0]!.fret<=base || new Set(notes.map(n=>n.string)).size!==notes.length)return unsupported

  // Reuse a familiar open shape only where every sounded string agrees.
  const shape=dictionary.find(c=>notes.every(n=>n.string<=c.bass &&
    (c.grip.find(p=>p.string===n.string)?.fret??0)===n.fret))
  const low=pressed[0]!
  const across=pressed.filter(n=>n.fret===low.fret).at(-1)!
  const span=low.string-across.string
  const barre=span>0 && (span>=3 || pressed.length>4 || (low.finger && low.finger===across.finger)) &&
    notes.every(n=>n.string>low.string || n.string<across.string || n.fret>=low.fret) &&
    pressed.every(n=>n.fret!==low.fret || !n.finger || n.finger===(low.finger??1))
  const stops=barre?pressed.filter(n=>n===low || n.fret!==low.fret):pressed
  if(stops.length>4)return unsupported

  // At most 24 assignments. Respect explicit fingers, then prefer natural
  // reach, familiar shapes and fingers that can stay planted.
  let best:Stop[]=[],cost=Infinity
  const placed:Stop[]=[]
  function assign(total:number){
    const note=stops[placed.length]
    if(!note){
      if(total<cost){cost=total;best=placed.slice()}
      return
    }
    const {string,fret}=note
    const anchor=barre && note===low
    const preferred=shape?.grip.find(p=>p.string===string)?.finger
    for(const finger of fingers){
      if(note.finger && note.finger!==finger || anchor && finger!==(low.finger??1))continue
      if(placed.some(p=>p.finger===finger || (p.fret<fret && p.finger>finger && !(note.finger && pressed.every(n=>n.finger)))))continue
      const stop:Stop={string,fret,finger,...(anchor && {barreTo:across.string})}
      const prior=previous.find(p=>p.finger===finger)
      let penalty=Math.abs(finger-(fret-base))
      if(preferred && preferred!==finger)penalty+=3
      if(prior && same(prior,stop))penalty-=2
      if(placed.some(p=>p.fret===fret && p.finger>finger))penalty+=2
      placed.push(stop)
      assign(total+penalty)
      placed.pop()
    }
  }
  assign(0)
  if(!best.length)return unsupported
  best.sort((a,b)=>a.finger-b.finger)
  return {grip:best,base,display:base?best.map(p=>({...p,fret:p.fret-base})):best,
    source:pressed.every(n=>n.finger)?'原谱指法':'建议指法'}
}

export function changeHints(from:Fingering,to:Fingering,capo=0){
  if(to.source==='仅示弦品' || from.source==='仅示弦品')return ['请对照六线谱调整手型']
  const hints:string[]=[]
  for(const finger of fingers){
    const name=fingerNames[finger-1]!
    const a=from.grip.find(p=>p.finger===finger), b=to.grip.find(p=>p.finger===finger)
    if(a && b && same(a,b))hints.push(name+'不动')
    else if(b)hints.push(name+(b.barreTo?'横按 ':a?'移到 ':'按 ')+locationOf(b,capo))
    else if(a)hints.push('抬起'+name)
  }
  return hints.length?hints:['保持空弦']
}
