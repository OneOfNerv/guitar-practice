<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,watch} from 'vue'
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
  if(reduced.matches || !props.action.contacts.length)return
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
const digits:[PickingFinger,number,number][]=[
  ['C',194,144],['A',160,147],['M',130,127],['I',104,99],['P',74,51]
]
const wrist=computed(()=>sweep.value?(sweep.value-104)*.67:0)
const fingers=computed(()=>digits.map(([finger,tip,rest])=>{
  const contact=props.action.contacts.find(c=>c.finger===finger)
  const active=!!contact
  const thumb=finger==='P'
  const flex=active?Math.sin(Math.PI*Math.sqrt(phase.value))**2:0
  const end=active && sweep.value?sweep.value-wrist.value:contact?y(contact.string):rest
  const curl=sweep.value && !active && !thumb?15:0
  const x=tip+(sweep.value?curl: flex*(thumb?-6:13))
  const fy=end-curl+(sweep.value?0:flex*(thumb?19:-22))
  return {finger,x,fy,active,lift:active?flex*14:12+curl}
}))
const canvas=ref<HTMLCanvasElement>()
let hand:ReturnType<typeof import('./hand').createPickingHand>|undefined
function draw(){hand?.pose(fingers.value,wrist.value)}
watch([fingers,wrist],draw)
onMounted(async()=>{
  try{
    const {createPickingHand}=await import('./hand')
    if(!canvas.value)return
    hand=createPickingHand(canvas.value)
    draw()
  }catch{
    // Keep the string highlights and contact markers available without WebGL.
    hand?.dispose()
    hand=undefined
  }
})
onUnmounted(()=>{stop();hand?.dispose()})
const label=computed(()=>props.action.direction || props.action.label.startsWith('闷拨')?props.action.label:props.action.contacts.map(c=>
  c.finger+' '+names[c.finger]+'拨 '+c.string+' 弦').join('、')||props.action.label)
const hit=(s:number)=>props.action.contacts.some(c=>c.string===s)
</script>

<template>
  <button class="picking" :title="label+(action.contacts.length?' · 点击慢看拨弦':'')" :aria-label="'右手拨弦示范 · '+label+(action.contacts.length?' · 慢看拨弦':'')"
    :disabled="!action.contacts.length" @click="$emit('replay')">
    <span class="heading">右手{{ action.source }}<small v-if="action.contacts.length">慢看<span>拨弦</span></small></span>
    <div class="soundhole" aria-hidden="true" :class="{flipped:mirror}">
    <svg viewBox="0 0 282 180">
      <defs>
        <linearGradient id="spruce" x2="1" y2=".3">
          <stop stop-color="#8f4218"/><stop offset=".5" stop-color="#efb76d"/><stop offset="1" stop-color="#ba6227"/>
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
          :stroke="hit(s)?'#ffdf92':'#f3dfc0'" :stroke-width="hit(s)?5:1+s*.36"/>
        <circle cx="18" r="12" :fill="hit(s)?'var(--accent)':'#382719'"/>
        <text :transform="mirror?'translate(36 0) scale(-1 1)':undefined" x="18" y="6">{{ s }}</text>
      </g>
    </svg>
    <canvas ref="canvas"/>
    <svg viewBox="0 0 282 180">
      <g :transform="'translate(0 '+wrist+')'">
        <g v-for="d in fingers" :key="d.finger" :data-finger="d.finger" :data-active="d.active">
          <g v-if="d.active" :transform="'translate('+d.x+' '+d.fy+')'+(mirror?' scale(-1 1)':'')">
            <circle r="14" fill="var(--accent)" stroke="white" stroke-width="2"/>
            <text y="6">{{ action.direction?(action.direction==='up'?'↑':'↓'):d.finger }}</text>
          </g>
        </g>
      </g>
    </svg>
    </div>
    <span class="action">{{ action.label }}</span>
  </button>
</template>

<style scoped>
.picking{position:absolute;right:var(--side);top:50%;transform:translateY(-50%);width:27%;height:94%;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;
  background:var(--paper);border:1px solid #fff;border-radius:20px;padding:9px 12px;box-shadow:0 5px 18px #672b0718}
.reflected .picking{left:var(--side);right:auto}
.heading,.action{font-size:clamp(12px,1.1vw,16px);font-weight:650;white-space:nowrap}
.heading{display:flex;align-items:center;justify-content:space-between;width:100%;color:var(--muted)}
small{color:var(--accent);font-size:12px}
.action{color:var(--accent)}
.soundhole{position:relative;width:100%;min-height:0;aspect-ratio:282/180;border-radius:12px;overflow:hidden}
.picking svg,canvas{position:absolute;inset:0;width:100%;height:100%;stroke:none}
canvas{object-fit:contain;opacity:.77;filter:drop-shadow(0 3px 4px #4b220b47)}
.flipped{transform:scaleX(-1)}
text{fill:white;font:700 18px system-ui;text-anchor:middle}
@media(max-width:720px), (max-height:560px){
  .picking{gap:3px;padding:5px;width:31%;height:auto;max-height:96%;border-radius:14px}
  .heading,.action{font-size:11px;justify-content:center}
  .soundhole{border-radius:9px}
  small{font-size:10px;margin-left:6px}
  small span{display:none}
}
@media(max-height:560px) and (orientation:landscape){
  .picking{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:repeat(2,minmax(0,1fr));height:94%;width:30%;gap:2px}
  .soundhole{grid-row:1/3;grid-column:1;height:100%;min-width:0;aspect-ratio:auto}
  .heading{align-self:end}
  small{display:none}
  .action{align-self:start}
}
</style>
