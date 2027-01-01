<script setup lang="ts">
import {
  PhHouse, PhGuitar, PhMusicNotes, PhUser, PhGearSix, PhToolbox, PhWaveform,
  PhGridNine, PhSlidersHorizontal, PhStairs, PhMetronome, PhHandPalm, PhPlus,
  PhPlay, PhCaretRight
} from '@phosphor-icons/vue'

const icons:Record<string,typeof PhHouse>={
  home:PhHouse, center:PhGuitar, library:PhMusicNotes, records:PhUser,
  settings:PhGearSix, tools:PhToolbox, tune:PhWaveform, strings:PhSlidersHorizontal,
  chord:PhGridNine, scale:PhStairs, metro:PhMetronome, finger:PhHandPalm,
  add:PhPlus, play:PhPlay, next:PhCaretRight, time:PhWaveform
}
defineProps<{name:string,filled?:boolean}>()
</script>
<template>
  <component :is="icons[name]" :size="24" :weight="filled||name==='play'?'fill':name==='next'?'bold':'regular'" aria-hidden="true"/>
</template>
