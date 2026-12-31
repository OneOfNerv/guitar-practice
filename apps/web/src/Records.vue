<script setup lang="ts">
import {ref,onUnmounted} from 'vue'
import {clips,type Clip} from './recordings'
import {historyRows as rows,clock,stamp,resume,warning} from './journal'
const tab=ref(location.hash==='#clips'?2:0)
const files=ref<(Clip & {url:string})[]>([])
let closed=false
clips.orderBy('at').reverse().toArray().then(data=>{
  if(!closed) files.value=data.map(c=>({...c,url:URL.createObjectURL(c.data)}))
}).catch(()=>warning.value='无法读取录音')
onUnmounted(()=>{closed=true;files.value.forEach(c=>URL.revokeObjectURL(c.url))})
async function discard(c:Clip & {url:string}){
  if(!confirm('删除这段录音？'))return
  try{await clips.delete(c.id)}catch{warning.value='无法删除录音，请检查存储权限。';return}
  URL.revokeObjectURL(c.url)
  files.value=files.value.filter(f=>f.id!==c.id)
}
const total=rows.value.reduce((s,r)=>s+r.seconds,0)
const days=new Set(rows.value.map(r=>new Date(r.at).toDateString())).size
</script>
<template>
<div class="tabs"><button v-for="(t,i) in ['练习概览','历史记录','我的录音']" :aria-pressed="tab===i" @click="tab=i">{{ t }}</button></div>
<div class="panel">
<template v-if="tab===0">
<h2>{{ clock(total) }}</h2><p>累计练习 {{ days }} 天 · {{ rows.length }} 次 · 录音 {{ files.length }} 段</p>
<h3>最近练习</h3>
</template>
<template v-if="tab!==2">
<p v-if="!rows.length">完成第一次练习后，可以在这里查看报告。</p>
<a class="rowLink" v-for="r in rows.slice(0,tab?rows.length:5)" :key="r.id" :href="r.removed?undefined:resume(r)">
<div><b>{{ r.title }}</b><small>{{ stamp(r.at) }} · {{ clock(r.seconds) }} · 第 {{ r.bar }} 小节</small>
<small v-if="r.judged">跟练命中 {{ r.hits }} / {{ r.judged }}</small></div>{{ r.removed?'曲谱已移除':'继续 ›' }}</a>
</template>
<template v-else>
<p v-if="!files.length">在练习工作台点击录音，停止后会自动保存在本机。</p>
<div class="rowLink" v-for="c in files" :key="c.id">
<div>{{ c.title }}<small>{{ stamp(c.at) }}</small></div>
<audio controls :src="c.url"/><button @click="discard(c)">删除</button>
</div>
</template>
</div>
</template>
