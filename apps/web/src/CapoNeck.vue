<script setup lang="ts">
import {computed,ref,watchEffect} from 'vue'
import acoustic from './assets/acoustic.png'
import {neckView} from './pose'

const props=defineProps<{capo:number,base:number}>()
const view=computed(()=>neckView(props.capo,props.base))
const canvas=ref<HTMLCanvasElement>()
const art=new Image()
const loaded=ref(false)
art.onload=()=>{loaded.value=true}
art.src=acoustic
const percent=(x:number)=>x/2172*100+'%'
const frets=computed(()=>{
  const {wire}=view.value
  const visible=[]
  for(let n=1;wire(n-1)<2172;n++){
    const left=wire(n-1),right=wire(n)
    if(right>0)visible.push({n,left,right,mid:(left+right)/2})
  }
  return visible
})
// The artwork ends at fret eight. Sample its plain and inlaid wood
// between wire centres so higher positions keep the same strings and trim.
watchEffect(()=>{
  const ctx=canvas.value?.getContext('2d')
  if(!ctx || !loaded.value)return
  ctx.clearRect(0,0,2172,724)
  const nut=Math.round(view.value.wire(0))
  if(nut>0)ctx.drawImage(art,0,0,830,724,nut-830,0,830,724)
  for(const {n,left,right} of frets.value){
    const x=Math.round(left),width=Math.round(right)-x
    const dot=[3,5,7,9].includes(n%12)
    const [a,b]=n===1?[830,1031]:dot?[1216,1390]:[1390,1556]
    ctx.drawImage(art,a,0,b-a,724,x,0,width,724)
    if(n%12===0)for(const y of [275,418])
      ctx.drawImage(art,1285,350,39,39,x+width/2-19,y-19,39,39)
  }
})
</script>

<template>
  <canvas ref="canvas" class="board" width="2172" height="724" role="img" aria-label="六弦木吉他指板"/>
  <span v-for="f in frets" :key="f.n" class="fret-number" :class="{clamped:f.n===capo}"
    :style="{left:percent(f.mid)}" aria-hidden="true">{{ f.n }}</span>
  <!-- Front view: the lever sits behind the neck. Centre the bar just before the wire. -->
  <svg v-if="capo" class="capo" role="img" :aria-label="'变调夹 · 第 '+capo+' 品'" viewBox="0 0 72 348"
    preserveAspectRatio="none" :style="{left:percent(view.wire(capo)-54),width:percent(72)}">
    <defs>
      <linearGradient id="capo-metal">
        <stop stop-color="#131110"/><stop offset=".1" stop-color="#676461"/>
        <stop offset=".23" stop-color="#393635"/><stop offset=".55" stop-color="#262422"/>
        <stop offset=".87" stop-color="#100f0e"/><stop offset="1" stop-color="#504944"/>
      </linearGradient>
      <radialGradient id="capo-pin" cx=".34" cy=".32">
        <stop stop-color="#ffedcd"/><stop offset=".7" stop-color="#b67b3c"/><stop offset="1" stop-color="#694427"/>
      </radialGradient>
    </defs>
    <rect y="41" width="72" height="294" rx="10" fill="#151311"/>
    <g stroke="#100f0e" stroke-width="3">
      <rect x="6" y="2" width="60" height="344" rx="20" fill="url(#capo-metal)"/>
      <circle cx="36" cy="31" r="18" fill="#262320"/>
      <circle cx="36" cy="31" r="13" fill="url(#capo-pin)"/>
    </g>
    <path d="M13 324V22Q13 7 28 7H44" fill="none" stroke="#eee5d8" stroke-opacity=".38" stroke-linecap="round" stroke-width="2"/>
    <path d="M27 31H45" stroke="#5c3d27" stroke-width="4"/>
  </svg>
</template>

<style scoped>
.board{width:100%;height:100%;filter:drop-shadow(0 12px 10px #29160142)}
.capo,.fret-number{position:absolute;pointer-events:none;z-index:1}
.capo{top:calc(182 / 724 * 100%);height:calc(348 / 724 * 100%);translate:-50%;filter:drop-shadow(2px 3px 2px #1b0f0966)}
.fret-number{top:76%;translate:-50%;font-size:clamp(10px,1vw,15px);font-weight:600;color:var(--ink);text-shadow:0 0 4px #fff5e9}
.clamped{color:var(--accent);font-weight:800}
</style>
