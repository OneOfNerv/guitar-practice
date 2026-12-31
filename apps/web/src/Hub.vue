<script setup lang="ts">
import {defineAsyncComponent,ref,computed} from 'vue'
import {params,prefs,historyRows,resume,stamp,clock,warning} from './journal'

import Glyph from './Glyph.vue'
import './hub.css'
const Center=defineAsyncComponent(()=>import('./drills/Center.vue'))
const SongCourses=defineAsyncComponent(()=>import('./library/SongCourses.vue'))
const Library=defineAsyncComponent(()=>import('./library/Library.vue'))
const Tools=defineAsyncComponent(()=>import('./Tools.vue'))
const Records=defineAsyncComponent(()=>import('./Records.vue'))
const pages=[
  ['home','首页'],['center','练习中心'],['library','我的曲库'],
  ['records','练习记录'],['tools','工具箱'],['settings','设置']
] as const
const page=pages.find(([key])=>params.has(key))??pages[0]
const active=ref(false)
const courses:{category:string,mode:string,hint:string,icon:string}[]=[
  {category:'基础训练',mode:'空弦练习',hint:'认识六根琴弦',icon:'strings'},
  {category:'和弦训练',mode:'和弦练习',hint:'四和弦转换',icon:'chord'},
  {category:'音阶训练',mode:'C大调音阶',hint:'C 大调上行',icon:'scale'},
]
const tools=['调音器','节拍器','和弦字典','音阶查询','指板音名']
const icons=['tune','metro','chord','scale','strings']
const recent=historyRows.value.filter(r=>!r.removed).slice(0,3)
const last=recent[0]
const home=page[0]==='home'
const today=computed(()=>historyRows.value.filter(r=>new Date(r.at).toDateString()===new Date().toDateString()).reduce((sum,r)=>sum+r.seconds,0))
const practice=(mode:string)=>'?practice='+encodeURIComponent(mode)
</script>

<template>
<div :class="{dashboard:!active}">
  <div v-if="!active" class="rail">
    <a class="brand" href="./">
      <svg viewBox="0 0 44 48" width="38" aria-hidden="true">
        <path fill="#0879f6" d="M1 13C1 -3 43 -3 43 13Q43 29 26 45Q22 49 18 45Q1 29 1 13"/>
        <path stroke="white" stroke-width="3" stroke-linecap="round" d="M12 18v4m5-9v14m5-18v23m5-17v10m5-8v6"/>
      </svg>吉他练习
    </a>
    <div role="navigation" aria-label="主导航">
      <a v-for="[key,label] in pages" :href="key==='home'?'./':'?'+key" :aria-current="page[0]===key?'page':undefined"><Glyph :name="key"/>{{ label }}</a>
    </div>
  </div>
  <div :class="{content:!active}">
    <div v-if="!active" class="sectionHead"><h1>{{ page[1] }}</h1><a href="?records"><Glyph name="time"/>今日已练 {{ clock(today) }}</a></div>
    <p role="alert" v-if="warning && !active">{{ warning }}</p>
    <Library v-if="page[0]==='library'" @active="active=$event"/>
    <template v-else-if="page[0]==='center'">
      <SongCourses v-if="!params.get('center')"/>
      <div class="sectionHead"><h2>基础技巧练习</h2><a v-if="params.get('center')" href="?center">曲目练习 ›</a></div>
      <Center/>
    </template>
    <Records v-else-if="page[0]==='records'"/>
    <Tools v-else-if="page[0]==='tools'"/>
    <div v-else-if="page[0]==='settings'" class="panel">
      <h2>练习偏好</h2>
      <label>显示弦名<input v-model="prefs.labels" type="checkbox"></label>
      <label>左手镜像<input v-model="prefs.mirror" type="checkbox"></label>
      <label>示范静音<input v-model="prefs.muted" type="checkbox"></label>
      <a class="rowLink" href="?audio">音频诊断与校准 <span>›</span></a>
      <p>曲谱、录音和练习记录保存在当前浏览器中。清除网站数据会移除这些内容。</p>
    </div>
    <template v-else>
      <div v-if="home" class="hero panel">
        <img src="./assets/acoustic.png" alt="">
        <div>
          <b>{{ last?'上次练习':'今日练习' }}</b>
          <h2>{{ last?.title??'和弦练习' }}</h2>
          <p>{{ last?'第 '+last.bar+' 小节 · '+(last.song?last.bpm/80+'×':last.bpm+' BPM'):'C · Am · Fmaj7 · G6　/　80 BPM' }}</p>
          <a class="primary" :href="last?resume(last):practice('和弦练习')"><Glyph name="play"/>{{ last?'继续练习':'开始练习' }}</a>
        </div>
      </div>
      <SongCourses/>
      <div v-if="home" class="sectionHead"><h2>基础技巧练习</h2><a href="?center">全部训练 ›</a></div>
      <div class="courseGrid">
        <a v-for="c in courses" class="panel course" :href="practice(c.mode)">
          <Glyph :name="c.icon"/><div><b>{{ c.category }}</b><small>{{ c.hint }}</small></div><span>›</span>
        </a>
      </div>
      <template v-if="home">
        <div class="sectionHead"><h2>快捷工具</h2><a href="?tools">工具箱 ›</a></div>
        <div class="panel quick"><a v-for="(t,i) in tools" :href="'?tools='+i"><Glyph :name="icons[i]!"/>{{ t }}</a></div>
        <div class="sectionHead"><h2>最近练习</h2><a href="?records">练习记录 ›</a></div>
        <div class="panel recent">
          <p v-if="!recent.length">还没有练习记录。开始练习后，这里会保留最近的进度。</p>
          <a v-for="r in recent" :href="resume(r)" class="rowLink"><div>{{ r.title }}<small>{{ stamp(r.at) }} · 第 {{ r.bar }} 小节</small></div>继续 ›</a>
        </div>
      </template>
    </template>
  </div>
</div>
</template>
