<script setup lang="ts">
import { watch, computed, onUnmounted, ref, shallowRef } from 'vue'
import type { readGp5 } from '@guitar/gp-adapter'
import type { PracticeScore } from '@guitar/core'
import {params, historyRows,read,write} from '../journal'
import { update, list, load, save, remove, selectedSong, selectSong, type Entry } from './store'
import { EXAMPLES, decodeBase64, type ExampleSong } from './examples'
import App from '../App.vue'

type Info=ReturnType<typeof readGp5>['info']
const entries=shallowRef<Entry[]>([])
const info=shallowRef<Info>()
const current=shallowRef<{entry:Entry,score:PracticeScore,linked:boolean}>()
const selectedId=computed(()=>selectedSong(entries.value)?.id)
const emit=defineEmits<{active:[boolean]}>()
watch(current,v=>emit('active',!!v),{flush:'sync'})
const index=ref(-1), written=ref(false), busy=ref(false)
const error=ref(''), storage=ref(''), filename=ref('')
const selection=computed(()=>info.value?.tracks[index.value])
let worker:Worker|undefined, timer=0, parser=''
async function refresh(){
  try { entries.value=await list() }
  catch { storage.value='无法读取本地曲库，请检查浏览器存储权限。' }
}
const tab=ref(0), folder=ref('')
const folders=computed(()=>[...new Set(entries.value.map(e=>e.folder).filter(Boolean))])
const filtered=computed(()=>entries.value.filter(e=>tab.value===0 || (tab.value===1?e.opened:tab.value===2?e.favorite:!folder.value||e.folder===folder.value))
  .sort((a,b)=>tab.value===1?(b.opened??0)-(a.opened??0):0))
async function edit(e:Entry,changes:Partial<Entry>){
  try{await update(e.id,changes);await refresh()}
  catch{error.value='修改未保存，请检查存储权限。'}
}
function organize(e:Entry){
  const name=prompt('输入文件夹名称，留空移出文件夹',e.folder??'')
  if(name!==null){folder.value='';void edit(e,{folder:name.trim()})}
}
function parseExample(task:Worker,bytes:Uint8Array,example:ExampleSong){
  return new Promise<{entry:Entry,score:PracticeScore}>((resolve,reject)=>{
    const limit=window.setTimeout(()=>reject(Error('timeout')),15000)
    task.onerror=()=>{clearTimeout(limit);reject(Error('worker'))}
    task.onmessage=({data})=>{
      if(data.error){clearTimeout(limit);reject(Error(data.error));return}
      if(data.info){
        const meta:Info=data.info
        const track=meta.tracks.findIndex(t=>!t.reason)
        if(track<0){clearTimeout(limit);reject(Error('track'));return}
        task.postMessage({index:track,id:example.id,written:true})
        const chosen=meta.tracks[track]!
        task.onmessage=({data:result})=>{
          clearTimeout(limit)
          if(result.error){reject(Error(result.error));return}
          const score:PracticeScore=result.score
          resolve({score,entry:{id:example.id,title:example.title,
            filename:example.title+'.gp5',track:chosen.name,folder:'示例谱',
            updatedAt:Date.now(),bars:score.bars.length,parser:data.parserVersion}})
        }
      }
    }
    task.postMessage({bytes},[bytes.buffer])
  })
}
async function seedExamples(){
  if(read('examplesSeeded',false))return
  busy.value=true
  const task=new Worker(new URL('./import.worker.ts',import.meta.url),{type:'module'})
  try{
    for(const example of EXAMPLES){
      if(entries.value.some(e=>e.id===example.id))continue
      const response=await fetch(import.meta.env.BASE_URL+'examples/'+encodeURIComponent(example.file))
      if(!response.ok)throw Error('fetch '+response.status)
      const bytes=decodeBase64(await response.text())
      const {entry,score}=await parseExample(task,bytes,example)
      await save(entry,score)
    }
    write('examplesSeeded',true)
    await refresh()
  }catch{/* 未写标记，下次打开曲库重试；已播种的按固定 id 跳过 */}
  finally{task.terminate();busy.value=false}
}
void refresh().then(async()=>{
  await seedExamples()
  if(!params.has('song'))return
  const e=entries.value.find(e=>e.id===params.get('song'))
  history.replaceState(null,'','?library')
  if(e)void reopen(e,true)
  else error.value='曲谱已移除，请重新导入。'
})
function reset(){
  clearTimeout(timer)
  worker?.terminate()
  worker=undefined
  info.value=undefined
  busy.value=written.value=false
  error.value=''
}
onUnmounted(reset)
function fail(message:string){
  reset()
  error.value=message
}
function wait(){
  busy.value=true
  timer=window.setTimeout(()=>fail('解析超时，请检查曲谱或缩小文件。'),15000)
}
async function choose(event:Event){
  const input=event.target as HTMLInputElement
  const file=input.files?.[0]
  input.value=''
  if (!file) return
  reset()
  if (file.size>10*1024*1024) return fail('文件超过 10 MiB。')
  filename.value=file.name
  wait()
  try {
    const task=worker=new Worker(new URL('./import.worker.ts',import.meta.url),{type:'module'})
    task.onerror=()=>fail('解析模块无法加载，请刷新后重试。')
    task.onmessage=async({data})=>{
      clearTimeout(timer)
      if (data.error) return fail(data.error)
      if (data.info) {
        const meta:Info=data.info
        parser=data.parserVersion
        info.value=meta
        index.value=meta.tracks.findIndex(t=>!t.reason)
        busy.value=false
        return
      }
      const score:PracticeScore=data.score
      const entry:Entry={id:score.id,title:info.value!.title||file.name,filename:file.name,
        track:selection.value!.name,opened:Date.now(),updatedAt:Date.now(),bars:score.bars.length,parser}
      try {
        await save(entry,score)
        selectSong(entry.id)
        storage.value=''
        await refresh()
      } catch { storage.value='本次曲谱未保存，请检查本机空间和存储权限。仍可临时预览。' }
      current.value={entry,score,linked:false}
      reset()
    }
    const bytes=new Uint8Array(await file.arrayBuffer())
    if (worker===task) task.postMessage({bytes},[bytes.buffer])
  } catch { fail('无法打开文件，请检查文件是否可读。') }
}
function start(){
  wait()
  worker!.postMessage({index:index.value,id:crypto.randomUUID(),written:written.value})
}
async function reopen(entry:Entry,linked=false){
  reset()
  busy.value=true
  try {
    const score=await load(entry.id)
    if (!score || score.schema!==1) throw Error()
    selectSong(entry.id)
    await edit(entry,{opened:Date.now()})
    current.value={entry,score,linked}
  } catch { error.value='无法打开该记录，请重新导入原文件。' }
  finally { busy.value=false }
}
async function discard(entry:Entry){
  if (!confirm('从本机删除《'+entry.title+'》的 '+entry.track+' 轨？原文件不会删除。')) return
  try { await remove(entry.id)
    if(selectedId.value===entry.id)selectSong('')
    for(const row of historyRows.value)if(row.song===entry.id)row.removed=true
    write('visits',historyRows.value)
    await refresh() }
  catch { error.value='删除失败，请检查本机存储权限。' }
}
</script>

<template>
  <App v-if="current" :song="current" :storage="storage" @library="current=undefined"/>
  <div v-else class="library">
    <p v-if="storage" role="alert">{{ storage }}</p>

      <div class="line">
        <b>本地曲库</b>
        <button class="primary" :disabled="busy" @click="($refs.file as HTMLInputElement).click()">＋ 导入曲谱 · GP5</button>
        <input ref="file" hidden type="file" accept=".gp5" @change="choose">
      </div>
      <p>内置示例谱首次打开会自动加入「示例谱」文件夹。自己导入的文件在本机解析，最大 10 MiB。清理浏览器数据会移除曲库，请保留原文件。</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-if="busy" role="status">正在读取曲谱…</p>
      <section v-else-if="info" class="glass">
        <h2>{{ info.title || filename }}</h2>
        <p>{{ filename }} · 起始 {{ info.initialBpm }} BPM · {{ info.meter }} 拍</p>
        <b>选择练习轨道</b>
        <label v-for="t in info.tracks" :key="t.index" class="track">
          <input type="radio" v-model="index" :value="t.index" :disabled="!!t.reason">
          <span>{{ t.index+1 }} · {{ t.name }}<small>{{ t.reason || '六弦 · 变调夹 '+t.capo+' 品' }}</small></span>
        </label>
        <p v-if="!selection" role="alert">没有可用的六弦有品轨道。</p>
        <label v-if="info.needsWritten" class="track">
          <input type="checkbox" v-model="written">无法可靠展开跳转或反复，我同意按书写顺序预览
        </label>
        <div class="line">
          <button @click="reset">取消</button>
          <button class="primary" :disabled="!selection || (info.needsWritten && !written)" @click="start">保存并练习</button>
        </div>
      </section>
      <section v-else class="panel">
        <div class="tabs"><button v-for="(name,i) in ['全部曲谱','最近打开','我的收藏','文件夹']" :aria-pressed="tab===i" @click="tab=i">{{ name }}</button></div>
        <select v-if="tab===3" v-model="folder" aria-label="选择文件夹"><option value="">所有文件夹</option><option v-for="f in folders">{{ f }}</option></select>
        <p v-if="tab===3">点击曲谱旁的文件夹名称即可新建或移动。</p>
        <div v-if="!entries.length" class="empty">
          <img src="../assets/fretboard.webp" alt="">
          <h2>还没有曲谱</h2>
          <p>从上方导入 GP5，选择六弦轨道后即可分段跟练。</p>
        </div>
        <h2 v-else>已保存的曲谱 · {{ entries.length }}</h2>
        <p v-if="entries.length && !filtered.length">这里还没有曲谱。</p>
        <div v-for="e in filtered" :key="e.id" class="line item">
          <button class="song" @click="reopen(e)">{{ e.title }} <small v-if="selectedId===e.id" class="selected">当前曲目</small>
            <small>{{ e.track }} · {{ e.bars }} 小节 · {{ e.filename }}</small>
          </button>
          <button :aria-pressed="!!e.favorite" aria-label="收藏" @click="edit(e,{favorite:!e.favorite})">{{ e.favorite?'★':'☆' }}</button>
          <button class="folder" title="新建或移动到文件夹" @click="organize(e)">{{ e.folder||'移入文件夹' }}</button>
          <button class="delete" @click="discard(e)">删除</button>
        </div>
      </section>
  </div>
</template>

<style scoped>
.library { overflow-wrap:anywhere }
.empty{text-align:center;max-width:260px;margin:32px auto}
.empty img{width:110px;aspect-ratio:1;border-radius:50%;margin-bottom:16px}
.empty h2{margin:0}
.folder {max-width:24%;font-size:13px}
.item button[aria-pressed]{font-size:24px;color:#be7500}
.back { color:var(--accent); text-decoration:none; align-self:flex-start; padding:12px 0; margin-bottom:18px }
.line,.track { display:flex; align-items:center; gap:12px; justify-content:space-between }
.track { justify-content:flex-start; margin:16px 0; cursor:pointer }
input { width:20px; height:20px; flex:none }
section { border-radius:24px; padding:clamp(18px,4vw,32px); margin-top:14px }
h2 { font-size:19px; margin:0 0 16px }
p,small,.delete { color:var(--muted); line-height:1.65; font-size:14px }
small { display:block; font-weight:400; margin-top:3px }
[role=alert] { color:#892d14 }
button { min-height:44px }
.primary { border-radius:24px; background:var(--accent); color:white; padding:0 20px }
button:disabled { opacity:.5; cursor:default }
.item { border-top:1px solid var(--rule); padding-top:12px; margin-top:12px }
.song { flex:1; text-align:left; font-weight:650; font-size:18px; min-width:0 }
.song:hover { color:var(--accent) }
.song .selected { display:inline-block; color:var(--accent); background:var(--tint); border-radius:12px; padding:1px 8px; font-size:12px }
.delete { padding:0 8px }
@media(max-width:600px){
  .library .item{display:grid;grid-template-columns:minmax(0,1fr) auto auto}
  .library .song{grid-column:span 2}
  .folder{grid-column:span 2;max-width:100%;text-align:left;color:var(--accent)}
}
</style>
