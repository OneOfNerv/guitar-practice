<script setup lang="ts">
import { computed, ref, onUnmounted } from 'vue'
import { strings, usePracticeSettings } from './preview'
import { storeToRefs } from 'pinia'
import FretHand from './FretHand.vue'
import { frequencyHz, type GuitarString } from '@guitar/core'
import HandTab from './HandTab.vue'
import { GuitarPlayer } from './acoustic'
import { centres, chords, duration, lessons, pitch, pluck, type Mode, type Stroke } from './exercise'
import { colors } from './pose'

const mode = ref<Mode>('和弦练习')
const steps = computed(() => lessons[mode.value])
const beat = ref(0)
const { mirror, labels, muted } = storeToRefs(usePracticeSettings())
const harmony = computed(() => mode.value === '和弦练习')
const current = computed(() => steps.value[beat.value]!)
const preview = ref<Stroke>()
const notes = computed(() => preview.value ? [preview.value] : current.value.strokes)
const active = computed(() => notes.value[0]!)
const midi = computed(() => pitch(active.value))
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const selectedName = computed(() => names[midi.value % 12]! + (Math.floor(midi.value / 12)-1))
const playing = ref(false)
const hand = ref<InstanceType<typeof FretHand>>()
const tab = ref<InstanceType<typeof HandTab>>()
let player: GuitarPlayer | undefined
let frame = 0
let epoch = 0
const error = ref('')


function pause() {
  epoch++
  playing.value = false
  cancelAnimationFrame(frame)
  player?.stop()
  hand.value?.settle()
  tab.value?.move(beat.value)
}

function changeMode(value: Mode) {
  pause()
  preview.value = undefined
  beat.value = 0
  mode.value = value
}

function select(index: number) {
  pause()
  preview.value = undefined
  beat.value = (index + steps.value.length) % steps.value.length
  void audition(current.value.strokes)
}

function pick(string: GuitarString) {
  if (!harmony.value) return select(steps.value.findIndex(s => s.strokes[0]!.string === string))
  pause()
  preview.value = pluck(current.value.grip,string)
  void audition([preview.value])
}

function chooseChord(index: number) {
  pause()
  preview.value = undefined
  beat.value = index * 4
  void audition(steps.value[beat.value+1]!.strokes)
}

async function audition(strokes: Stroke[]) {
  if (muted.value) return
  try {
    player ??= new GuitarPlayer()
    await player.start([{ name:'', grip:current.value.grip, strokes }],0,false)
    error.value = ''
  } catch { error.value = '试听不可用' }
}

async function toggle() {
  if (playing.value) return pause()
  preview.value = undefined
  const token = ++epoch
  try {
    player ??= new GuitarPlayer()
    const audio = player.clock
    const first = beat.value
    const score = steps.value
    const scheduled = await player.start(score,first,true,muted.value)
    if (token !== epoch || scheduled === undefined) return
    const start = scheduled
    error.value = ''
    playing.value = true
    function draw() {
      if (audio.state !== 'running') return pause()
      const elapsed = Math.max(0,audio.currentTime - start)
      const position = (first + elapsed / duration) % score.length
      const index = Math.floor(position)
      if (index !== beat.value) beat.value = index
      const remaining = (1 - position + index) * duration
      const next = score[(index+1)%score.length]!
      if (remaining < .21 && next.grip !== score[index]!.grip) {
        hand.value?.approach(next.grip,1-remaining/.21)
      }
      tab.value?.move(position)
      frame = requestAnimationFrame(draw)
    }
    draw()
  } catch {
    error.value = '无法启动音频'
    pause()
  }
}
function interrupt() { if (document.hidden) pause() }
document.addEventListener('visibilitychange', interrupt)
onUnmounted(() => {
  document.removeEventListener('visibilitychange', interrupt)
  pause()
  void player?.clock.close()
})
</script>

<template>
  <main>
    <header>
      <div class="logo">
        <svg viewBox="0 0 44 48" aria-hidden="true">
          <path fill="currentColor" d="M1 13C1 -3 43 -3 43 13Q43 29 26 45Q22 49 18 45Q1 29 1 13"/>
          <path stroke="white" stroke-width="3" stroke-linecap="round" d="M12 18v4m5-9v14m5-18v23m5-17v10m5-8v6"/>
        </svg>
      </div>
      <div class="title"><h1>{{ mode }}</h1><small>{{ error || (muted ? '静音' : '木吉他') + ' · 80 BPM' }}</small></div>
      <button class="glass play" :aria-label="playing ? '暂停示范' : '循环示范'" @click="toggle">
        <svg viewBox="0 0 24 24"><path :d="playing ? 'M6 4h4v16H6z M14 4h4v16h-4z' : 'M6 3L21 12 6 21Z'"/></svg>
      </button>
      <div class="glass modes">
        <button v-for="(_,key) in lessons" :key="key" class="mode" :aria-current="mode===key || undefined"
          @click="changeMode(key)">{{ key }}</button>
      </div>
      <output class="glass">
        <template v-if="harmony && !preview">
          <span>{{ current.name }}</span>
          <div>第 {{ Math.floor(beat/4)+1 }} 小节 · {{ beat%4+1 }} 拍<strong>{{ ['低音','下扫','拨弦','上扫'][beat%4] }}</strong></div>
        </template>
        <template v-else>
          <span>{{ selectedName }}</span>
          <div>{{ active.string }} 弦 · {{ active.fret }} 品<strong>{{ frequencyHz(midi).toFixed(2) }} Hz</strong></div>
        </template>
      </output>
      <button class="glass settings" popovertarget="options" aria-label="显示设置">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>
        </svg>
      </button>
      <aside id="options" popover class="glass">
        <label>静音<input v-model="muted" type="checkbox" @change="player?.volume(muted)"></label>
        <label>显示弦名<input v-model="labels" type="checkbox"></label>
        <label>左手镜像<input v-model="mirror" type="checkbox"></label>
      </aside>
    </header>
    <div class="stage" :class="{ demo: current.grip.length }">
      <div class="guitar" :class="{ mirror }">
        <FretHand v-if="current.grip.length" ref="hand" :grip="current.grip" :mirror="mirror" />
        <img src="./assets/acoustic.png" alt="六弦木吉他指板" draggable="false">
        <button v-for="s in strings" :key="s.id" class="string"
          :style="{ top: centres[s.id - 1]! / 724 * 100 + '%' }"
          :aria-label="s.id + ' 弦 ' + s.name" :aria-pressed="notes.some(n => n.string===s.id)"
          @click="pick(s.id)">
          <span v-if="labels">{{ s.name }}</span>
        </button>
      </div>
    </div>
    <HandTab ref="tab" :steps="steps" :beat="beat" @select="select" />
    <nav class="glass" :class="{ chords:harmony }" :aria-label="harmony ? '选择和弦' : '选择琴弦'">
      <button class="step" aria-label="上一拍" @click="select(beat - 1)">
        <svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>
      </button>
      <template v-if="harmony">
        <button v-for="(chord,i) in chords" :key="chord.name" :aria-pressed="current.name===chord.name"
          :aria-label="chord.name" @click="chooseChord(i)">
          <b>{{ chord.name }}</b>
          <svg viewBox="-4 -9 48 38" aria-hidden="true">
            <path v-for="n in 6" :key="n" :d="'M'+(n-1)*8+' 0v27'"/>
            <path v-for="n in 4" :key="n" :d="'M0 '+(n-1)*9+'h40'"/>
            <template v-for="s in strings" :key="s.id">
              <path v-if="s.id>chord.bass" :d="'M'+((6-s.id)*8-2)+' -7l4 4m-4 0l4 -4'"/>
              <circle v-else-if="!chord.grip.some(p=>p.string===s.id)" :cx="(6-s.id)*8" cy="-5" r="2"/>
            </template>
            <circle v-for="p in chord.grip" :key="p.finger" :cx="(6-p.string)*8" :cy="(p.fret-.5)*9" r="3.7" :fill="colors[p.finger-1]" stroke="white"/>
          </svg>
        </button>
      </template>
      <template v-else>
        <button v-for="s in strings" :key="s.id" :aria-label="s.id + ' 弦 ' + s.name" :aria-pressed="active.string === s.id"
          @click="pick(s.id)"><b>{{ s.name }}</b>{{ s.id }} 弦</button>
      </template>
      <button class="step" aria-label="下一拍" @click="select(beat + 1)">
        <svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </nav>
  </main>
</template>
