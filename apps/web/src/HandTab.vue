<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import {techniqueNames,type PracticeScore,type Verdict} from '@guitar/core'
import {beatCount} from './drills/catalog'
import type { Step } from './exercise'

const props = defineProps<{ xTab:boolean, steps: Step[], beat: number, begin: number, end: number, a: number, b: number,
  score:PracticeScore, barIndex:number, imported:boolean, division:number, paged:boolean, tick:number, marks:Map<string,Verdict>|null }>()
const symbols:Record<Verdict,string>={hit:'✓',early:'早',late:'晚',wrongPitch:'×',miss:'漏',uncertain:'?',skipped:'跳'}
function result(index:number){
  const verdict=props.marks?.get(props.score.targets[index]!.id)
  return verdict?symbols[verdict]:''
}

const bar=computed(()=>props.score.bars[props.barIndex]!)
const startIndex=computed(()=>{
  let lo=0,hi=props.steps.length
  while(lo<hi){
    const mid=(lo+hi)>>>1
    if(props.score.targets[mid]!.start<bar.value.start) lo=mid+1
    else hi=mid
  }
  return lo
})
const fraction=(at:number)=>(at-bar.value.start)/(bar.value.end-bar.value.start)
function beatLabel(index:number){
  if(!props.imported)return beatCount(index,props.division)
  const offset=props.score.targets[index]!.start-bar.value.start
  const beat=offset*bar.value.den/3840
  return Number.isInteger(beat)?beat+1:'·'
}
function dead(index:number,string:number){
  return props.score.targets[index]!.notes.some(n=>n.string===string && n.technique==='dead')
}
const sheet=ref<HTMLElement>()
const width=computed(()=>{
  let gap=1
  for(const {index} of columns.value){
    const t=props.score.targets[index]!
    gap=Math.min(gap,fraction(Math.min(props.score.targets[index+1]?.start??bar.value.end,bar.value.end))-fraction(t.start))
  }
  return Math.ceil((links.value.length?50:32)/gap)+64
})
watch(()=>props.tick,()=>{
  const el=sheet.value
  if(!el || !props.paged) return
  const x=32+(el.scrollWidth-64)*fraction(props.tick)
  if(x<el.scrollLeft+30 || x>el.scrollLeft+el.clientWidth-30) el.scrollLeft=Math.max(0,x-el.clientWidth*.3)
},{flush:'post'})
const emit = defineEmits<{ select: [index: number], range:[a:number,b:number], dragStart:[] }>()
const drag = ref<{x:number,first:number,last:number,id:number,active:boolean}>()
let suppress = false
function startDrag(e: PointerEvent,index: number) {
  if (!e.isPrimary || e.button!==0) return
  suppress = false
  const first = barNumber(index)
  drag.value = {x:e.clientX,first,last:first,id:e.pointerId,active:false}
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function moveDrag(e: PointerEvent) {
  const d = drag.value
  if (!d || d.id!==e.pointerId) return
  if (!d.active) {
    if (Math.abs(e.clientX-d.x)<7) return
    d.active = true
    // Capture on the stable track before the playing range expands on pause.
    track.value?.setPointerCapture(e.pointerId)
    emit('dragStart')
  }
  const el = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-bar]')
  if (el) d.last = Number(el.dataset.bar)
}
function endDrag(e: PointerEvent) {
  const d = drag.value
  if (!d || d.id!==e.pointerId) return
  drag.value = undefined
  if (d.active) {
    suppress = true
    emit('range',Math.min(d.first,d.last),Math.max(d.first,d.last))
  }
}
function barNumber(index:number){
  return props.paged?props.barIndex+1:Math.floor(index/4)+1
}
function cellLabel(step:Step,index:number){
  if(props.division>1){
    const note=step.strokes[0]
    const action=note && !step.name?note.string+' 弦 '+note.fret+' 品':step.name
    return '第 '+barNumber(index)+' 小节 '+beatLabel(index)+' 拍 '+action+' '+step.cue
  }
  if(!step.strokes.length)return '休止 '+beatLabel(index)
  if(props.imported)return step.strokes.map(n=>n.string+'弦'+n.fret+'品'+(n.incoming?' '+techniqueNames[n.incoming.kind]+(n.incoming.inferred?'（推断）':''):'')).join('、')
  if(harmony.value)return step.name+' 第 '+(index%4+1)+' 拍'
  return '第 '+(index+1)+' 拍，第 '+step.strokes[0]!.string+' 弦'
}
function selected(index:number) {
  const d = drag.value
  const bar = barNumber(index)
  return d?.active ? bar>=Math.min(d.first,d.last) && bar<=Math.max(d.first,d.last)
    : (props.a!==1 || props.b!==props.score.bars.length) && bar>=props.a && bar<=props.b
}
const harmony = computed(() => !props.paged && !!props.steps[0]?.name)
function chordStart(index:number){
  return !props.imported && props.paged && props.steps[index]!.name &&
    (index===startIndex.value || props.steps[index-1]?.name!==props.steps[index]!.name)
}
const columns = computed(() => {
  const steps = props.steps
  if(props.paged){
    const list=[]
    for(let index=startIndex.value;index<steps.length && props.score.targets[index]!.start<bar.value.end;index++)
      list.push({index,step:steps[index]!})
    return list
  }
  if (!harmony.value) return steps.map((step,index) => ({step,index}))
  // Buffer both ends of the loop so the cursor never jumps across blank paper.
  const length = props.end - props.begin
  return Array.from({length:length+10},(_,i) => {
    const index = props.begin + (i+length-3)%length
    return {step:steps[index]!,index}
  })
})
const links=computed(()=>props.imported?columns.value.flatMap(({step,index})=>step.strokes.flatMap(n=>{
  if(!n.outgoing && !n.incoming)return []
  const visible=[n.outgoing,n.incoming && n.incoming.start<bar.value.start?n.incoming:undefined]
  return visible.flatMap(c=>{
    if(!c)return []
    const start=Math.max(0,fraction(c.start)),end=Math.min(1,fraction(c.end))
    const before=c.start<bar.value.start?32:0
    const slide=c.kind==='slide' || c.kind==='shift'
    return [{...c,index,letter:slide?'S':c.kind==='hammer'?'H':'P',
      path:slide?(c.to>c.from?'M0 15L100 3':'M0 3L100 15'):'M0 11Q50 -8 100 11',
      style:{top:(n.string-1)*20+'%',left:'calc('+(32-before)+'px + (100% - 64px) * '+start+')',
        width:'calc('+before+'px + (100% - 64px) * '+(end-start)+')'}}]
  })
})):[])
const track = ref<HTMLElement>()
let last = props.beat
function move(position: number) {
  last = position
  if (!track.value) return
  const offset = matchMedia('(prefers-reduced-motion: reduce)').matches ? Math.floor(position) : position
  track.value.style.transform = harmony.value ? 'translateX('+(-12.5*(offset-props.begin+1))+'%)' : ''
}
onMounted(() => move(props.beat))
watch(() => [props.steps,props.beat,props.begin,props.end], () => move(Math.floor(last)===props.beat ? last : props.beat))
defineExpose({move})

// Ink paths for the four handwritten beat numbers.
const digits = [
  'M4 10 Q9 7 12 3 L9 23 M4 23 L15 22',
  'M3 9 C7 -3 22 3 13 12 L2 23 Q9 21 17 22',
  'M3 6 Q12 0 16 4 Q15 8 8 12 C25 8 11 30 2 21',
  'M10 2 L2 15 L18 13 M15 5 L12 24',
]
</script>

<template>
  <section class="paper" :class="{ scrolling:harmony }" aria-label="练习六线谱">
    <svg class="clef" viewBox="0 0 82 112" :aria-label="'TAB '+bar.num+'/'+bar.den">
      <path d="M4 12 Q20 8 35 9 M21 11 L16 36 M3 69 Q12 49 24 40 L26 68 M7 59 L31 56 M12 77 L7 101 M6 79 C31 66 38 79 14 88 C39 82 28 103 5 101"/>
      <template v-if="bar.num===4 && bar.den===4">
        <path v-for="y in [25,59]" :key="y" :transform="'translate(51 '+y+') scale(1.25)'" :d="digits[3]"/>
      </template>
      <text v-else x="61" y="51">{{ bar.num }}<tspan x="61" y="84">{{ bar.den }}</tspan></text>
    </svg>
    <div class="staff">
      <svg class="lines" viewBox="0 0 800 100" preserveAspectRatio="none" aria-hidden="true">
        <path v-for="i in 6" :key="i" :transform="'translate(0 '+(i-1)*20+')'"
          :d="'M0 0 Q200 '+ (i%3-1)*2 +' 400 0 T800 0'"/>
        <path v-if="!harmony && !paged" d="M1 -1 L0 101 M401 0 L399 100 M792 -1 L791 101"/>
        <path v-if="!harmony" d="M799 0 L798 100" stroke-width="4"/>
      </svg>
      <div ref="sheet" class="window" :class="{wide:paged,stacked:paged && (!!steps[0]?.name || columns.some(c=>c.step.strokes.length>1))}">
        <div ref="track" class="track" :style="paged?{minWidth:width+'px'}:{}" @pointermove="moveDrag" @pointerup="endDrag" @pointercancel="drag=undefined">
          <i v-if="paged" :style="{left:'calc(32px + (100% - 64px) * '+fraction(tick)+')'}"/>
          <div v-for="(link,i) in links" :key="'link'+i" class="connection" :data-kind="link.kind"
            :class="{inferred:link.inferred,playing:beat===link.index || score.targets[beat]?.start===link.end}"
            :style="link.style" aria-hidden="true">
            <svg viewBox="0 0 100 18" preserveAspectRatio="none"><path :d="link.path"/></svg>
            <strong>{{ link.letter }}</strong>
          </div>
          <button v-for="({step,index},i) in columns" :key="i"
            :class="{ bar:harmony && index%4===0, chosen:selected(index), outside: !paged && (index<begin || index>=end) }"
            :style="paged?{left:'calc(32px + (100% - 64px) * '+fraction(score.targets[index]!.start)+')'}:{}"
            :aria-current="beat===index && (!harmony || i===index-begin+3) ? 'step' : undefined"
            :aria-label="cellLabel(step,index)"
            :tabindex="harmony && (i<3 || i>=end-begin+3) ? -1 : 0"
            :data-bar="barNumber(index)"
            @pointerdown="startDrag($event,index)"
            @click="!suppress || !$event.detail ? emit('select',index) : undefined">
            <b v-if="imported && score.targets[index]!.chordLabel" class="shape">{{ score.targets[index]!.chordLabel }}</b>
            <b v-else-if="chordStart(index)" class="shape">{{ step.name }}</b>
            <b v-if="step.accent" class="accent">›</b>
            <b v-if="harmony && index%4===0">{{ step.name }}</b>
            <span v-for="note in step.strokes" :key="note.string"
              :style="{ top: (note.string-1)*20+'%', rotate: (i%3-1)*5+'deg' }">
              <template v-if="dead(index,note.string)">×</template>
              <svg v-else-if="xTab" class="x-note" viewBox="0 0 20 26" aria-hidden="true">
                <path d="M3 5 L17 21 M17 5 L3 21"/>
              </svg>
              <template v-else-if="note.fret>4">{{ note.fret }}</template>
              <svg v-else viewBox="0 0 20 26">
                <path v-if="note.fret" :d="digits[note.fret-1]"/>
                <path v-else d="M13 3 C5 1 -1 22 7 23 C16 25 21 2 12 3 L10 4"/>
              </svg>
            </span>
            <span v-if="!step.strokes.length" style="top:50%">休</span>
            <em v-if="result(index)" :class="{hit:result(index)==='✓'}">{{ result(index) }}</em>
            <svg v-else-if="!paged" class="digit" viewBox="0 0 20 26"><path :d="digits[index%4]"/></svg>
            <small v-else>{{ beatLabel(index) }}</small>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.paper {
  display: flex;
  align-items: center;
  padding: 0 4%;
  height: clamp(188px, 28svh, 310px);
  border: 1px solid white;
  border-radius: 26px;
  background: linear-gradient(115deg,#fffefa,#fffcf4);
  box-shadow: 0 16px 38px #7f421015, 0 3px 5px #65584013;
  color: var(--ink);
}
svg { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 2.6 }
.clef { width: 10%; max-height: 70%; margin-right: 2%; stroke-width: 3.5 }
.staff { position: relative; display: flex; flex: 1; height: 53%; margin-bottom: 1.4rem }
.lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; stroke-width: 1.45 }
.lines path { vector-effect: non-scaling-stroke }
button { position: relative; flex: 1; min-width: 0; height: 100% }
span, .digit { position: absolute; left: 50%; transform: translate(-50%,-50%) }
span { display: grid; place-items: center; width: 28px; height: 28px; background: #fffdf7; border-radius: 50%; transform-origin: 0 0 }
span svg { width: 19px; stroke-width: 3.1 }
.digit { top: calc(100% + 36px); width: 14px; opacity: .68 }
button[aria-current] { color: var(--accent); background: linear-gradient(90deg,transparent,#ea81381a,transparent) }
button[aria-current]::before {
  content: ''; position: absolute; inset: -16% auto auto 50%; height: 132%; width: 2px;
  background: currentColor; transform: translateX(-50%);
}
button[aria-current] span { width: 37px; height: 37px; color: white; background: var(--accent); box-shadow: 0 3px 8px #a34b173d }
button[aria-current] .digit { opacity: 1; stroke-width: 3.6 }
button.outside { opacity: .35 }
button:hover { color: var(--accent) }
@media (max-width: 640px) {
  .paper { height: clamp(180px, 26svh, 240px); border-radius: 20px }
  .clef { width: 12% }
  .digit { top: calc(100% + 30px); width: 12px }
  span { width: 20px; height: 20px }
  span svg { width: 14px }
  button[aria-current] span { width: 28px; height: 28px }
}
.window { position: absolute; inset: -55% 0; overflow: clip }
.track { position: absolute; inset: 26.19% 0; display: flex }
.track button { flex: 0 0 12.5% }
.scrolling .staff { margin-bottom: 0 }
.scrolling .staff::before {
  content: ''; position: absolute; top: -15%; bottom: -14%; width: 2px; left: 31.25%;
  z-index: 1; background: var(--accent); box-shadow: 0 0 8px #b8521566; pointer-events: none;
}
.scrolling button[aria-current]::before { display: none }
.scrolling .window { z-index: 2 }
.scrolling span { z-index: 1; width: 21px; height: 21px }
.scrolling span svg { width: 14px }
.scrolling button[aria-current] span { width: 23px; height: 23px }
.bar { border-left: 1.5px solid currentColor }
.bar b { position: absolute; top: -36px; left: 9%; font: italic 700 21px Georgia,serif }
.scrolling .digit { top: calc(100% + 27px) }
@media (max-height: 795px), (max-width:640px) {
  .scrolling span, .scrolling button[aria-current] span { width: 17px; height: 17px }
  .scrolling span svg { width: 12px }
  .bar b { font-size: 17px; top: -33px }
}
.track button { touch-action: pan-y; user-select: none; -webkit-user-select: none }
.track button.chosen { box-shadow: inset 0 -3px var(--accent); background-color: #de6d1612 }
.wide { overflow-x:auto; overflow-y:hidden; scrollbar-width:thin }
.wide button { position:absolute; width:32px; transform:translateX(-50%); touch-action:auto }
.wide button[aria-current]::before { display:none }
.wide i { position:absolute; height:130%; top:-15%; width:2px; background:var(--accent); pointer-events:none }
.wide span { font:italic bold 16px Georgia,serif }
.connection{position:absolute;height:18px;transform:translateY(-50%);pointer-events:none;color:#713d1c}
.connection svg{width:100%;height:100%;display:block}
.connection path{vector-effect:non-scaling-stroke;stroke-width:1.7}
.connection.inferred path{stroke-dasharray:3 3}
.connection strong{position:absolute;left:50%;bottom:calc(50% + 5px);transform:translateX(-50%);min-width:0;color:inherit;font:bold 12px/1 Georgia,serif;background:#fffdf7;padding:0 2px;border-radius:3px}
.connection.playing{color:var(--accent)}
.connection.playing strong{color:white;background:var(--accent)}
@media(max-height:560px){.connection strong{font-size:10px;bottom:calc(50% + 3px)}}
.clef text { text-anchor:middle; font:bold 31px Georgia; fill:currentColor; stroke:none }
em,small { position:absolute; left:50%; transform:translateX(-50%); top:calc(100% + min(2.8svh,23px)); font:italic 16px Georgia; color:var(--muted) }
em { font:bold 15px system-ui; color:#ac4214 }
em.hit { color:#00714a }
@media (max-height: 560px) and (orientation:landscape) {
  .paper { height: clamp(114px,36svh,200px); border-radius: 18px }
  .staff { margin: 0; height: 52% }
  .bar b { top: -25px; font-size: 15px }
  .digit,.scrolling .digit { top: calc(100% + 19px); width: 11px }
  .scrolling span,.scrolling button[aria-current] span { width: 14px; height: 14px }
  .scrolling span svg { width: 10px }
  .wide small,.wide em { top:calc(100% + 15px); font-size:12px }
  .wide button[aria-current] span { width:23px; height:23px }
  .wide span svg { width:13px }
}
.shape,.accent{position:absolute;top:-30px;left:50%;transform:translateX(-50%);font-size:15px}
.shape{white-space:nowrap;max-width:60px;overflow:hidden;text-overflow:ellipsis}
.accent{font:bold 24px/1 Georgia;color:#b05b14;top:-32px}
.shape+.accent{left:100%}
.stacked span,.stacked button[aria-current] span{width:clamp(14px,2.2svh,22px);height:clamp(14px,2.2svh,22px)}
.stacked span svg{width:70%}
@media(max-height:560px){.shape,.accent{top:-23px;font-size:13px}.stacked span,.stacked button[aria-current] span{width:11px;height:11px}}
</style>
