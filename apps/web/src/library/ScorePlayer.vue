<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { TempoMap, type PracticeScore } from '@guitar/core'
import type { Entry } from './store'
import { PracticeSession } from '../session'

const props=defineProps<{entry:Entry,score:PracticeScore}>()
const {score}=props
const session=new PracticeSession(score)
const map=new TempoMap(score.tempos)
const bars=score.bars, total=bars.length
const from=ref(1), to=ref(total), rate=ref(1), tick=ref(0), playing=ref(false)
const message=ref('')
const number=computed(()=>{
  let lo=0, hi=total
  while(lo+1<hi){
    const mid=(lo+hi)>>>1
    if(bars[mid]!.start<=tick.value) lo=mid
    else hi=mid
  }
  return lo+1
})
const bar=computed(()=>bars[number.value-1]!)
const offsets:number[]=[]
let next=0
for (const b of bars) {
  offsets.push(next)
  while(next<score.targets.length && score.targets[next]!.start<b.end) next++
}
offsets.push(next)
const events=computed(()=>score.targets.slice(offsets[number.value-1],offsets[number.value]))
const viewport=ref<HTMLElement>()
const width=computed(()=>{
  let minGap=bar.value.end-bar.value.start
  events.value.forEach((e,i)=>{
    minGap=Math.min(minGap,(events.value[i+1]?.start??bar.value.end)-e.start)
  })
  return Math.ceil((bar.value.end-bar.value.start)/minGap*32)+64
})
watch([number,tick],()=>{
  const el=viewport.value
  if (!el) return
  const x=48+(el.scrollWidth-64)*percent(tick.value)/100
  if (x<el.scrollLeft+32 || x>el.scrollLeft+el.clientWidth-32)
    el.scrollLeft=Math.max(0,x-el.clientWidth/3)
},{flush:'post'})
const duration=computed(()=>((map.seconds(bars[to.value-1]!.end)-map.seconds(bars[from.value-1]!.start))/rate.value).toFixed(2))
const percent=(at:number)=>(at-bar.value.start)/(bar.value.end-bar.value.start)*100
const noteName=(n:number)=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]!+(Math.floor(n/12)-1)
let frame=0
function update(){
  tick.value=session.transport.snapshot().tick
  frame=requestAnimationFrame(update)
}
function pause(){
  cancelAnimationFrame(frame)
  session.pause()
  playing.value=false
  tick.value=session.transport.snapshot().tick
}
async function toggle(){
  if (playing.value) return pause()
  message.value=''
  playing.value=true
  try {
    await session.play(false)
    if (playing.value) update()
  } catch { pause(); message.value='无法播放，请检查音频设备后重试。' }
}
function range(){
  pause()
  session.transport.setLoop({start:bars[from.value-1]!.start,end:bars[to.value-1]!.end})
  tick.value=bars[from.value-1]!.start
}
function seek(at:number){
  pause()
  session.transport.seek(at)
  tick.value=at
}
function hide(){ if(document.hidden) pause() }
document.addEventListener('visibilitychange',hide)
window.addEventListener('pagehide',pause)
navigator.mediaDevices?.addEventListener('devicechange',pause)
onUnmounted(()=>{
  cancelAnimationFrame(frame)
  session.dispose()
  document.removeEventListener('visibilitychange',hide)
  window.removeEventListener('pagehide',pause)
  navigator.mediaDevices?.removeEventListener('devicechange',pause)
})
</script>
<template>
  <h1>{{ entry.title }}</h1>
  <p>{{ entry.track }} · {{ total }} 小节 · 变调夹 {{ score.capo }} 品 · {{ score.tuning.map(noteName).join(' / ') }}</p>
  <section class="glass">
    <div class="controls">
      <button class="primary" @click="toggle">{{ playing?'暂停':'播放示范' }}</button>
      <label>速度<select v-model="rate" @change="session.transport.setRate(rate)">
        <option v-for="x in [.4,.5,.75,1,1.25,1.5]" :key="x" :value="x">{{ x }}×</option>
      </select></label>
      <span>每轮 {{ duration }} 秒</span>
    </div>
    <div class="controls">
      <label>起始小节<select v-model="from" @change="range">
        <option v-for="i in total" :key="i" :value="i" :disabled="i>to">{{ i }}</option>
      </select></label>
      <label>结束小节<select v-model="to" @change="range">
        <option v-for="i in total" :key="i" :value="i" :disabled="i<from">{{ i }}</option>
      </select></label>
      <button @click="from=1;to=total;range()">全曲</button>
    </div>
    <div class="position">
      <button :disabled="number<=from" @click="seek(bars[number-2]!.start)">‹ 上一节</button>
      <b>第 {{ number }} 节 · {{ bar.num }}/{{ bar.den }}</b>
      <button :disabled="number>=to" @click="seek(bars[number]!.start)">下一节 ›</button>
    </div>
    <div ref="viewport" class="viewport">
    <div class="sheet" :style="{minWidth:width+'px'}">
      <div v-for="(pitch,i) in score.tuning" :key="i" class="tab-line">{{ noteName(pitch) }}</div>
      <div class="notes">
        <i :style="{left:percent(tick)+'%'}"/>
        <button v-for="t in events" :key="t.id" class="target" :class="{active:tick>=t.start && tick<t.end}"
          :aria-label="t.grade==='rest'?'休止':t.notes.map(n=>n.string+'弦'+n.fret+'品').join('、')"
          :style="{left:percent(t.start)+'%'}" @click="seek(t.start)">
          <span v-if="t.grade==='rest'" class="rest">休</span>
          <span v-for="n in t.notes" :key="n.string" :style="{top:(n.string-1)*34+'px'}">{{ n.technique==='dead'?'×':n.fret }}</span>
        </button>
      </div>
    </div>
    </div>
    <small>原谱第 {{ bar.sourceBar }} 小节 · 第 {{ bar.pass }} 次 · 点击弦品数字定位</small>
    <p v-if="message" role="alert">{{ message }}</p>
  </section>
  <aside v-if="score.warnings.length">
    <b>解析提示</b>
    <ul><li v-for="w in score.warnings" :key="w">{{ w }}</li></ul>
  </aside>
</template>
<style scoped>
section { border-radius:24px; padding:clamp(14px,3vw,28px) }
.controls,.position { display:flex; flex-wrap:wrap; gap:10px; align-items:center; font-size:14px; margin-bottom:12px }
.position { justify-content:space-between; border-top:1px solid #ffffff99; padding-top:10px; gap:4px }
button,select { font:inherit; color:#125193; border:none; background:#ffffff99; padding:0 12px; border-radius:20px; min-height:40px }
button:disabled { opacity:.45 }
select { margin-left:5px; padding:0 6px }
.primary { background:#0869d9; color:white; min-height:44px; padding:0 18px; font-size:16px }
.sheet { position:relative; margin:18px 0; font-size:13px; color:#41617c }
.viewport { overflow-x:auto }
.tab-line { line-height:34px; display:flex; align-items:center }
.tab-line::after { content:''; position:absolute; left:32px; right:0; height:1px; background:#86a3be }
.notes { position:absolute; inset:0 12px 0 48px }
i { position:absolute; height:100%; border-left:2px solid #0879f6 }
.target { position:absolute; top:0; height:100%; width:26px; transform:translateX(-50%); background:none; padding:0 }
.target span { position:absolute; left:0; top:85px; border-radius:50%; background:white; width:26px; line-height:26px; margin-top:4px; font-weight:bold }
.target.active span { color:white; background:#0869d9 }
small,p,aside { color:#385470; font-size:14px; line-height:1.7 }
aside { margin:20px 8px }
ul { margin:4px 0; padding-left:20px }
</style>
