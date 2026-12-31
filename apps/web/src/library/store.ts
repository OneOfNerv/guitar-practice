import Dexie, { type Table } from 'dexie'
import type { PracticeScore } from '@guitar/core'
import {read,write} from '../journal'

export interface Entry {
  id:string
  title:string
  filename:string
  track:string
  updatedAt:number
  bars:number
  parser:string
  favorite?:boolean
  folder?:string
  opened?:number
}

const db = new Dexie('guitar-practice')
db.version(1).stores({catalog:'id,updatedAt',scores:'id'})
const catalog:Table<Entry,string>=db.table('catalog')
const scores:Table<{id:string,score:PracticeScore},string>=db.table('scores')

export const update=(id:string,changes:Partial<Entry>)=>catalog.update(id,changes)
export const list=()=>catalog.orderBy('updatedAt').reverse().toArray()
export function selectedSong(entries:Entry[]){
  const id=read<string|null>('selectedSong',null)
  if(id!==null)return entries.find(e=>e.id===id)
  return entries.filter(e=>e.opened).sort((a,b)=>b.opened!-a.opened!)[0]
}
export const selectSong=(id:string)=>write('selectedSong',id)
export const load=async(id:string)=>(await scores.get(id))?.score
export function save(entry:Entry,score:PracticeScore) {
  return db.transaction('rw',catalog,scores,async()=>{
    await scores.put({id:entry.id,score})
    await catalog.put(entry)
  })
}
export function remove(id:string) {
  return db.transaction('rw',catalog,scores,async()=>{
    await scores.delete(id)
    await catalog.delete(id)
  })
}
