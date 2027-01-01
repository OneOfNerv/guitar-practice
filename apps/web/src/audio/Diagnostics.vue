<script setup lang="ts">
import {computed, onUnmounted, ref, shallowRef, watch} from 'vue'
import type {Detection} from '@guitar/core'
import {Session, type Health, type Report} from './session'
import type {Method} from './calibration'

const session=shallowRef<Session>()
const health=ref<Health>()
const note=ref<Detection>()
const status=ref('麦克风已关闭')
const rate=ref(0)
const settings=ref('')
const route=ref('内置扬声器')
const method=ref<Method>('speaker')
const busy=ref(false)
const result=ref<number|null>(null)
const manual=ref<number|string>(0)
const message=ref('')
const samples=ref<number[]>([])
let epoch=0
let expiry=0

const pitch=computed(()=>{
  if(!note.value?.hz)return
  const midi=69+12*Math.log2(note.value.hz/440)
  const key=Math.round(midi)
  return {name:['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][key%12]!+(Math.floor(key/12)-1),
    cents:Math.round((midi-key)*100)}
})
const offset=computed(()=>method.value==='manual'?manual.value:result.value)
const key=computed(()=>JSON.stringify(['audio:v1',route.value.trim(),rate.value,method.value]))
const saved=ref('')
function read(){
  saved.value=''
  if(!rate.value)return
  try {
    const data=JSON.parse(localStorage.getItem(key.value) || 'null')
    if(Number.isFinite(data?.offset))saved.value='上次保存 '+data.offset+' ms · '+new Date(data.date).toLocaleDateString()
  } catch {saved.value='无法读取本地记录'}
}
function reset(){
  busy.value=false
  result.value=null
  samples.value=[]
  message.value=''
}
watch(key,()=>{reset();read()})
function save(){
  if(typeof offset.value!=='number' || !Number.isFinite(offset.value) || Math.abs(offset.value)>1000 || !route.value.trim()){
    message.value='请输入路线名称和 ±1000 ms 以内的补偿值'
    return
  }
  try {
    localStorage.setItem(key.value,JSON.stringify({date:new Date(),offset:offset.value,samples:samples.value}))
    read()
    message.value='已保存到本机'
  }catch{message.value='浏览器不允许保存本地记录'}
}
function report(data:Report){
  if(data.error){
    session.value=undefined
    status.value=data.error
    health.value=note.value=undefined
    reset()
    return
  }
  if(data.gap){
    session.value?.cancel()
    health.value=note.value=undefined
    reset()
    message.value='检测到丢块，已中止测量，请重试'
    status.value='数据中断，重新测量环境噪声'
  }
  if(data.health){
    health.value=data.health
    status.value=!data.health.ready?'请保持安静 1 秒':data.health.clipped?'输入削波，请远离麦克风':
      data.health.noise > -35?'环境较响，请在安静处重新开启':busy.value?'正在校准':'请拨响一根琴弦'
  }
  if(data.events && !busy.value){
    note.value=data.events.at(-1)
    clearTimeout(expiry)
    expiry=window.setTimeout(()=>note.value=undefined,3000)
  }
  if(data.result!==undefined && busy.value){
    busy.value=false
    result.value=data.result
    samples.value=data.samples || []
    message.value=data.result===null?'漏检或波动过大，请调整音量后重测':'测量完成，可保存'
  }
}
function start(){
  if(!isSecureContext || !navigator.mediaDevices?.getUserMedia){
    status.value='请使用支持麦克风的浏览器，通过 HTTPS 或 localhost 访问'
    return
  }
  if(!window.AudioContext || !window.AudioWorkletNode || !window.Worker){
    status.value='浏览器缺少 Web Audio、AudioWorklet 或 Worker'
    return
  }
  try {
    reset()
    settings.value=''
    status.value='等待授权和音频初始化…'
    const s=session.value=new Session(++epoch,report)
    rate.value=s.context.sampleRate
    void s.start(info=>{
      const flag=(v?:boolean)=>v===undefined?'未知':v?'开':'关'
      settings.value=`输入 ${info.channelCount ?? '?'} 声道 · 增益 ${flag(info.autoGainControl)} · 降噪 ${flag(info.noiseSuppression)} · 回声消除 ${flag(info.echoCancellation)}`
    })
  }catch{status.value='音频上下文创建失败'}
}
function stop(){session.value?.stop('麦克风已关闭')}
onUnmounted(()=>{stop();clearTimeout(expiry)})
function measure(){
  if(busy.value){session.value?.cancel();reset();return}
  if(method.value==='manual')return
  reset()
  note.value=undefined
  busy.value=true
  session.value?.calibrate(method.value)
}
</script>

<template>
<div class="lab">
  <a href="?practice=和弦练习">‹ 返回练习</a>
  <h1>音频诊断</h1>
  <div class="row">
    <span role="status">{{ status }}</span>
    <button class="primary" @click="session?stop():start()">{{ session?'关闭麦克风':'开启麦克风' }}</button>
  </div>
  <p>仅在本机分析，不录音、不上传。开启后先保持安静，再逐根拨弦。</p>
  <div class="cards">
    <section>
      <h2>单音识别</h2>
      <div class="dial">
        <strong>{{ pitch?.name || '—' }}</strong>
        <div>{{ pitch ? note!.hz!.toFixed(2)+' Hz · '+(pitch.cents>0?'+':'')+pitch.cents+' 音分' : note?'检测到起音，音高待确认':'等待单音' }}</div>
        <div class="scale"><i v-if="pitch" :style="{left:50+pitch.cents+'%'}"></i></div>
        <div class="row"><small>偏低</small><small>标准</small><small>偏高</small></div>
      </div>
      <div class="row">输入电平 <b>{{ health?health.rmsDbfs.toFixed(1)+' dBFS':'—' }}</b></div>
      <meter min="-80" max="0" low="-65" high="-3" optimum="-20" :value="health?.rmsDbfs ?? -80"></meter>
      <div class="row">环境噪声 <b>{{ health?.ready ? health.noise.toFixed(1)+' dBFS':'—' }}</b></div>
      <div class="row">置信度 <b>{{ pitch?note!.confidence.toFixed(3):'—' }}</b></div>
      <div class="row">起音至稳定检出 <b>{{ pitch?((note!.emittedFrame-note!.onsetFrame)*1000/rate).toFixed(1)+' ms':'—' }}</b></div>
      <p>{{ rate ? rate+' Hz · '+settings : '使用实际音频上下文采样率' }}</p>
      <small v-if="health">积压 {{health.pending}} · 丢块 {{health.lost}} · 分析 {{health.cost.toFixed(2)}} ms</small>
    </section>
    <section>
      <h2>延迟校准</h2>
      <label>音频路线<input v-model="route" maxlength="48" :disabled="busy"></label>
      <label>测量方式<select v-model="method" :disabled="busy">
        <option value="speaker">外放回声</option><option value="tap">耳机跟拍</option><option value="manual">手动补偿</option>
      </select></label>
      <p v-if="method==='speaker'">使用扬声器，以适中音量播放 8 次点击。保持环境安静，测量播放到采集的往返偏差。</p>
      <p v-else-if="method==='tap'">戴好耳机，每次听到点击就轻敲麦克风附近的桌面，共 8 次。结果包含人的反应偏差。</p>
      <label v-else>补偿 (ms)<input v-model.number="manual" type="number" min="-1000" max="1000" step="0.1" @input="message=''"></label>
      <template v-if="method!=='manual'">
        <button :disabled="!health?.ready" @click="measure">{{ busy?'取消测量 · '+(health?.progress??0)+'/8':'开始测量' }}</button>
        <div class="value">{{ result===null?'—':result }} ms</div>
      </template>
      <button class="primary" :disabled="!health?.ready || busy || offset===null" @click="save">保存补偿</button>
      <p aria-live="polite">{{ message }}</p>
      <b>{{ saved }}</b>
      <p>按路线名、采样率和测量方式分别保存。切换蓝牙、耳机或设备后请重测。正值从原始偏差中扣除。</p>
    </section>
  </div>
</div>
</template>

<style scoped>
:global(body:has(.lab)){background-attachment:scroll}
.lab{max-width:900px;margin:auto;padding:clamp(16px,4vw,42px);font-variant-numeric:tabular-nums}
a{color:var(--accent);text-decoration:none}
h1{margin:24px 0 12px;font-size:clamp(30px,9.2vw,38px);letter-spacing:-.035em}
h2{margin:0 0 18px;font-size:19px}
.row,.cards{display:flex;align-items:center;justify-content:space-between;gap:12px}
.row{min-height:32px;font-size:14px}
.cards{align-items:stretch;gap:20px;margin-top:22px}
section{flex:1;min-width:0;background:var(--paper);border:1px solid white;border-radius:26px;padding:clamp(18px,3vw,28px)}
button,input,select{border-radius:14px;background:var(--tint);color:var(--accent);font:inherit;padding:12px 16px;border:0}
button{flex:none;font-weight:600}
.primary{background:var(--accent);color:white;border-radius:24px}
button:disabled{opacity:.45;cursor:default}
label{margin:10px 0}
input,select{height:46px;width:63%;background:white;border:1px solid var(--rule);color:inherit}
p,small{font-size:14px;line-height:1.65;color:var(--muted)}
.dial{text-align:center;color:var(--accent);margin-bottom:20px}
strong{display:block;font-size:68px;line-height:1.2}
.scale{height:14px;margin-top:22px;background:repeating-linear-gradient(to right,#915029 0 1px,transparent 1px 5%);position:relative}
.scale:before,i{content:'';position:absolute;left:50%;bottom:0;background:var(--accent);width:2px;height:20px}
i{width:8px;border-radius:5px;transform:translateX(-50%);height:24px}
meter{width:100%;height:18px}
.value{font-size:32px;margin:16px 0}
@media(max-width:700px){.cards{flex-direction:column}}
</style>
