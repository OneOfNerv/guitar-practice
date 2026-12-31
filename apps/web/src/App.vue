<script setup lang="ts">
import { computed, ref, onUnmounted, watch } from 'vue'
import { strings, usePracticeSettings } from './preview'
import { storeToRefs } from 'pinia'
import FretHand from './FretHand.vue'
import { frequencyHz, type GuitarString } from '@guitar/core'
import HandTab from './HandTab.vue'
import { GuitarPlayer } from './acoustic'
import { centres, chords, lessons, pitch, pluck, type Mode, type Stroke } from './exercise'
import { colors, transitionSeconds } from './pose'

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
const bpm = ref(80)
const leadIn = ref(false)
const metronome = ref(false)
const clickVolume = ref(65)
const level = computed(() => metronome.value ? clickVolume.value/100 : 0)
watch(level, value => player?.metronome(value))
const countdown = ref(0)
const from = ref(1)
const to = ref(4)
const bars = computed(() => steps.value.length / 4)
const offset = computed(() => (from.value - 1) * 4)
const loop = computed(() => steps.value.slice(offset.value, to.value * 4))
const partial = computed(() => from.value !== 1 || to.value !== bars.value)
function setLoop(a: number, b: number) {
  pause()
  from.value = a
  to.value = b
  beat.value = offset.value
  preview.value = undefined
}
function setTempo(value: number) {
  if (value === bpm.value) return
  pause()
  bpm.value = value
}
const hand = ref<InstanceType<typeof FretHand>>()
const tab = ref<InstanceType<typeof HandTab>>()
let player: GuitarPlayer | undefined
let frame = 0
let epoch = 0
const error = ref('')


function pause(nextGrip = current.value.grip) {
  epoch++
  playing.value = false
  countdown.value = 0
  cancelAnimationFrame(frame)
  player?.stop()
  if (nextGrip === current.value.grip) hand.value?.settle()
  else hand.value?.redirect()
  tab.value?.move(beat.value)
}

function changeMode(value: Mode) {
  pause()
  preview.value = undefined
  beat.value = 0
  mode.value = value
  from.value = 1
  to.value = bars.value
}

function select(index: number) {
  const target = (index + steps.value.length) % steps.value.length
  pause(steps.value[target]!.grip)
  preview.value = undefined
  beat.value = target
  void audition(current.value.strokes)
}

function pick(string: GuitarString) {
  if (!harmony.value) return select(steps.value.findIndex(s => s.strokes[0]!.string === string))
  pause()
  preview.value = pluck(current.value.grip,string)
  void audition([preview.value])
}

function chooseChord(index: number) {
  pause(steps.value[index*4]!.grip)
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
    const score = loop.value
    const base = offset.value
    if (beat.value < base || beat.value >= to.value * 4) beat.value = base
    const first = beat.value - base
    const count = leadIn.value ? 4 : 0
    const scheduled = await player.start(score,first,true,muted.value,60/bpm.value,count,level.value)
    if (token !== epoch || scheduled === undefined) return
    const { start, period: duration } = scheduled
    const transitions = score.map((step,i) => {
      const next = score[(i+1)%score.length]!
      return next.grip === step.grip ? 0 : transitionSeconds(step.grip,next.grip,duration)
    })
    player.metronome(level.value)
    error.value = ''
    playing.value = true
    function draw() {
      if (audio.state !== 'running') return pause()
      countdown.value = Math.min(count, Math.max(0, Math.ceil((start-audio.currentTime)/duration)))
      const elapsed = Math.max(0,audio.currentTime - start)
      const position = (first + elapsed / duration) % score.length
      const index = Math.floor(position)
      beat.value = base + index
      const remaining = (1 - position + index) * duration
      const next = score[(index+1)%score.length]!
      const approach = transitions[index]!
      if (remaining < approach) {
        hand.value?.approach(next.grip,1-remaining/approach)
      }
      tab.value?.move(base + position)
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
      <div class="title">
        <h1>{{ mode }}</h1>
        <button class="tempo" popovertarget="practice" aria-label="速度与循环">
          {{ error || (countdown ? '预备 ' + countdown : (muted ? '静音' : partial ? '↻ ' + from + '–' + to : '木吉他') + ' · ' + bpm + ' BPM') }}
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
        </button>
      </div>
      <aside id="practice" popover class="glass">
        <div class="row"><b>练习速度</b><b>{{ bpm }} BPM</b></div>
        <div class="row">
          <button aria-label="减速" :disabled="bpm<=40" @click="setTempo(bpm-5)">−</button>
          <input type="range" aria-label="练习速度" min="40" max="160" step="5" :value="bpm"
            @input="setTempo(($event.target as HTMLInputElement).valueAsNumber)">
          <button aria-label="加速" :disabled="bpm>=160" @click="setTempo(bpm+5)">+</button>
        </div>
        <label>节拍器<span class="meter-note">每小节首拍加重</span><input v-model="metronome" aria-label="节拍器" type="checkbox"></label>
        <div v-if="metronome" class="row click-volume">
          <span>音量</span>
          <input v-model.number="clickVolume" type="range" aria-label="节拍器音量" min="0" max="100" step="5">
          <span>{{ clickVolume }}%</span>
        </div>
        <label>播放前预备 4 拍<input v-model="leadIn" type="checkbox"></label>
        <div class="row"><b>A/B 循环</b>
          <button class="reset" @click="setLoop(1,bars)">全曲</button>
        </div>
        <div class="row">
          <label>A<select :value="from" aria-label="起始小节" @change="setLoop(Number(($event.target as HTMLSelectElement).value),to)">
            <option v-for="i in to" :key="i" :value="i">第 {{ i }} 小节</option>
          </select></label>
          <label>B<select :value="to" aria-label="结束小节" @change="setLoop(from,Number(($event.target as HTMLSelectElement).value))">
            <option v-for="i in bars" :key="i" :value="i" :disabled="i<from">第 {{ i }} 小节</option>
          </select></label>
        </div>
        <div class="row"><button class="reset" @click="setTempo(80); leadIn=false; metronome=false; clickVolume=65; setLoop(1,bars)">恢复默认</button>
          <button class="done" popovertarget="practice" popovertargetaction="hide">完成</button>
        </div>
      </aside>
      <button class="glass play" :aria-label="playing ? '暂停示范' : '循环示范'" @click="toggle">
        <svg viewBox="0 0 24 24"><path :d="playing ? 'M6 4h4v16H6z M14 4h4v16h-4z' : 'M6 3L21 12 6 21Z'"/></svg>
        <span v-if="metronome" class="pulses" aria-hidden="true">
          <i v-for="n in 4" :key="n" :class="{ lit: playing && n === (countdown ? 5-countdown : beat%4+1) }"/>
        </span>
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
    <HandTab ref="tab" :begin="playing ? offset : 0" :end="playing ? to*4 : steps.length" :steps="steps" :beat="beat" @select="select" />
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
