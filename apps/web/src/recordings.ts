import Dexie, { type Table } from 'dexie'
import {ref,onUnmounted} from 'vue'
import {warning} from './journal'

export interface Clip {id:string,title:string,at:number,data:Blob}
const db=new Dexie('practice-audio')
db.version(1).stores({clips:'id,at'})
export const clips:Table<Clip,string>=db.table('clips')

export function useRecorder(title:()=>string){
  const recording=ref(false), waiting=ref(false), message=ref('')
  let recorder:MediaRecorder|undefined, disposed=false
  async function start(){
    waiting.value=true
    message.value=''
    let stream:MediaStream|undefined
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true})
      const release=()=>stream?.getTracks().forEach(t=>t.stop())
      if(disposed || document.hidden){release();return}
      const source=recorder=new MediaRecorder(stream)
      const parts:Blob[]=[], name=title(), at=Date.now()
      source.ondataavailable=e=>{if(e.data.size) parts.push(e.data)}
      source.onstop=async()=>{
        release()
        recording.value=false
        waiting.value=true
        try {
          if(!parts.length) throw Error()
          await clips.add({id:crypto.randomUUID(),title:name,at,data:new Blob(parts,{type:source.mimeType})})
          message.value='已保存到我的录音'
        }catch{warning.value='录音保存失败，请检查本机存储空间。'}
        finally{waiting.value=false}
      }
      source.start(1000)
      recording.value=true
    }catch{
      stream?.getTracks().forEach(t=>t.stop())
      message.value='无法录音，请检查麦克风权限和浏览器支持。'
    }finally{waiting.value=false}
  }
  function stop(){
    if(recorder?.state==='recording') recorder.stop()
  }
  const hide=()=>{if(document.hidden)stop()}
  document.addEventListener('visibilitychange',hide)
  onUnmounted(()=>{disposed=true;stop();document.removeEventListener('visibilitychange',hide)})
  return {recording,waiting,message,start,stop}
}
