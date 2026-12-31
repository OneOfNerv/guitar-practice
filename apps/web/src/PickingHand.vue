<script setup lang="ts">
import {computed,onUnmounted,ref,watch} from 'vue'
import type {Action,PickingFinger} from './picking'
import {names} from './picking'

const props=defineProps<{action:Action,mirror:boolean,running:boolean,cycle:number}>()
defineEmits<{replay:[]}>()
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const phase=ref(0)
let frame=0
function stop(){
  cancelAnimationFrame(frame)
  phase.value=0
}
function strike(slow=false){
  stop()
  if(reduced.matches)return
  const start=performance.now()
  const draw=(now:number)=>{
    const duration=slow?1060:props.action.direction?215:265
    const t=Math.max(0,(now-start)/duration)
    if(t>=1){phase.value=0;return}
    phase.value=t
    frame=requestAnimationFrame(draw)
  }
  frame=requestAnimationFrame(draw)
}
watch(()=>[props.action,props.running,props.cycle] as const,()=>{
  if(props.running)strike()
})
onUnmounted(stop)
defineExpose({strike,stop})

const y=(s:number)=>20+(6-s)*28
const sweep=computed(()=>{
  const {contacts,direction}=props.action
  if(!direction || !contacts.length)return 0
  const first=y(contacts[0]!.string),last=y(contacts.at(-1)!.string)
  const p=phase.value
  const travel=p<.5?2*p:1-Math.sin((p-.5)*Math.PI)**2
  return Math.min(165,Math.max(15,first+travel*(last-first+(direction==='up'?-16:16))))
})
const digits:[PickingFinger,number,number,number][]=[
  ['C',236,235,1],['A',207,196,1],['M',177,155,2],['I',148,116,3],['P',128,70,5]
]
const wrist=computed(()=>sweep.value?(sweep.value-90)*.56:0)
const fingers=computed(()=>digits.map(([finger,base,tip,rest])=>{
  const contact=props.action.contacts.find(c=>c.finger===finger)
  const active=!!contact
  const thumb=finger==='P'
  const p=phase.value
  // Flex toward the palm after release, then return to the contact point.
  const flex=active?Math.sin(Math.PI*Math.sqrt(p))**2:0
  const x=tip+flex*(thumb?-9:14)
  const end=active && sweep.value?sweep.value-wrist.value:y(contact?.string??rest)
  const fy=end+(active?0:finger==='C'?-33:-14)+(sweep.value?0:flex*(thumb?21:-26))
  const root=thumb?13:40
  const jointX=thumb?base-34:base+8+12*flex
  const jointY=thumb?Math.max(14,fy*.62):root+(fy-root)*.55
  const path='M'+base+' '+root+' Q'+(base+(thumb?-10:8))+' '+(root+8)+' '+jointX+' '+jointY+
    ' Q'+(thumb?x+13:jointX-6)+' '+(fy+(thumb?-4:4))+' '+x+' '+fy
  return {finger,path,x,fy,active,width:thumb?33:finger==='C'?21:27}
}))
const label=computed(()=>props.action.direction || props.action.label.startsWith('闷拨')?props.action.label:props.action.contacts.map(c=>
  c.finger+' '+names[c.finger]+'拨 '+c.string+' 弦').join('、')||props.action.label)
const hit=(s:number)=>props.action.contacts.some(c=>c.string===s)
</script>

<template>
  <button class="picking" :title="label+' · 点击慢看拨弦'" :aria-label="'右手拨弦示范 · '+label+' · 慢看拨弦'"
    :disabled="!action.contacts.length" @click="$emit('replay')">
    <span class="heading">右手{{ action.source }}<small v-if="action.contacts.length">慢看<span>拨弦</span></small></span>
    <svg viewBox="0 0 282 180" aria-hidden="true" :class="{flipped:mirror}">
      <defs>
        <linearGradient id="spruce" x2="1" y2=".3">
          <stop stop-color="#8f4218"/><stop offset=".5" stop-color="#efb76d"/><stop offset="1" stop-color="#ba6227"/>
        </linearGradient>
        <linearGradient id="palm" x1="0" x2=".75" y1="1" y2="0">
          <stop stop-color="#1666c0"/><stop offset=".52" stop-color="#55aaff"/><stop offset="1" stop-color="#b3e5ff"/>
        </linearGradient>
        <pattern id="grain" width="45" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 2Q31 4 45 2M0 9Q15 7 45 9" fill="none" stroke="#753807" opacity=".15"/>
        </pattern>
      </defs>
      <rect width="282" height="180" fill="url(#spruce)"/>
      <rect width="282" height="180" fill="url(#grain)"/>
      <circle cx="136" cy="90" r="95" fill="none" stroke="#683519" stroke-width="7"/>
      <circle cx="136" cy="90" r="94" fill="none" stroke="#f3cc90" stroke-width="2" stroke-dasharray="4 3"/>
      <circle cx="136" cy="90" r="85" fill="#291c19" stroke="#683519" stroke-width="4"/>
      <circle cx="136" cy="96" r="78" fill="#18151b"/>
      <g v-for="s in 6" :key="s" :transform="'translate(0 '+y(s)+')'">
        <path d="M0 2H282" stroke="#211812" stroke-width="4" opacity=".55"/>
        <path :d="'M0 0Q130 '+(hit(s)?Math.sin(phase*65)*Math.exp(-phase*5)*9:0)+' 282 0'"
          :stroke="hit(s)?'#54ebff':'#f3dfc0'" :stroke-width="hit(s)?5:1+s*.36"/>
        <circle cx="18" r="12" :fill="hit(s)?'#0573df':'#382719'"/>
        <text :transform="mirror?'translate(36 0) scale(-1 1)':undefined" x="18" y="6">{{ s }}</text>
      </g>
      <g stroke-linecap="round" stroke-linejoin="round" :transform="'translate(0 '+wrist+')'">
        <path v-for="d in fingers" :key="d.finger" :d="d.path" stroke="#113d78" :stroke-width="d.width+4" opacity=".62"/>
        <path d="M156 -70L128 -10Q109 15 122 40Q141 59 197 61Q257 69 271 -10L284 -70Z" fill="url(#palm)"/>
        <g v-for="d in fingers" :key="d.finger" :data-finger="d.finger" :data-active="d.active">
          <path :d="d.path" stroke="#2075cf" :stroke-width="d.width"/>
          <path :d="d.path" stroke="#57a7fa" :stroke-width="d.width*.81" transform="translate(-1 -2)"/>
          <path :d="d.path" stroke="#96d9ff" :stroke-width="d.width*.36" transform="translate(-3 -3)" opacity=".7"/>
          <g v-if="d.active" :transform="'translate('+d.x+' '+d.fy+')'+(mirror?' scale(-1 1)':'')">
            <circle r="14" fill="#005ac5" stroke="white" stroke-width="2"/>
            <text y="6">{{ action.direction?(action.direction==='up'?'↑':'↓'):d.finger }}</text>
          </g>
        </g>
      </g>
    </svg>
    <span class="action">{{ action.label }}</span>
  </button>
</template>

<style scoped>
.picking{position:absolute;right:var(--side);top:50%;transform:translateY(-50%);width:27%;height:94%;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;
  background:#f5faffd9;border:1px solid #fff;border-radius:20px;padding:9px 12px;box-shadow:0 5px 18px #163d6f18}
.reflected .picking{left:var(--side);right:auto}
.heading,.action{font-size:clamp(12px,1.1vw,16px);font-weight:650;white-space:nowrap}
.heading{display:flex;align-items:center;justify-content:space-between;width:100%;color:#345777}
small{color:#1264be;font-size:12px}
.action{color:#0058b7}
.picking svg{display:block;width:100%;height:auto;min-height:0;max-height:100%;border-radius:12px;stroke:none;overflow:hidden}
.flipped{transform:scaleX(-1)}
text{fill:white;font:700 18px system-ui;text-anchor:middle}
@media(max-width:720px), (max-height:560px){
  .picking{gap:3px;padding:5px;width:31%;height:auto;max-height:96%;border-radius:14px}
  .heading,.action{font-size:11px;justify-content:center}
  .picking svg{border-radius:9px}
  small{font-size:10px;margin-left:6px}
  small span{display:none}
}
@media(max-height:560px) and (orientation:landscape){
  .picking{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:1fr 1fr;height:94%;width:30%;gap:2px}
  .picking svg{grid-row:1/3;grid-column:1}
  .heading{align-self:end}
  small{display:none}
  .action{align-self:start}
}
</style>
