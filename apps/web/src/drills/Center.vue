<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {historyRows,params,resume} from '../journal'
import {drills,drillLink,groups,groupLink,byTitle,levels,matchingDrills} from './catalog'
import {passed} from './progress'
import Glyph from '../Glyph.vue'
import Composer from './Composer.vue'
const selected=groups.find(g=>g.name===params.get('center'))
const level=ref(levels.find(l=>l===params.get('level'))??'全部难度')
const filter=ref(params.get('q')??'')
const completed=ref(params.has('pending'))
const all=ref(params.has('all'))
const query=computed(()=>{
  const q=new URLSearchParams({center:selected?.name??''})
  if(filter.value.trim())q.set('q',filter.value.trim())
  if(level.value!=='全部难度')q.set('level',level.value)
  if(completed.value)q.set('pending','1')
  if(all.value)q.set('all','1')
  return q
})
watch(query,q=>history.replaceState(null,'','?'+q))
const members=(name:string)=>drills.filter(d=>d.group===name)
const list=computed(()=>matchingDrills(query.value,passed.value))
const searched=computed(()=>filter.value.trim()||level.value!=='全部难度'||completed.value)
const starters=['标准弦序','C 与 Am 保留两指','C大调音阶','八分均分','单弦交替拨'].map(title=>byTitle.get(title)!)
const displayed=computed(()=>selected||searched.value||all.value?list.value:starters)
const checked=(name:string)=>members(name).filter(d=>passed.value.includes(d.title)).length
const last=historyRows.value.find(r=>!r.removed && !r.song && (byTitle.has(r.mode)||r.mode==='自定义训练') &&
  (!selected||selected.name===(byTitle.get(r.mode)?.group??r.mode)))
const visits=new Set(historyRows.value.map(r=>r.mode))
const classic:Record<string,string[]>={'基础训练':['空弦练习','指法示范'],'和弦训练':['和弦练习'],'技巧训练':['爬格子']}
const custom='自定义训练'
</script>
<template>
<div class="center">
  <div v-if="!selected" class="courseGrid">
    <a v-for="g in groups" :key="g.name" class="panel course" :href="groupLink(g.name)">
      <Glyph :name="g.icon"/><div><b>{{ g.name }}</b><small>{{ g.hint }}</small>
      <small class="badge">{{ g.name===custom?'编排练习 ›':'已自检 '+checked(g.name)+' / '+members(g.name).length }}</small></div>
    </a>
  </div>
  <div v-else class="tabs">
    <a href="?center">全部分类</a>
    <a v-for="g in groups" :href="groupLink(g.name)" :aria-current="selected===g?'page':undefined">{{ g.name }}</a>
  </div>
  <a v-if="last && !searched" class="continue" :href="resume(last)+'&'+query">
    <Glyph name="play"/><b>继续练习 · {{ last.title }}</b><small>第 {{ last.bar }} 小节 · {{ last.bpm }} BPM</small>
  </a>
  <template v-if="selected?.name!==custom">
    <div class="sectionHead">
      <h2>{{ selected?.name??(searched?'筛选结果':all?'全部专项':'专项推荐') }}</h2>
      <small v-if="selected">已自检 {{ checked(selected.name) }} / {{ members(selected.name).length }}</small>
      <button v-else-if="!searched" @click="all=!all">{{ all?'查看推荐':'全部 '+drills.length+' 项 ›' }}</button>
    </div>
    <div class="filters">
      <input type="search" aria-label="搜索训练" v-model="filter" :placeholder="selected?'搜索当前分类':'搜索全部专项，如跨弦、反拍、五声'">
      <select aria-label="难度" v-model="level"><option v-for="v in levels">{{ v }}</option></select>
      <label><input v-model="completed" type="checkbox">待自检</label>
    </div>
    <div v-if="searched" class="classic">
      <span role="status">找到 {{ list.length }} 项</span>
      <button @click="level='全部难度';filter='';completed=false">清除筛选</button>
    </div>
    <div v-else-if="selected && classic[selected.name]" class="classic">
      经典练习
      <a v-for="name in classic[selected.name]" :href="'?practice='+name+'&center='+selected.name">{{ name }} ›</a>
    </div>
    <div class="panel listings">
      <div v-for="d in displayed" :key="d.title" class="lesson">
        <a :href="drillLink(d,query)">
          <div>
            <b>{{ d.title }}</b><span class="difficulty">{{ d.level }}</span>
            <span v-if="passed.includes(d.title)" class="done">✓ 已自检</span>
            <span v-else-if="visits.has(d.title)" class="done">练过</span>
            <small>{{ d.goal }}</small>
            <small class="meta">{{ !selected?d.group+' · ':'' }}{{ d.bpm }} BPM · {{ d.steps.length/(d.division??1)/4 }} 小节 · 每拍 {{ d.division??1 }} 格</small>
          </div>
          <Glyph name="play"/>
        </a>
        <details>
          <summary>练法与自检</summary>
          <p>{{ d.guide }}</p>
          <p><b>自检</b>　{{ d.check }}</p>
        </details>
      </div>
      <p v-if="!displayed.length">{{ completed && !filter && level==='全部难度'?'已通过全部自检，可取消「待自检」复练。':'没有符合条件的训练，请换个关键词或清除筛选。' }}</p>
    </div>
  </template>
  <Composer v-if="selected?.name===custom||(!selected&&!searched&&!all)"/>
</div>
</template>
<style scoped>
.continue{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:18px 0;padding:14px 16px;border-radius:16px;background:var(--tint);color:var(--accent)}
.continue svg{width:17px;height:17px}
.continue small{margin:0 0 0 auto}
.continue b{font-size:14px;max-width:90%}
.classic{display:flex;gap:16px;font-size:14px;margin-bottom:16px}
.classic a{color:var(--accent)}
.course .badge,.lesson .meta{color:var(--accent);font-size:12px}
.course small{text-wrap:balance}
.tabs a {padding:10px 14px;border-radius:24px;font-size:14px}
.tabs a[aria-current],.tabs a[aria-current]:hover{background:var(--accent);color:white}
.filters,.filters label{display:flex;align-items:center;gap:10px}
.filters{margin-bottom:16px;flex-wrap:wrap;font-size:14px}
.filters input[type=search],select{flex:1;width:auto;min-width:140px;border:1px solid white;background:#ffffffac;border-radius:16px;height:42px;font:inherit;color:inherit;padding:0 12px}
.filters select{flex:0;min-width:108px}
.filters label{gap:4px;height:38px}
.listings.panel{padding-block:4px}
.lesson{padding:18px 0;position:relative}
.lesson+.lesson{border-top:1px solid var(--rule)}
.lesson a{display:flex;align-items:center;justify-content:space-between;gap:16px;border-radius:12px}
.lesson a:hover{background:transparent}
.lesson svg{color:var(--accent);flex:none;border-radius:99px;padding:12px;width:42px;height:42px;background:#fff;box-shadow:0 4px 12px #77380619}
.lesson a:hover svg{background:var(--accent);color:white}
.difficulty,.done{display:inline-block;margin-left:10px;color:var(--muted);font-size:12px}
.difficulty{background:var(--tint);padding:3px 9px;border-radius:12px;color:var(--accent)}
.done{color:#056452}
summary,button{font-size:13px;color:var(--accent);cursor:pointer}
summary{width:fit-content;padding-top:8px}
details p{margin:8px 0 0}
@media(max-width:600px){
  .tabs a{padding:9px 11px;font-size:13px}
  .filters{gap:6px}
  .filters input[type=search]{width:100%;flex-basis:100%}
  .lesson a{gap:6px}
  .lesson small{font-size:13px}
  .lesson .meta{font-size:11px}
}
</style>
