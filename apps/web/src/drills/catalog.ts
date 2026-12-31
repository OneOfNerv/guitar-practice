import {foundations} from './foundations'
import {scaleDrills} from './scales'
import {chordDrills} from './chords'
import {rhythms} from './rhythm'
import type {Drill} from './types'

export const groups=[
  {name:'基础训练',icon:'strings',hint:'识弦、按弦与拨弦'},
  {name:'和弦训练',icon:'chord',hint:'清音、转换与分解'},
  {name:'音阶训练',icon:'scale',hint:'调式、音程与模进'},
  {name:'节奏训练',icon:'metro',hint:'重音、休止与切分'},
  {name:'技巧训练',icon:'finger',hint:'独立性与跨弦'},
  {name:'自定义训练',icon:'add',hint:'编排、保存与复练'}
] as const
export const drills:Drill[]=[...foundations,...chordDrills,...scaleDrills,...rhythms]
export const byTitle=new Map(drills.map(d=>[d.title,d]))
export function groupLink(name:string){
  return '?center='+encodeURIComponent(name)
}
export const levels=['全部难度','入门','进阶','挑战']
const normalize=(s:string)=>s.toLowerCase().replace(/\s/g,'')
export function matchingDrills(query:URLSearchParams,passed:string[]){
  const level=query.get('level')
  const group=query.get('center')
  const term=normalize(query.get('q')??'')
  return drills.filter(d=>
    (!group||d.group===group) &&
    (!query.has('pending')||!passed.includes(d.title)) &&
    (!level||level===d.level) &&
    (!term||[d.title,d.group,d.goal,d.guide,d.check].some(s=>normalize(s).includes(term))))
}
export function centerQuery(source:URLSearchParams, fallback=''){
  const query=new URLSearchParams({center:source.get('center')??fallback})
  for(const key of ['q','level','pending','all']){
    const value=source.get(key)
    if(value)query.set(key,value)
  }
  return query
}
export function drillLink(d:Drill,source:URLSearchParams){
  const query=centerQuery(source,d.group)
  query.set('practice',d.title)
  return '?'+query
}
export function beatCount(cell:number,division:number){
  const sub=division===4?['','e','&','a']:['','&']
  return String(Math.floor(cell/division)%4+1)+sub[cell%division]!
}
