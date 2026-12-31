<script setup lang="ts">
import {computed, onUnmounted, ref, shallowRef} from 'vue'
import {frequencyHz, STANDARD_TUNING} from '@guitar/core'
import {Session, type Report} from './audio/session'
import {strings} from './preview'

const mic=shallowRef<Session>()
const status=ref('逐根拨响空弦')
const hz=ref(0), manual=ref(0)
const tuned=ref(new Set<number>())
const target=computed(()=>{
  if(manual.value || !hz.value)return manual.value
  const midi=69+12*Math.log2(hz.value/440)
  const distance=(id:number)=>Math.abs(STANDARD_TUNING[id-1]!-midi)
  return strings.reduce((a,b)=>distance(a.id)<=distance(b.id)?a:b).id
})
const note=computed(()=>strings[target.value-1]?.name)
const reference=computed(()=>target.value?frequencyHz(STANDARD_TUNING[target.value-1]!):0)
const cents=computed(()=>hz.value?Math.round(1200*Math.log2(hz.value/reference.value)):0)
const accurate=computed(()=>hz.value>0 && Math.abs(cents.value)<=5)
const deflection=computed(()=>Math.max(-50,Math.min(50,cents.value)))
const hint=computed(()=>{
  if(!hz.value)return status.value
  if(accurate.value)return '音准合适'
  if(manual.value && Math.abs(cents.value)>300)return '请确认所选琴弦'
  return cents.value<0?'偏低 · 拧紧':'偏高 · 放松'
})

let epoch=0, expiry=0, stable=0, lastString=0
const recent:number[]=[]
function reset(){
  clearTimeout(expiry)
  hz.value=stable=0
  recent.length=0
}
function receive(data:Report){
  if(data.error){
    reset()
    mic.value=undefined
    status.value=data.error
    return
  }
  if(data.ready || data.gap){
    reset()
    status.value='请拨响一根空弦'
  }
  const sample=data.tuning
  if(!sample)return
  if(sample.clipped){
    reset()
    status.value='声音过响，请远离麦克风'
    return
  }
  status.value='请拨响一根空弦'
  if(!sample.hz){
    recent.length=stable=0
    return
  }
  // Reject isolated octave jumps while following a sustained, changing pitch.
  recent.push(sample.hz)
  if(recent.length<3)return
  hz.value=[...recent].sort((a,b)=>a-b)[1]!
  recent.shift()
  clearTimeout(expiry)
  expiry=window.setTimeout(reset,450)
  if(target.value!==lastString || !accurate.value)stable=0
  lastString=target.value
  if(accurate.value && ++stable===6)tuned.value.add(target.value)
  if(Math.abs(cents.value)>8)tuned.value.delete(target.value)
}
function listen(){
  if(mic.value)return mic.value.stop('麦克风已关闭')
  if(!navigator.mediaDevices?.getUserMedia){
    status.value='请通过 HTTPS 或 localhost 使用麦克风'
    return
  }
  try {
    status.value='等待麦克风授权…'
    mic.value=new Session(++epoch,receive)
    void mic.value.start(()=>{},'tuner')
  }catch{status.value='无法启动音频'}
}
function select(id:number){
  manual.value=id
  stable=0
}
onUnmounted(()=>mic.value?.stop('麦克风已关闭'))

// Positions match the pegs on the rotated acoustic guitar.
const pegs=[4,5,6,3,2,1]
const marks=Array.from({length:101},(_,i)=>i-50)
const arc='M200 41 A146 146 0 0 1 344.58 166.68'
</script>

<template>
<section class="tuner" :class="{active:hz,accurate}" aria-label="指针调音器">
  <header>
    <h2>吉他 · 标准调弦</h2>
    <button class="auto" :aria-pressed="!manual" @click="select(manual?0:target||6)">自动<i/></button>
  </header>
  <div class="meter">
    <svg viewBox="0 0 400 218" class="dial" role="img"
         :aria-label="(note??'等待拨弦')+'，'+hz.toFixed(2)+' Hz，'+cents+' 音分'">
      <g v-for="n in marks" :key="n" :transform="'rotate('+n*1.64+' 200 187)'">
        <path :d="n%5?'M200 23v8':'M200 18v13'" :class="n%10?'tick':'major'"/>
        <text v-if="n%10===0" x="200" y="9" :transform="'rotate('+(-n*1.64)+' 200 9)'">{{ n }}</text>
      </g>
      <g v-for="side in [-1,1]" :key="side" :transform="side<0?'translate(400 0) scale(-1 1)':undefined"
         fill="none" stroke-width="8">
        <path :d="arc" pathLength="50" stroke="#35373f"/>
        <path :d="arc" pathLength="50" stroke="currentColor" :stroke-dasharray="Math.max(0,side*deflection)+' 51'"/>
        <path :d="arc" pathLength="50" stroke="#191a1f" stroke-width="10" stroke-dasharray=".65 9.35"/>
      </g>
      <g class="needle" :style="{transform:'rotate('+deflection*1.64+'deg)'}">
        <path d="M200 35 L202 135 H198 Z" fill="currentColor"/>
        <circle v-if="accurate" cx="200" cy="87" r="15" fill="#191a1f" stroke="currentColor" stroke-width="2"/>
        <path v-if="accurate" d="M193 87l5 5 9-10" stroke="currentColor" stroke-width="2.5" fill="none"/>
      </g>
      <path d="M141 188a59 59 0 0 1 118 0" fill="#191a1f" class="hub"/>
      <text x="200" y="198" class="note">{{ note?.[0]??'–' }}<tspan font-size="25" dx="2">{{ note?.[1] }}</tspan></text>
      <text class="value" x="95" y="201">{{ hz.toFixed(2) }} Hz</text>
      <text class="value" x="305" y="201">{{ cents>0?'+':'' }}{{ cents }} 音分</text>
    </svg>
    <div class="feedback">
      <span role="status">{{ hint }}</span>
      <span>{{ reference?'目标 '+reference.toFixed(2)+' Hz':'A4 = 440 Hz' }}</span>
    </div>
    <button class="listen" :aria-pressed="!!mic" @click="listen">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6"/>
      </svg>{{ mic?'关闭麦克风':'开启麦克风' }}
    </button>
  </div>
  <div class="headstock">
    <img src="./assets/acoustic.png" alt="" draggable="false">
    <button v-for="(s,i) in pegs" :key="s" class="peg" :class="{tuned:tuned.has(s),selected:target===s}"
      :style="{top:'calc(var(--offset) + '+(18+(i%3)*16)+'cqw)',left:i<3?'10%':'90%'}"
      :aria-pressed="manual===s" :aria-label="s+' 弦 · '+strings[s-1]!.name"
      @click="select(s)">{{ strings[s-1]!.name }}</button>
  </div>
</section>
</template>

<style scoped>
.tuner{
  --green:#91df4c;--signal:#737987;
  display:grid;align-items:center;grid-template-columns:1fr;overflow:hidden;
  background:#191a1f;color:#f5f6fa;border-radius:24px;text-align:center;
  box-shadow:0 12px 34px #13213b24;font-variant-numeric:tabular-nums
}
.active{--signal:#ff883d}
.accurate{--signal:var(--green)}
header{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;padding:12px 6% 8px}
.tuner h2{font-size:16px;font-weight:550}
.auto,.listen{display:inline-flex;align-items:center;gap:9px;min-height:44px;font-size:15px}
.auto i{width:40px;height:23px;border-radius:16px;padding:3px;background:#4a4e5b}
.auto i:before{content:'';display:block;width:17px;height:17px;border-radius:50%;background:white;box-shadow:0 1px 4px #0005;transition:transform .15s}
.auto[aria-pressed=true] i{background:#7ec940}
.auto[aria-pressed=true] i:before{transform:translateX(17px)}
.meter{width:min(100%,440px);justify-self:center;padding:10px 0 22px}
.dial{display:block;width:100%;color:var(--signal);text-anchor:middle;overflow:visible}
.tick{stroke:#626673;stroke-width:1.15}
.major{stroke:#b2b7c4;stroke-width:1.6}
.dial text{fill:#a4a8b6;font-size:13px}
.needle{transform-origin:200px 187px;transition:transform 85ms linear}
.hub{filter:drop-shadow(0 -3px 3px #0004)}
.dial .note{font-size:64px;font-weight:600;fill:currentColor}
.dial .value{font-size:16px;fill:#c3c6cf}
.feedback{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;margin:4px 14px 16px;color:#a9aeba;font-size:13px;line-height:22px}
.feedback span+span:before{content:'·';padding:0 9px}
.active [role=status]{color:var(--signal)}
.listen{background:var(--green);color:#17210e;font-weight:600;padding:0 24px;border-radius:32px}
.listen svg{width:19px}
.listen[aria-pressed=true]{background:#343746;color:white}
.listen[aria-pressed=true] svg{color:var(--green)}
.headstock{--offset:0%;width:min(100%,360px);position:relative;justify-self:center;align-self:end;aspect-ratio:1.25;container-type:inline-size}
.headstock img{position:absolute;height:56cqw;left:78%;top:var(--offset);transform:rotate(90deg);transform-origin:0 0;pointer-events:none;filter:drop-shadow(5px 0 9px #0006)}
.peg{
  position:absolute;transform:translate(-50%,-50%);width:clamp(40px,12.5cqw,48px);aspect-ratio:1;
  border-radius:50%;font-size:clamp(16px,4.8cqw,19px);font-weight:550;background:#36394c
}
.peg.selected{background:white;color:#18191e}
.peg.tuned{color:var(--green)}
.peg.tuned.selected{color:#458600}
.tuner button:focus-visible{outline-color:var(--green)}
@media(hover:hover){.peg:hover,.listen:hover{box-shadow:0 0 0 3px #ffffff4a}}
@media(min-width:760px){
  .tuner{grid-template-columns:54% 46%;padding:0 2%;min-height:460px;grid-template-rows:auto 1fr}
  header{padding:20px 3% 10px}
  .meter{padding-bottom:42px}
  .headstock{--offset:10%;aspect-ratio:1;width:min(100%,390px)}
}
@media(max-width:600px){
  .tuner{border-radius:20px}
  header{padding-block:7px 4px}
  .headstock{aspect-ratio:1.35;width:min(100%,max(280px,41svh),360px)}
  .meter{width:min(100%,max(300px,43svh));padding:6px 0 16px}
  .feedback{margin-block:2px 12px}
}
@media(max-width:600px) and (max-height:780px){
  .meter{display:grid;grid-template-columns:1fr auto;align-items:center;padding-bottom:12px}
  .dial{grid-column:1/-1}
  .feedback{flex-direction:column;margin:0 4px}
  .feedback span+span:before{display:none}
  .listen{padding:0 14px;margin-right:14px;font-size:14px}
}
@media(max-width:600px) and (max-height:650px){
  header{padding-block:0}
  .meter{padding:0 0 4px}
  .dial{width:clamp(214px,calc(100svh - 354px),100%);justify-self:center}
  .dial text{font-size:16px}
  .dial .value{font-size:19px}
  .headstock{width:clamp(252px,44svh,100%)}
}
@media(prefers-reduced-motion:reduce){.needle,.auto i:before{transition:none}}
</style>
