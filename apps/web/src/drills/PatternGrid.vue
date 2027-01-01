<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {beatCount} from './catalog'
import type {Recipe} from './custom'

const props=defineProps<{division:Recipe['division'],tokens:string[]}>()
const emit=defineEmits<{edit:[pattern:string]}>()
const cursor=ref(0)
const size=computed(()=>4*props.division)
const bars=computed(()=>Math.ceil(props.tokens.length/size.value))
const cell=computed(()=>props.tokens[cursor.value]!)
const accent=computed(()=>cell.value.startsWith('!'))
watch(()=>props.tokens.length,n=>cursor.value=Math.min(cursor.value,n-1))
function replace(value:string,advance=true){
  const cells=[...props.tokens]
  cells[cursor.value]=value
  emit('edit',cells.join(' '))
  if(advance && cursor.value<cells.length-1)cursor.value++
}
function append(copy:boolean){
  const start=Math.floor(cursor.value/size.value)*size.value
  const extra=copy?props.tokens.slice(start,start+size.value):Array(size.value-props.tokens.length%size.value).fill('-')
  cursor.value=props.tokens.length
  emit('edit',[...props.tokens,...extra].join(' '))
}
function remove(){
  const cells=[...props.tokens]
  const start=Math.floor(cursor.value/size.value)*size.value
  cells.splice(start,size.value)
  cursor.value=Math.min(start,cells.length-1)
  emit('edit',cells.join(' '))
}
</script>
<template>
<section aria-label="指法编排">
  <p>选中一格，再点指板填音，填完自动移到下一格。</p>
  <div class="measure" v-for="bar in bars" :key="bar">
    <small>第 {{ bar }} 小节</small>
    <div class="cells" :style="{'--count':size}">
      <button v-for="(_,i) in tokens.slice((bar-1)*size,bar*size)" :key="i" type="button"
        :aria-current="cursor===(bar-1)*size+i?'step':undefined" @click="cursor=(bar-1)*size+i">
        <small>{{ beatCount(i,division) }}</small>
        {{ tokens[(bar-1)*size+i]==='-'?'休':tokens[(bar-1)*size+i] }}
      </button>
    </div>
  </div>
  <div class="actions">
    <button type="button" :disabled="tokens.length>=64" @click="append(false)">{{ tokens.length%size?'补齐休止':'添加小节' }}</button>
    <button type="button" :disabled="tokens.length%size!==0 || tokens.length+size>64" @click="append(true)">复制当前小节</button>
    <button type="button" :disabled="bars===1" @click="remove">删除当前小节</button>
  </div>
  <div class="actions">
    <b>第 {{ Math.floor(cursor/size)+1 }} 小节 · {{ beatCount(cursor,division) }} 拍</b>
    <button type="button" :disabled="cell==='-'" :aria-pressed="accent" @click="replace(accent?cell.slice(1):'!'+cell,false)">重音</button>
    <button type="button" @click="replace('-')">休止</button>
  </div>
  <div class="neck">
    <small v-for="label in ['弦号','空弦','1 品','2 品','3 品','4 品']">{{ label }}</small>
    <template v-for="s in 6" :key="s">
      <small>{{ s }} 弦</small>
      <button type="button" v-for="f in [0,1,2,3,4]" :key="f" :aria-label="s+' 弦 '+f+' 品'"
        :aria-pressed="cell.endsWith(''+s+f)" @click="replace((accent?'!':'')+s+f)">{{ s }}{{ f }}</button>
    </template>
  </div>
</section>
</template>
<style scoped>
section{color:var(--accent);font-size:14px}
button{border-radius:10px;background:#fffc;min-height:40px;color:inherit}
button:hover{background:#ffd3a8}
button:disabled{opacity:.45}
.cells{display:grid;grid-template-columns:repeat(var(--count),minmax(0,1fr));gap:4px;margin:5px 0 12px}
.cells button{padding:5px 0;font-weight:600}
.cells small,.neck small{margin:0;color:inherit;font-weight:400;font-size:12px}
.actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:12px 0}
.actions b{margin-right:auto}
.actions button{padding:0 10px}
.neck{display:grid;grid-template-columns:repeat(6,1fr);align-items:center;text-align:center;gap:3px 0;margin-bottom:18px}
.neck button{border-radius:0;border-right:2px solid var(--rule);background:linear-gradient(transparent 48%,var(--rule) 48% 52%,transparent 52%),var(--tint)}
.neck button:nth-child(6n+2){border-right:4px solid #915029;background:#fff;border-radius:9px 0 0 9px}
.neck button:hover{background:#ffd3a8}
section button[aria-current],section button[aria-pressed=true]{background:var(--accent);color:white}
@media(max-width:1050px){.cells{grid-template-columns:repeat(min(8,var(--count)),minmax(0,1fr))}}
@media(max-width:550px){.cells{grid-template-columns:repeat(4,minmax(0,1fr))}.actions button{padding:0 7px;font-size:13px}}
</style>
