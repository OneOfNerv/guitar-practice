<script setup lang="ts">
import {computed, onUnmounted, ref, watch} from 'vue'
import {STANDARD_TUNING} from '@guitar/core'
import Tuner from './Tuner.vue'
import {GuitarPlayer, renderClicks} from './acoustic'
import {pluck, stringsByPitch, type Stroke} from './exercise'
import {dictionary} from './drills/dictionary'
import {strings} from './preview'
import {lessonScore} from './lesson'

const tools=['调音器','节拍器','和弦字典','音阶查询','指板音名']
const initial=Number(new URLSearchParams(location.search).get('tools'))
const tab=ref(tools[initial]?initial:0)
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const error=ref('')
let player=new GuitarPlayer()
async function play(notes:Stroke[]){
  error.value=''
  player.score=lessonScore('preview',[])
  try {await player.audition(notes)}
  catch {error.value='试听失败，请检查音频输出。'}
}

const bpm=ref(80), meter=ref(4), running=ref(false), beat=ref(0)
let ctx:AudioContext|undefined, loop:AudioBufferSourceNode|undefined, frame=0
function pause(){
  running.value=false
  cancelAnimationFrame(frame)
  loop?.stop()
  loop=undefined
  beat.value=0
}
function start(){
  pause()
  error.value=''
  try {
    const audio=ctx??=new AudioContext()
    const length=Math.round(audio.sampleRate*60/bpm.value*meter.value)
    const buffer=audio.createBuffer(1,length,audio.sampleRate)
    buffer.getChannelData(0).set(renderClicks(length,meter.value,audio.sampleRate))
    const node=loop=audio.createBufferSource()
    node.buffer=buffer
    node.loop=true
    node.connect(audio.destination)
    const at=audio.currentTime
    node.start(at)
    running.value=true
    void audio.resume().catch(()=>{if(loop===node){pause();error.value='请允许播放音频'}})
    function draw(){
      beat.value=1+Math.floor((audio.currentTime-at)/buffer.duration*meter.value)%meter.value
      frame=requestAnimationFrame(draw)
    }
    draw()
  }catch{pause();error.value='无法启动节拍器'}
}
watch([bpm,meter],()=>{if(running.value)start()})

const chordIndex=ref(0)
const chord=computed(()=>dictionary[chordIndex.value]!)
const chordNotes=computed(()=>stringsByPitch.filter(s=>s<=chord.value.bass).map(s=>pluck(chord.value.grip,s)))
const scales=[
  {name:'自然大调',steps:[0,2,4,5,7,9,11]},
  {name:'自然小调',steps:[0,2,3,5,7,8,10]},
  {name:'大调五声音阶',steps:[0,2,4,7,9]},
  {name:'小调五声音阶',steps:[0,3,5,7,10]}
]
const root=ref(0), scale=ref(0), fretStart=ref(0)
const tones=computed(()=>scales[scale.value]!.steps.map(step=>(root.value+step)%12))
const frets=computed(()=>Array.from({length:13},(_,i)=>i+(tab.value===4?fretStart.value:0)))
const board=computed(()=>strings.map(s=>frets.value.map(fret=>{
  const n=STANDARD_TUNING[s.id-1]!+fret
  return {string:s.id,fret,key:n%12,label:names[n%12]!+(Math.floor(n/12)-1)}
})))

function stop(){
  pause()
  player.dispose()
  player=new GuitarPlayer()
  if(ctx)void ctx.close()
  ctx=undefined
}
function hide(){if(document.hidden)stop()}
document.addEventListener('visibilitychange',hide)
watch(tab,()=>{
  stop()
  error.value=''
  history.replaceState(null,'','?tools='+tab.value)
})
onUnmounted(()=>{stop();document.removeEventListener('visibilitychange',hide)})
</script>
<template>
<div class="tabs"><button v-for="(name,i) in tools" :key="name" :aria-pressed="tab===i" @click="tab=i">{{ name }}</button></div>
<Tuner v-if="tab===0"/>
<div v-else class="panel tools">
  <template v-if="tab===1">
    <h2>节拍器</h2>
    <div class="choices">
      <button v-for="n in [2,3,4]" :aria-pressed="meter===n" @click="meter=n">{{ n }}/4</button>
    </div>
    <div class="display">{{ bpm }} <small>BPM</small></div>
    <div class="choices">
      <button aria-label="减速" @click="bpm--" :disabled="bpm<=30">−</button>
      <input aria-label="速度" type="range" min="30" max="240" v-model.number="bpm">
      <button aria-label="加速" @click="bpm++" :disabled="bpm>=240">+</button>
    </div>
    <div class="pips"><i v-for="n in meter" :class="{lit:n===beat}"/></div>
    <button class="primary action" @click="running?pause():start()">{{ running?'停止':'开始' }}</button>
  </template>
  <template v-else-if="tab===2">
    <h2>开放和弦</h2>
    <div class="choices"><button v-for="(c,i) in dictionary" :aria-pressed="chordIndex===i" @click="chordIndex=i">{{ c.name }}</button></div>
    <svg viewBox="0 0 240 212" :aria-label="chord.name+' 和弦图'" role="img">
      <path v-for="n in 5" :d="'M30 '+(n*36)+'h180'" stroke="#915029" :stroke-width="n===1?4:1"/>
      <g v-for="(s,i) in stringsByPitch" :transform="'translate('+(30+i*36)+' 0)'">
        <path d="M0 36v144" stroke="#915029"/>
        <text y="202">{{ s }}弦</text>
        <text y="24">{{ s>chord.bass?'×':pluck(chord.grip,s).fret?'':'○' }}</text>
      </g>
      <g v-for="p in chord.grip" :transform="'translate('+(30+(6-p.string)*36)+' '+(18+p.fret*36)+')'">
        <circle r="14" fill="var(--accent)"/><text y="5" fill="white">{{ p.finger }}</text>
      </g>
    </svg>
    <p>数字为指序，○ 弹空弦，× 不弹。</p>
    <button class="primary action" @click="play(chordNotes)">试听 {{ chord.name }}</button>
  </template>
  <template v-else>
    <div class="choices" v-if="tab===3">
      <select aria-label="根音" v-model.number="root"><option v-for="(name,i) in names" :value="i">{{ name }}</option></select>
      <select aria-label="音阶类型" v-model.number="scale"><option v-for="(s,i) in scales" :value="i">{{ s.name }}</option></select>
    </div>
    <div v-else class="choices"><button v-for="n in [0,12]" :aria-pressed="fretStart===n" @click="fretStart=n">{{ n }}–{{ n+12 }} 品</button></div>
    <h2 v-if="tab===3">{{ tones.map(n=>names[n]).join('　') }}</h2>
    <p>标准调弦 · 点击音名试听{{ tab===3?'，深蓝色为根音':'' }}</p>
    <div class="scroll">
      <table>
        <thead><tr><th>品位</th><th v-for="f in frets">{{ f }}</th></tr></thead>
        <tbody><tr v-for="(row,i) in board">
          <th>{{ i+1 }} 弦</th>
          <td v-for="n in row"><button v-if="tab===4||tones.includes(n.key)" :class="{root:tab===3 && n.key===root}" :aria-label="n.string+' 弦 '+n.fret+' 品 '+n.label" @click="play([n])">{{ tab===4?n.label:names[n.key] }}</button></td>
        </tr></tbody>
      </table>
    </div>
  </template>
  <p v-if="error" role="alert">{{ error }}</p>
</div>
</template>
<style scoped>
.tools{min-width:0;text-align:center;overflow:hidden}
.tools h2{margin:16px 0;font-size:21px}
.tools p{color:var(--muted);font-size:14px}
.choices,.pips{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px}
.choices button,select{min-height:42px;padding:0 16px;border-radius:24px;color:var(--ink);background:var(--tint);border:0;font:inherit;cursor:pointer}
.choices button[aria-pressed=true],td button.root{background:var(--accent);color:white}
.action{margin:10px auto}
.display{font-size:52px;font-weight:700;color:var(--accent);margin:26px auto;font-variant-numeric:tabular-nums}
.display small{font-size:18px}
.choices input{width:min(50%,320px);height:42px}
.pips{margin:18px 0}
.pips i{height:17px;width:17px;border-radius:50%;background:var(--rule)}
.pips i.lit{background:var(--accent)}
.pips i:first-child.lit{background:#ef8f34}
.tools svg{display:block;width:min(100%,290px);margin:12px auto;text-anchor:middle;font-size:13px}
.scroll{overflow:auto}
table{width:100%;border-collapse:collapse;font-size:13px;white-space:nowrap}
th{padding:10px 6px;color:var(--muted)}
td{height:48px;border-left:1px solid var(--rule);background:linear-gradient(transparent 49%,var(--rule) 49% 51%,transparent 51%)}
td button{border-radius:50%;background:var(--tint);color:var(--accent);width:40px;height:40px;font-weight:600}
td button:hover,.choices button:hover,.action:hover{filter:brightness(.93)}
</style>
