<script setup lang="ts">
import {shallowRef} from 'vue'
import {historyRows,params} from '../journal'
import Glyph from '../Glyph.vue'
import {list,selectedSong,type Entry} from './store'
import type {SongMode} from './songPractice'

const entry=shallowRef<Entry>()
const courses=[
  {mode:'曲谱',title:'原谱跟练',icon:'library',hint:'单音识别与跟拍'},
  {mode:'节奏练习',title:'节奏练习',icon:'metro',hint:'跟着原曲打节奏'},
  {mode:'和弦练习',title:'和弦练习',icon:'chord',hint:'按谱切换手型'}
] as const
list().then(rows=>entry.value=selectedSong(rows)).catch(()=>{})
function launch(song:Entry,focus:SongMode){
  const q=new URLSearchParams({library:'',song:song.id,focus,origin:params.has('center')?'center':'home'})
  const last=historyRows.value.find(r=>r.song===song.id && !r.removed)
  if(last)q.set('resume',last.id)
  return '?'+q
}
</script>
<template>
  <section aria-label="曲目练习">
    <div class="sectionHead">
      <h2>曲目练习</h2>
      <a href="?library">{{ entry?'切换曲目':'选曲或导入 GP5' }} <Glyph name="next"/></a>
    </div>
    <template v-if="entry">
      <div class="track"><b>{{ entry.title }}</b><small>{{ entry.track }} · {{ entry.bars }} 小节</small></div>
      <div class="courseGrid">
        <a v-for="c in courses" :key="c.mode" class="panel course" :href="launch(entry,c.mode)">
          <Glyph :name="c.icon"/><div><b>{{ c.title }}</b><small>{{ c.hint }}</small></div><span>›</span>
        </a>
      </div>
    </template>
    <p v-else>从曲库选一条轨道，练习节奏、和弦和单音。</p>
  </section>
</template>
<style scoped>
.track{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px;margin-bottom:12px}
.track small{margin:0}
section p{margin:0}
</style>
