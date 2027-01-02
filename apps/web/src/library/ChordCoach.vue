<script setup lang="ts">
import {computed} from 'vue'
import type {Target} from '@guitar/core'
import {colors} from '../pose'
import {changeHints,fingerNames,locationOf,type Fingering} from './fingering'

const props=defineProps<{capo:number,hand:Fingering,target:Target,next:Fingering,nextTarget:Target,slow:boolean,following:boolean}>()
defineEmits<{slow:[]}>()
const open=computed(()=>props.target.notes.filter(n=>!n.fret).map(n=>n.string).join('、'))
const single=computed(()=>props.target===props.nextTarget)
const hints=computed(()=>changeHints(props.hand,props.next,props.capo))
const movable=computed(()=>!single.value && props.hand.source!=='仅示弦品' && props.next.source!=='仅示弦品' &&
  (props.hand.grip.length || props.next.grip.length))
</script>

<template>
  <section class="coach" aria-label="和弦指法与换指">
    <div class="instructions">
      <div class="positions">
        <b>{{ following && target.chordLabel ? target.chordLabel+' · ' : '' }}{{ hand.source }}</b>
        <span v-for="p in hand.grip" :key="p.finger">
          <i :style="{background:colors[p.finger-1]}">{{ p.finger }}</i>
          {{ fingerNames[p.finger-1] }}{{ p.barreTo?'横按':'' }} {{ locationOf(p,capo) }}
        </span>
        <span v-if="open">{{ open }} 弦空弦</span>
        <span v-if="hand.source==='仅示弦品'">这组按法超出示范范围</span>
      </div>
      <div v-if="!single" class="change">
        <b>{{ slow?'正在换到':'下一组' }} {{ nextTarget.chordLabel }}</b>
        {{ hints.join('，') }}
      </div>
      <div v-else class="change">循环内只有一组手型，扩大区间可练习换指。</div>
    </div>
    <button v-if="movable && !following" @click="$emit('slow')">{{ slow?'停止示范':'慢看换指' }}</button>
  </section>
</template>

<style scoped>
.coach{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;margin:0 0 12px;
  background:var(--paper);border:1px solid #fff;border-radius:18px;font-size:14px;line-height:1.6;color:var(--ink)}
.positions,.positions span{display:flex;align-items:center;gap:4px}
.positions{flex-wrap:wrap;gap:4px 16px}
.positions span{white-space:nowrap}
i{border-radius:50%;width:1.5em;line-height:1.5;text-align:center;color:white;font-style:normal;font-weight:700}
.change{margin-top:4px;overflow-wrap:anywhere}
b{color:var(--accent)}
.change b{margin-right:10px}
button{flex:none;padding:0 16px;min-height:42px;color:white;background:var(--accent);border-radius:24px;font-weight:600}
button:hover{background:#a0400b}
@media(max-width:790px), (max-height:640px){
  .coach{font-size:12px;padding:8px 10px;gap:6px;margin-bottom:8px;line-height:1.5}
  .positions{gap:2px 8px}
  button{padding:0 9px;min-height:38px}
}
@media(max-width:490px){
  .coach{display:block;position:relative}
  .positions{min-height:38px}
  .coach:has(button) .positions{padding-right:69px}
  .positions b{flex-basis:100%}
  button{position:absolute;top:7px;right:7px}
}
@media(max-width:370px) and (orientation:portrait){
  .coach{font-size:11px;line-height:1.4;padding:5px 7px}
  .positions{gap:2px 6px}
}
@media(max-height:560px) and (orientation:landscape){
  .coach{font-size:11px;margin-bottom:4px;padding:3px 8px;border-radius:12px}
  .change{margin:0}
}
</style>
