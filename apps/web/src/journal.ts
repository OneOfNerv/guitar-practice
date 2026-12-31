import {ref, watch} from 'vue'
import type {Recipe} from './drills/custom'

export const params=new URLSearchParams(location.search)
export const warning=ref('')
export function read<T>(key:string, fallback:T):T{
  try {return JSON.parse(localStorage.getItem(key)??'null')??fallback}
  catch {return fallback}
}
export function write(key:string,value:unknown){
  try {localStorage.setItem(key,JSON.stringify(value));return true}
  catch {warning.value='本机存储不可用，本次修改未保存。';return false}
}
export interface Visit {
  id:string
  title:string
  mode:string
  removed?:boolean
  song?:string|undefined
  at:number
  seconds:number
  bar:number
  bpm:number
  from:number
  to:number
  hits:number
  judged:number
  pattern?:string|undefined
  recipe?:Recipe|undefined
}
export const historyRows=ref(read<Visit[]>('visits',[]))
export function remember(row:Visit){
  historyRows.value=[row,...read('visits',historyRows.value).filter(r=>r.id!==row.id)].slice(0,500)
  write('visits',historyRows.value)
}
export function resume(row:Visit){
  return (row.song?'?library&song='+encodeURIComponent(row.song):'?practice='+encodeURIComponent(row.mode))+'&resume='+row.id
}
export const clock=(seconds:number)=>Math.floor(seconds/60)+' 分 '+seconds%60+' 秒'
export const stamp=(time:number)=>new Date(time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
export const prefs=ref(read('prefs',{mirror:false,labels:true,muted:false,xTab:false,rightHand:true}))
watch(prefs,v=>write('prefs',v),{deep:true,flush:'sync'})
