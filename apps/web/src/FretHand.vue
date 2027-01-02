<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { Grip } from './exercise'
import { colors, targets, interpolate, connectedPose, transitionSeconds, type Pose } from './pose'
import type {Connection} from '@guitar/core'

const props = defineProps<{ grip: Grip, mirror: boolean, base?:number, arrival?:Connection|undefined }>()
const canvas = ref<HTMLCanvasElement>()
const markers = ref<HTMLElement[]>([])
const ghosts = ref<HTMLElement[]>([])
const fallback = ref(false)
let hand: ReturnType<typeof import('./hand').createHand> | undefined
let frame = 0
let current = targets(props.grip)
let destination = props.grip
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

function draw(pose: Pose) {
  current = pose
  hand?.pose(pose)
  ghosts.value.forEach(el=>{
    const i = Number(el.dataset.index)
    const dest = goal?.pads[i]
    const p = pose.pads[i]!
    el.hidden = !dest?.press || Math.hypot(dest.x-p.x,dest.y-p.y)<8 || p.lift<18
    if (!el.hidden && dest) {
      el.style.left = dest.x/2172*100+'%'
      el.style.top = dest.y/724*100+'%'
    }
  })
  markers.value.forEach(el => {
    const pad = pose.pads[Number(el.dataset.index)]!
    el.style.left = pad.x/2172*100+'%'
    el.style.top = pad.y/724*100+'%'
    if(pad.barre || el.style.getPropertyValue('--barre')){
      el.style.setProperty('--barre',pad.barre?pad.barre/724*100+'cqh':'')
      el.classList.toggle('barre',!!pad.barre)
    }
    el.style.opacity = String(pad.press * (1 - .006*pad.lift))
    el.hidden = pad.press < .01
  })
}

// The player calls this during the approach to the next beat, using audio time.
let origin: Pose
let goal: Pose

function approach(grip: Grip, progress: number,link?:Connection) {
  if (reduced.matches) return
  if (destination !== grip) {
    cancelAnimationFrame(frame)
    origin = link?targets(props.grip):current
    goal = targets(grip)
    destination = grip
  }
  if (goal) draw(link?connectedPose(origin,goal,progress,link.kind):interpolate(origin,goal,progress))
}
function settle() {
  cancelAnimationFrame(frame)
  destination = props.grip
  goal = targets(props.grip)
  draw(goal)
}
// Keep the current joint positions when a new manual target interrupts playback.
function redirect() {
  cancelAnimationFrame(frame)
  destination = props.grip
}
function replay(startGrip:Grip,link:Connection){
  if(reduced.matches)return settle()
  cancelAnimationFrame(frame)
  const from=targets(startGrip)
  const to=goal=targets(props.grip)
  destination=props.grip
  const start=performance.now()
  const step=(now:number)=>{
    const t=Math.max(0,(now-start-90)/180)
    draw(connectedPose(from,to,t,link.kind))
    if(t<1)frame=requestAnimationFrame(step)
  }
  frame=requestAnimationFrame(step)
}
defineExpose({ approach, settle, redirect, replay })
watch(() => props.grip, (grip,previous) => {
  if (grip === destination || reduced.matches) return settle()
  cancelAnimationFrame(frame)
  destination = grip
  const from = current
  const to = goal = targets(grip)
  const arrival=props.arrival
  const duration = arrival?240:transitionSeconds(previous,grip)*1000
  const start = performance.now()
  function step(now: number) {
    const t = (now-start)/duration
    draw(arrival?connectedPose(from,to,t,arrival.kind):interpolate(from,to,t))
    if (t < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
})
onMounted(async () => {
  settle()
  try {
    const { createHand } = await import('./hand')
    if (!canvas.value) return
    hand = createHand(canvas.value)
    draw(current)
  } catch {
    fallback.value = true
  }
})
onUnmounted(() => { cancelAnimationFrame(frame); hand?.dispose() })
</script>

<template>
  <div class="hand" :aria-label="grip.map(p => p.finger+(p.barreTo?' 指横按 '+p.string+'–'+p.barreTo:' 指按 '+p.string)+' 弦 '+(p.fret+(base??0))+' 品').join('，')">
    <canvas ref="canvas" v-show="!fallback"/>
    <i v-for="(_,i) in colors" :key="'hint'+i" ref="ghosts" hidden :data-index="i"/>
    <span v-for="(color,i) in colors" ref="markers" :key="i" :data-index="i"
      :class="{ reflected: mirror }" :style="{background:color}">{{ i+1 }}</span>
    <small v-if="fallback" :class="{ reflected: mirror }">3D 不可用 · 仅显示指位</small>
  </div>
</template>

<style scoped>
.hand { position: absolute; inset: 0; pointer-events: none; z-index: 1; container-type:size }
.barre::before {content:'';position:absolute;bottom:100%;width:65%;height:var(--barre);background:inherit;opacity:.75;border:1px solid white;border-radius:12px 12px 0 0}
canvas { position: absolute; left: 33.61%; top: 0; width: 49.724%; height: 100%; opacity: .77; filter: drop-shadow(0 3px 5px #4b220b47); mask-image: linear-gradient(black 79%,transparent 99%) }
span:not([hidden]) { position: absolute; translate: -50% -50%; border: 2px solid white; width: clamp(18px,1.9vw,29px); aspect-ratio: 1; border-radius: 50%; color: white; font: bold clamp(12px,1.2vw,18px) system-ui; display: grid; place-items: center; box-shadow: 0 2px 6px #1236 }
.reflected { transform: scaleX(-1) }
small { position: absolute; top: 8%; left: 44% }
i:not([hidden]) { position:absolute; translate:-50% -50%; width:clamp(18px,1.9vw,29px); aspect-ratio:1; border:2px dashed #ffdf92; background:#f7a33157; border-radius:50%; box-shadow:0 0 8px #a0400b }
</style>
