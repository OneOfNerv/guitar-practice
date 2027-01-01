<script setup lang="ts">
import {computed} from 'vue'
import {summary,type Attempt,type FollowTransport} from '@guitar/core'
const props=defineProps<{run:FollowTransport}>()
defineEmits<{retry:[number]}>()
const pct=(v:number|null)=>v===null?'暂无有效数据':Math.round(v*1000)/10+'%'
const ms=(v:number|null)=>v===null?'—':Math.round(v)+' ms'
const wait=computed(()=>props.run.plan.mode==='wait')
const rhythm=computed(()=>props.run.plan.mode==='rhythm')
const groups=computed(()=>{
  const rows=props.run.results
  const rounds=Array.from({length:props.run.plan.rounds},(_,i)=>({
    title:'第 '+(i+1)+' 轮',rows:rows.filter(r=>r.iteration===i)
  })).filter(g=>g.rows.length)
  if(rounds.length>1) rounds.unshift({title:'全部轮次',rows})
  return rounds.map(g=>({title:g.title,...summary(g.rows)}))
})
const bars=computed(()=>{
  const map=new Map<number,Attempt[]>()
  for(const r of props.run.results){
    if(!map.has(r.bar)) map.set(r.bar,[])
    map.get(r.bar)!.push(r)
  }
  return [...map].map(([bar,rows])=>{
    const issues=rows.filter(r=>wait.value?r.attempts>1 || (r.verdict==='skipped' && !r.interrupted):
      ['early','late','miss','wrongPitch'].includes(r.verdict)).length
    return {bar,issues}
  }).sort((a,b)=>b.issues-a.issues)
})
</script>
<template>
  <article>
    <h3>{{ wait?'弹对再走':rhythm?'节奏跟练':'节拍跟练' }}报告 · 第 {{ run.plan.from }}–{{ run.plan.to }} 小节</h3>
    <p v-if="!groups.length">暂无有效数据</p>
    <div v-for="g in groups" :key="g.title" class="group">
      <strong>{{ g.title }}</strong>
      <template v-if="wait">
        首次命中率 {{ pct(g.first) }} · 尝试 {{ g.attempts }} 次 · 主动跳过 {{ g.manualSkips }} 次 · 停留 {{ (g.dwellMs/1000).toFixed(1) }} 秒
      </template>
      <template v-else>
        <div>覆盖率 {{ pct(g.coverage) }}<template v-if="!rhythm"> · 音高达标率 {{ pct(g.pitch) }}</template> · 命中率 {{ pct(g.hit) }}</div>
        <div>准时 {{ g.counts.hit }} · 抢拍 {{ g.counts.early }} · 拖拍 {{ g.counts.late }}<template v-if="!rhythm"> · 音错 {{ g.counts.wrongPitch }}</template> · 漏弹 {{ g.counts.miss }} · 不确定 {{ g.counts.uncertain }} · 跳过 {{ g.counts.skipped }}</div>
        <div>节奏偏差中位数 {{ ms(g.median) }} · 绝对偏差中位数 {{ ms(g.absolute) }}</div>
        <b v-if="(g.coverage??0)<.7">覆盖率不足 70%，存在不确定或中断的目标，暂不排名。</b>
      </template>
    </div>
    <div v-if="!wait">额外拨弦 {{ run.extras.length }} 次</div>
    <details v-if="bars.length" open>
      <summary>按小节重练 · 优先显示需改进的小节</summary>
      <button v-for="b in bars" :key="b.bar" @click="$emit('retry',b.bar)">
        重练第 {{ b.bar }} 小节{{ b.issues?' · '+b.issues+' 处待练':'' }}
      </button>
    </details>
  </article>
</template>
<style scoped>
article { border-top:1px solid #ffffffaa; margin-top:18px; color:var(--ink) }
h3,strong { color:var(--ink) }
.group { margin:10px 0; background:#ffffff70; padding:12px; border-radius:14px }
details { margin-top:12px; max-height:260px; overflow:auto }
summary { cursor:pointer }
button { background:#fff; border-radius:24px; padding:0 14px; margin:8px 6px 0 0; min-height:44px; color:var(--accent) }
</style>
