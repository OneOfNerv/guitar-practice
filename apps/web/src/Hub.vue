<script setup lang="ts">
import {defineAsyncComponent,ref,computed} from 'vue'
import {params,prefs,historyRows,resume,stamp,warning} from './journal'
import Glyph from './Glyph.vue'
import pick from './assets/pick.webp'
import metronome from './assets/metronome.webp'
import fretboard from './assets/fretboard.webp'
import './hub.css'

const Center=defineAsyncComponent(()=>import('./drills/Center.vue'))
const SongCourses=defineAsyncComponent(()=>import('./library/SongCourses.vue'))
const Library=defineAsyncComponent(()=>import('./library/Library.vue'))
const Tools=defineAsyncComponent(()=>import('./Tools.vue'))
const Records=defineAsyncComponent(()=>import('./Records.vue'))
const pages={
  home:'今天', center:'练习中心', library:'我的曲库',
  records:'练习记录', tools:'工具箱', settings:'设置'
}
const page=(Object.keys(pages) as (keyof typeof pages)[]).find(key=>params.has(key))??'home'
const tabs=[['home','今天'],['center','练习'],['library','曲库'],['records','我的']] as const
const current=page==='settings'?'records':page==='tools'?'center':page
const active=ref(false)
const basics=[
  {title:'空弦练习',href:'?practice=空弦练习',image:pick},
  {title:'节奏练习',href:'?center=节奏训练',image:metronome},
  {title:'音阶练习',href:'?practice=C大调音阶',image:fretboard}
]
const tools=['调音器','节拍器','和弦字典','音阶查询','指板音名']
const icons=['tune','metro','chord','scale','strings']
const recent=historyRows.value.filter(r=>!r.removed).slice(0,3)
const last=recent[0]
const today=computed(()=>{
  const date=new Date().toDateString()
  const seconds=historyRows.value.reduce((sum,r)=>new Date(r.at).toDateString()===date?sum+r.seconds:sum,0)
  return seconds>0 && seconds<60 ? seconds+' 秒' : Math.floor(seconds/60)+' 分钟'
})
const intro=!last || (!last.song && last.mode==='和弦练习')
  ? 'C · Am · Fmaj7 · G6　/　'+(last?.bpm??80)+' BPM'
  : '第 '+last.bar+' 小节 · '+(last.song?last.bpm/80+'×':last.bpm+' BPM')
</script>

<template>
<div :class="{dashboard:!active}">
  <div v-if="!active" class="rail" role="navigation" aria-label="主导航">
    <a v-for="[key,label] in tabs" :key="key" :href="key==='home'?'./':'?'+key"
       :aria-label="key==='records'?'我的练习记录':pages[key]" :aria-current="current===key?'page':undefined">
      <Glyph :name="key" :filled="current===key"/>{{ label }}
    </a>
  </div>
  <div :class="{content:!active}">
    <div v-if="!active" class="pageHead">
      <h1>{{ pages[page] }}</h1>
      <a v-if="page==='records'" href="?settings"><Glyph name="settings"/>设置</a>
      <a v-else-if="page==='settings'" href="?records"><Glyph name="records"/>练习记录</a>
      <a v-else-if="page==='center'" href="?tools"><Glyph name="tools"/>工具箱</a>
      <a v-else-if="page==='tools'" href="?center"><Glyph name="center"/>练习中心</a>
      <a v-else class="time" href="?records"><Glyph name="time"/>已练 {{ today }}</a>
    </div>
    <p role="alert" v-if="warning && !active">{{ warning }}</p>
    <Library v-if="page==='library'" @active="active=$event"/>
    <template v-else-if="page==='center'">
      <SongCourses v-if="!params.get('center')"/>
      <div class="sectionHead"><h2>基础技巧练习</h2><a v-if="params.get('center')" href="?center">曲目练习 <Glyph name="next"/></a></div>
      <Center/>
    </template>
    <Records v-else-if="page==='records'"/>
    <Tools v-else-if="page==='tools'"/>
    <div v-else-if="page==='settings'" class="panel preferences">
      <h2>练习偏好</h2>
      <label>显示弦名<input v-model="prefs.labels" type="checkbox"></label>
      <label>左手镜像<input v-model="prefs.mirror" type="checkbox"></label>
      <label>示范静音<input v-model="prefs.muted" type="checkbox"></label>
      <a class="rowLink" href="?audio">音频诊断与校准 <Glyph name="next"/></a>
      <p>曲谱、录音和练习记录保存在当前浏览器中。清除网站数据会移除这些内容。</p>
    </div>
    <div v-else class="today">
      <div class="feature">
        <section class="hero">
          <h2 :title="last?.title">{{ last?.title??'和弦练习' }}</h2>
          <p>{{ intro }}</p>
          <a :href="last?resume(last):'?practice=和弦练习'"><Glyph name="play"/>{{ last?'继续练习':'开始练习' }}</a>
        </section>
        <section class="basics">
          <h2><a href="?center">基础训练<Glyph name="next"/></a></h2>
          <div class="portraits">
            <a v-for="c in basics" :key="c.title" :href="c.href"><img :src="c.image" alt="">{{ c.title }}</a>
          </div>
        </section>
      </div>
      <div class="more">
        <SongCourses/>
        <div class="sectionHead"><h2>快捷工具</h2><a href="?tools">工具箱 <Glyph name="next"/></a></div>
        <div class="panel quick"><a v-for="(t,i) in tools" :key="t" :href="'?tools='+i"><Glyph :name="icons[i]!"/>{{ t }}</a></div>
        <template v-if="recent.length">
          <div class="sectionHead"><h2>最近练习</h2><a href="?records">练习记录 <Glyph name="next"/></a></div>
          <div class="panel recent">
            <a v-for="r in recent" :key="r.id" :href="resume(r)" class="rowLink"><div>{{ r.title }}<small>{{ stamp(r.at) }} · 第 {{ r.bar }} 小节</small></div><Glyph name="next"/></a>
          </div>
        </template>
      </div>
    </div>
  </div>
</div>
</template>
