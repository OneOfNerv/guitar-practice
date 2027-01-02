<script setup lang="ts">
import { computed, ref, onUnmounted, watch, reactive, nextTick } from 'vue'
import { strings as standard, usePracticeSettings } from './preview'
import { storeToRefs } from 'pinia'
import FretHand from './FretHand.vue'
import CapoNeck from './CapoNeck.vue'
import PickingHand from './PickingHand.vue'
import {picking} from './picking'
import { lessonScore } from './lesson'
import { PPQ, SimulatedInput, frequencyHz, techniqueNames, type GuitarString, type PracticeScore, type Attempt, type Verdict } from '@guitar/core'
import FollowPanel from './library/FollowPanel.vue'
import {chordPractice,songMode,songModes,type SongMode} from './library/songPractice'
import {connectedHand,fingering,type Fingering} from './library/fingering'
import ChordCoach from './library/ChordCoach.vue'
import HandTab from './HandTab.vue'
import { PracticeSession } from './session'
import { centres, lessons, pitch, pluck, type Mode, type Stroke, type Step } from './exercise'
import { colors, transitionSeconds, contactX, neckView } from './pose'

import {defaultPattern} from './exercise'
import {byTitle,centerQuery,drillLink,matchingDrills,beatCount} from './drills/catalog'
import {asDrill,type Recipe} from './drills/custom'
import {passed,togglePassed} from './drills/progress'
import {dictionary} from './drills/dictionary'
import {params,read,remember,historyRows,clock,warning} from './journal'
import {useRecorder} from './recordings'

const props=defineProps<{song?:{score:PracticeScore,entry:{id:string,title:string,track:string},linked:boolean},storage?:string}>()
const emit=defineEmits<{library:[]}>()
const requested=params.get('practice')??''
const restored=historyRows.value.find(r=>r.id===params.get('resume') && r.song===props.song?.entry.id && (props.song?props.song.linked:r.mode===requested))
const focus=ref(songMode(props.song?.linked?params.get('focus')??restored?.mode:null))
const origin=props.song?.linked?params.get('origin'):null
const rhythmView=computed(()=>focus.value==='节奏练习')
const chordView=computed(()=>focus.value==='和弦练习')
const arrangement=computed(()=>chordPractice(props.song!.score))
// Only count annotations on the selected source track, before chord grouping.
const writtenChords=computed(()=>{
  const labels=props.song!.score.targets.flatMap(t=>t.chordLabel?[t.chordLabel]:[])
  return {count:labels.length,names:[...new Set(labels)]}
})
const connections=computed(()=>{
  const counts={slide:0,hammer:0,pull:0,inferred:0}
  for(const t of props.song!.score.targets)for(const {incoming:c} of t.notes)if(c){
    counts[c.kind==='shift'?'slide':c.kind]++
    if(c.inferred)counts.inferred++
  }
  return counts.slide+counts.hammer+counts.pull?counts:undefined
})
const mode=ref(props.song?'曲谱':byTitle.has(requested)||Object.hasOwn(lessons,requested)?requested:'空弦练习')
const fallback:Recipe={name:'',pattern:restored?.pattern??read('pattern',defaultPattern),division:1,bpm:80}
const recipe=restored?.recipe??(restored?.pattern?fallback:read('currentRecipe',fallback))
const custom=asDrill(recipe)
const drill=computed(()=>mode.value==='自定义训练' && custom.steps.length?custom:byTitle.get(mode.value))
const division=computed(()=>drill.value?.division??1)
const perBar=computed(()=>division.value*4)
const nextDrill=computed(()=>{
  const current=byTitle.get(mode.value)
  if(!current)return
  const query=centerQuery(params,current.group)
  if(!query.get('center') && query.size===1)query.set('center',current.group)
  // Keep the current item as an anchor when it has just passed self-check.
  const list=matchingDrills(query,passed.value.filter(t=>t!==current.title))
  const index=list.indexOf(current)
  return index<0?undefined:list[index+1]
})
const shortcuts:Mode[]=['和弦练习','指法示范','空弦练习']
if(mode.value==='爬格子') shortcuts[1]='爬格子'
const imported=!!props.song
const songScore=computed(()=>chordView.value?arrangement.value.playback:props.song!.score)
const fingerings=computed(()=>{
  const hands:Fingering[]=[]
  if(imported){
    const {shapes}=arrangement.value
    shapes.forEach((shape,i)=>hands.push(shape===shapes[i-1]?hands[i-1]!:fingering(shape.notes,hands.at(-1)?.grip)))
  }
  return hands
})
const steps = computed<Step[]>(() => imported
  ? songScore.value.targets.map((t,i)=>({name:'',grip:chordView.value?fingerings.value[i]!.display:[],strokes:t.notes}))
  : drill.value?.steps??lessons[mode.value as Mode])
const score=computed(()=>imported?songScore.value:lessonScore(mode.value,steps.value,undefined,division.value))
const following=ref(false)
const follow=ref<InstanceType<typeof FollowPanel>>()
const marks=reactive(new Map<string,Verdict>())
let round=0
const tick=ref(0), barIndex=ref(0)
function followPosition(at:number,iteration:number){
  cycle.value=iteration
  if(round!==iteration) marks.clear()
  round=iteration
  show(at)
}
function mark(row:Attempt){
  if(!['skipped','uncertain'].includes(row.verdict)){
    judged.value++
    if(row.verdict==='hit')hits.value++
  }
  if(row.iteration===round) marks.set(row.targetId,row.verdict)
}
function setFollowing(value:boolean){
  if(value){
    pause()
    preview.value=undefined
    marks.clear()
  } else if(following.value && tick.value<score.value.bars.at(-1)!.end){
    session.transport.seek(tick.value)
    hand.value?.settle()
  }
  following.value=value
}
function openFollow(){
  if(harmony.value || locked.value)return
  document.getElementById('options')?.hidePopover()
  pause()
  follow.value?.open()
}

const beat = ref(0)
const { mirror, labels, muted, xTab, rightHand } = storeToRefs(usePracticeSettings())
const harmony = computed(() => !!steps.value[0]?.name)
const chords=computed(()=>[...new Set(steps.value.map(step=>step.name))].map(name=>dictionary.find(c=>c.name===name)!))
const chordBar=ref<HTMLElement>()
watch(()=>steps.value[beat.value]?.name,name=>{
  if(name && chordBar.value){
    const el=chordBar.value.querySelector<HTMLElement>('[aria-pressed=true]')
    if(el && chordBar.value.scrollWidth>chordBar.value.clientWidth)
      chordBar.value.scrollLeft=el.offsetLeft-chordBar.value.clientWidth/2+el.clientWidth/2
  }
},{flush:'post'})
const count=computed(()=>beatCount(beat.value,division.value))
const originalFollow=computed(()=>imported && following.value && focus.value==='曲谱')
// Original targets and grouped attacks have different indices. Align by score time.
const coachIndex=computed(()=>chordView.value?beat.value:
  imported?indexAt(arrangement.value.playback.targets,tick.value):-1)
const shapeNow=computed(()=>{
  if(coachIndex.value<0)return
  const shape=arrangement.value.shapes[coachIndex.value]
  if(!chordView.value && (!shape?.chordLabel || tick.value<shape.start || tick.value>=shape.end))return
  return shape
})
const connectedHands=computed(()=>score.value.targets.map(t=>{
  const n=t.notes[0]
  const link=n?.incoming??n?.outgoing
  if(n && link && t.notes.length===1)return connectedHand(n,link)
}))
const singleHand=computed(()=>connectedHands.value[beat.value]??fingering(score.value.targets[beat.value]!.notes.filter(n=>n.technique!=='dead')))
const connection=computed(()=>{
  if(!imported || preview.value)return
  const n=score.value.targets[beat.value]!.notes.find(n=>n.incoming || n.outgoing)
  return n?.incoming??n?.outgoing
})
const fingeringNow=computed(()=>{
  if(connection.value)return singleHand.value
  if(shapeNow.value)return fingerings.value[coachIndex.value]
  if(imported && notes.value.length && !preview.value)return singleHand.value
})
const showHand = computed(()=>imported?!!fingeringNow.value && !noChords.value && fingeringNow.value.source!=='仅示弦品':steps.value.some(s=>s.grip.length))
const pagedTab = computed(()=>imported || !!drill.value || (!harmony.value && steps.value.length!==8))
const current = computed(() => steps.value[beat.value]!)
const preview = ref<Stroke>()
const strumPreview=ref<Stroke[]>()
const pickingHand=ref<InstanceType<typeof PickingHand>>()
const cycle=ref(0)
const pickAction=computed(()=>{
  const t=score.value.targets[beat.value]!
  if(strumPreview.value)return picking({...t,direction:'down',notes:strumPreview.value.map(n=>({...n,midi:pitch(n),tieIn:false}))},true)
  if(!preview.value)return picking(t,!imported)
  return picking({...t,notes:[{string:preview.value.string,fret:preview.value.fret,midi:pitch(preview.value),tieIn:false}]},false,true)
})
const notes = computed(() => {
  if(preview.value) return [preview.value]
  if(!imported) return current.value.strokes
  const target=score.value.targets[beat.value]!
  return target.notes.filter(n=>n.technique!=='dead' && tick.value>=target.start && tick.value<(n.end??target.end))
})
const active = computed(() => notes.value[0])
const midi = computed(() => active.value?pitch(active.value):0)
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const strings=computed(()=>standard.map(s=>{
  const n=score.value.tuning[s.id-1]!
  return {id:s.id,name:names[n%12]!+(Math.floor(n/12)-1)}
}))
const fretBase=computed(()=>fingeringNow.value?.base??Math.max(4,...notes.value.map(n=>n.fret))-4)
const dynamicNeck=computed(()=>imported && !!(score.value.capo || fretBase.value))
const neck=computed(()=>neckView(score.value.capo,dynamicNeck.value?fretBase.value:0))
const pct=(x:number)=>x/2172*100+'%'
const stringStart=computed(()=>pct(Math.max(0,neck.value.wire(score.value.capo))))
function marker(fret:number){
  const relative=fret-fretBase.value
  if(!fret)return stringStart.value
  if(dynamicNeck.value)return pct(neck.value.offset+neck.value.scale*contactX(relative))
  return relative>0?pct(contactX(relative)):'38.2%'
}
const selectedName = computed(() => names[midi.value % 12]! + (Math.floor(midi.value / 12)-1))
const playing = ref(false)
// Saved sessions use the same slider for lessons and imported scores.
// For imports 80 means 1×. The transport reads BPM from the GP5 tempo map.
const bpm = ref(drill.value?.bpm??80)
const rate=computed(()=>bpm.value/80)
const leadIn = ref(true)
const metronome = ref(drill.value?.group==='节奏训练' || division.value>1)
const clickVolume = ref(65)
const level = computed(() => metronome.value ? clickVolume.value/100 : 0)
watch(level, value => player.metronome(value))
const countdown = ref(0)
const from = ref(1)
const bars = computed(() => score.value.bars.length)
const to = ref(bars.value)
const chordIndices=computed(()=>{
  if(!chordView.value && !originalFollow.value)return []
  const start=score.value.bars[from.value-1]!.start,end=score.value.bars[to.value-1]!.end
  return arrangement.value.playback.targets.flatMap((t,i)=>t.chordLabel && t.start>=start && t.start<end?[i]:[])
})
const noChords=computed(()=>chordView.value && !chordIndices.value.length)
const nextChord=computed(()=>chordIndices.value.find(i=>i>coachIndex.value)??chordIndices.value[0])
const shapeIndex=computed(()=>shapeNow.value?indexAt(score.value.targets,shapeNow.value.start):beat.value)
function jumpChord(direction:number){
  const indices=chordIndices.value
  const pos=indices.findIndex(i=>i>=shapeIndex.value)
  const next=direction>0?nextChord.value:indices.at(pos<0?-1:pos-1)
  if(next!==undefined)select(next)
}
const slow=ref(false)
function slowChange(){
  const next=nextChord.value
  if(slow.value)return pause()
  if(next===undefined || next===shapeIndex.value || !hand.value)return
  pause()
  preview.value=undefined
  slow.value=true
  const start=performance.now()
  const move=(now:number)=>{
    const progress=(now-start)/1600
    if(progress>=1){
      slow.value=false
      select(next)
      return
    }
    hand.value?.approach(steps.value[next]!.grip,Math.max(0,progress))
    frame=requestAnimationFrame(move)
  }
  frame=requestAnimationFrame(move)
}
const offset = computed(() => (from.value - 1) * perBar.value)
const partial = computed(() => from.value !== 1 || to.value !== bars.value)
const hand = ref<InstanceType<typeof FretHand>>()
const tab = ref<InstanceType<typeof HandTab>>()
const error = ref('')
const session = new PracticeSession(score.value)
session.transport.setRate(rate.value)
const sourceBpm=computed(()=>session.transport.map.bpmAt(tick.value))
const practiceBpm=computed(()=>Number((sourceBpm.value*rate.value).toFixed(2)))
const meter=computed(()=>{
  const bar=score.value.bars[barIndex.value]!
  return bar.num+'/'+bar.den
})
const duration=computed(()=>{
  const map=session.transport.map
  return ((map.seconds(score.value.bars[to.value-1]!.end)-map.seconds(score.value.bars[from.value-1]!.start))/rate.value).toFixed(2)
})
const speed=computed(()=>imported?rate.value+'× · '+practiceBpm.value+' BPM':bpm.value+' BPM')
const player = session.player
player.tapOnsets=rhythmView.value
const interrupted = ref(false)
const rhythmOnly = ref(false)
watch([rhythmOnly,metronome],()=>{ player.rhythmOnly = rhythmOnly.value && metronome.value })
const dev = import.meta.env.DEV
const diagnostics = ref('')
let lastFrame = 0
let reportAt = 0
const simulated = ref('')
const input = dev ? new SimulatedInput(e=>{
  simulated.value = '模拟输入 · '+e.hz?.toFixed(2)+' Hz'
}) : undefined
function inject() {
  input?.inject({epoch:session.transport.snapshot().epoch,onsetFrame:0,emittedFrame:0,hz:frequencyHz(midi.value),
    rmsDbfs:-22,confidence:1,gap:false})
}

let frame = 0
let generation = 0

const transitions = computed(()=>steps.value.map((step,i)=>{
  const next = steps.value[i+1===to.value*perBar.value ? offset.value : (i+1)%steps.value.length]!
  return step.grip === next.grip ? 0 : transitionSeconds(step.grip,next.grip,60/bpm.value/division.value)
}))

function indexAt(items:{start:number}[],at:number){
  let lo=0,hi=items.length
  while(lo+1<hi){
    const mid=(lo+hi)>>>1
    if(items[mid]!.start<=at) lo=mid
    else hi=mid
  }
  return lo
}
function show(at: number) {
  tick.value=at
  if(imported){
    barIndex.value=indexAt(score.value.bars,at)
    const previous=beat.value
    beat.value=indexAt(score.value.targets,at)
    if(previous===beat.value && (playing.value || following.value) && connection.value)approachConnection(at)
    if(chordView.value && previous===beat.value && (playing.value || following.value))approachChord(at)
    return beat.value
  }
  const position = at/PPQ*division.value
  barIndex.value=Math.floor(position/perBar.value)
  beat.value = Math.floor(position)
  tab.value?.move(position)
  return position
}
function approachConnection(at:number){
  const link=score.value.targets[beat.value]!.notes[0]?.outgoing
  const next=connectedHands.value[beat.value+1]
  if(!link || !next || link.end>=score.value.bars[to.value-1]!.end ||
    score.value.targets[beat.value+1]?.start!==link.end || !hand.value)return
  const map=session.transport.map
  const seconds=(tick:number)=>(map.seconds(link.end)-map.seconds(tick))/rate.value
  const duration=Math.min(.22,seconds(link.start)*.68)
  if(seconds(at)<duration)hand.value.approach(next.display,1-seconds(at)/duration,link)
}
function approachChord(at:number){
  const target=score.value.targets[beat.value]!
  const end=score.value.bars[to.value-1]!.end
  const next=target.end>=end?indexAt(score.value.targets,score.value.bars[from.value-1]!.start):beat.value+1
  if(!steps.value[next] || steps.value[next]!.grip===current.value.grip || !hand.value)return
  const map=session.transport.map
  const seconds=(tick:number)=>(map.seconds(target.end)-map.seconds(tick))/rate.value
  const remaining=seconds(at)
  if(remaining>.34)return
  const dest=steps.value[next]!.grip
  const duration=transitionSeconds(current.value.grip,dest,seconds(target.start))
  if(remaining<duration)hand.value.approach(dest,1-remaining/duration)
}
function pause(nextGrip = current.value.grip) {
  strumPreview.value=undefined
  pickingHand.value?.stop()
  generation++
  slow.value=false
  cancelAnimationFrame(frame)
  session.pause()
  playing.value = false
  countdown.value = 0
  if (nextGrip === current.value.grip) hand.value?.settle()
  else hand.value?.redirect()
  show(session.transport.snapshot().tick)
}
function setLoop(a: number, b: number) {
  pause()
  from.value = a
  to.value = b
  const start=score.value.bars[a-1]!.start
  session.transport.setLoop({start,end:score.value.bars[b-1]!.end})
  show(start)
  preview.value = undefined
  interrupted.value = false
}
function home() { setLoop(from.value,to.value) }
function setTempo(value: number) {
  if (value === bpm.value) return
  session.transport.setRate(value/80)
  bpm.value = value
}
function changeFocus(value:SongMode){
  if(!imported || value===focus.value || locked.value)return
  pause()
  const at=tick.value
  saveVisit()
  resetVisit()
  focus.value=value
  player.tapOnsets=rhythmView.value
  session.load(score.value,rate.value)
  setLoop(from.value,to.value)
  session.transport.seek(at)
  show(at)
}
function changeMode(value: Mode) {
  if(imported || value===mode.value || locked.value)return
  const a = from.value, b = to.value, all = !partial.value
  pause()
  saveVisit()
  resetVisit()
  beat.value = 0
  tick.value=barIndex.value=0
  mode.value = value
  session.load(score.value,rate.value)
  setLoop(Math.min(a,bars.value),all ? bars.value : Math.min(b,bars.value))
}

function locate(index: number) {
  const target = (index + steps.value.length) % steps.value.length
  pause(steps.value[target]!.grip)
  const at=score.value.targets[target]!.start
  session.transport.seek(at)
  preview.value = undefined
  interrupted.value = false
  show(at)
}
function select(index: number) {
  locate(index)
  const note=current.value.strokes[0]
  const link=note?.incoming
  if(link && current.value.strokes.length===1){
    const source=connectedHand({string:note.string,fret:link.from},link)
    void nextTick(()=>hand.value?.replay(source.display,link))
  }
  void audition(current.value.strokes)
}
function pick(string: GuitarString) {
  if(imported){
    pause()
    preview.value=(shapeNow.value?.notes??current.value.strokes).find(n=>n.string===string)??{string,fret:0,midi:score.value.tuning[string-1]!+score.value.capo}
    void audition([preview.value])
    return
  }
  if (!harmony.value) {
    const index=steps.value.findIndex(s => s.strokes[0]?.string === string)
    if(index>=0)return select(index)
    pause()
    preview.value={string,fret:0}
    return void audition([preview.value])
  }
  pause()
  preview.value = pluck(current.value.grip,string)
  void audition([preview.value])
}
function chooseChord(index: number) {
  const chord=chords.value[index]!
  locate(steps.value.findIndex(s=>s.name===chord.name))
  strumPreview.value=Array.from({length:chord.bass},(_,i)=>pluck(chord.grip,(chord.bass-i) as GuitarString))
  void audition(strumPreview.value)
}

function replayPick(){
  const strum=strumPreview.value
  pause()
  strumPreview.value=strum
  void audition(strum??(preview.value?[preview.value]:current.value.strokes),true)
}
async function audition(strokes: Stroke[],slowPick=false) {
  pickingHand.value?.strike(slowPick)
  if (muted.value) return
  try {
    await player.audition(strokes.filter(n=>!('technique' in n && n.technique==='dead')),pickAction.value.direction??null,slowPick)
    error.value = ''
  } catch { error.value = '试听不可用' }
}

function draw() {
  if (player.suspended) return interrupt()
  const now = player.displayTime
  const snap = session.transport.snapshot(now)
  if (dev) {
    const time = performance.now()
    if (time>=reportAt) {
      diagnostics.value = '代次 '+snap.epoch+' · 第 '+(snap.iteration+1)+' 轮 · '+Math.floor(snap.tick)+' tick · '+
        player.sampleRate+' Hz · 待播 '+player.pending+' · 帧间隔 '+(lastFrame ? Math.round(time-lastFrame) : 0)+' ms'
      reportAt = time+250
    }
    lastFrame = time
  }
  countdown.value = session.transport.remaining(now)
  cycle.value=snap.iteration
  const position = show(snap.tick)
  if(imported){frame=requestAnimationFrame(draw);return}
  const i = beat.value
  const remaining = (1-position+i)*session.transport.period(Math.floor(i/division.value))/division.value
  const approach = transitions.value[i]!
  if (remaining < approach && snap.phase==='running') {
    hand.value?.approach(steps.value[i+1===to.value*perBar.value ? offset.value : i+1]!.grip,1-remaining/approach)
  }
  frame = requestAnimationFrame(draw)
}
async function toggle() {
  if (playing.value) return pause()
  if (slow.value)pause()
  if(noChords.value)return
  strumPreview.value=undefined
  preview.value = undefined
  interrupted.value = false
  const token = ++generation
  playing.value = true
  try {
    player.volume(muted.value)
    player.metronome(imported?0:level.value)
    await session.play(!imported && leadIn.value)
    if (token !== generation) return
    error.value = ''
    lastFrame = 0
    draw()
  } catch {
    if (token !== generation) return
    error.value = '无法启动音频'
    pause()
  }
}
function interrupt() {
  if(slow.value)pause()
  if (!playing.value) { player.cancel(false); return }
  pause()
  session.transport.interrupt()
  interrupted.value = true
}
function visibility() { if (document.hidden) interrupt() }
function keyboard(e: KeyboardEvent) {
  if(following.value || document.querySelector('dialog[open]')) return
  if (e.altKey || e.metaKey || e.ctrlKey || e.repeat ||
      (e.target as Element)?.closest?.('input,select,textarea,[contenteditable],aside')) return
  if (e.code === 'Space' && (e.target as Element)?.closest?.('.workbar')) return
  if (e.code === 'Space') void toggle()
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    jump(e.key==='ArrowLeft' ? -1 : 1)
  else if (e.key === 'Home') home()
  else return
  e.preventDefault()
}
function jump(delta:number){
  const i=(barIndex.value+delta+bars.value)%bars.value
  if(!imported) return select(i*perBar.value)
  pause()
  preview.value=undefined
  const start=score.value.bars[i]!.start
  session.transport.seek(start)
  show(start)
}
const title=computed(()=>imported?props.song!.entry.title:drill.value?.title??mode.value)
const visitTitle=computed(()=>props.song?title.value+' · '+focus.value+' · '+props.song.entry.track:title.value)
const {recording,waiting,message,start,stop}=useRecorder(()=>visitTitle.value)
const canFullscreen=document.fullscreenEnabled
const fullscreen=ref(false)
function syncFullscreen(){fullscreen.value=!!document.fullscreenElement}
async function toggleFullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{ message.value='当前浏览器无法切换全屏' }
}
document.addEventListener('fullscreenchange',syncFullscreen)
const locked=computed(()=>recording.value||waiting.value)
function guardRecording(event:BeforeUnloadEvent){
  event.preventDefault()
  event.returnValue=true
}
watch(locked,active=>{
  if(active)window.addEventListener('beforeunload',guardRecording)
  else window.removeEventListener('beforeunload',guardRecording)
},{flush:'sync'})
const seconds=ref(0),hits=ref(0),judged=ref(0)
let id=crypto.randomUUID()
function saveVisit(){
  remember({id,title:visitTitle.value,mode:imported?focus.value:mode.value,song:props.song?.entry.id,
    at:Date.now(),seconds:seconds.value,bar:barIndex.value+1,bpm:bpm.value,from:from.value,to:to.value,
    hits:hits.value,judged:judged.value,recipe:mode.value==='自定义训练'?recipe:undefined})
}
function resetVisit(){
  id=crypto.randomUUID()
  message.value=''
  seconds.value=hits.value=judged.value=0
}
if(restored && restored.from>=1 && restored.from<=restored.to && restored.to<=bars.value &&
  restored.bar>=1 && restored.bar<=bars.value && restored.bpm>=32 && restored.bpm<=120){
  setTempo(restored.bpm)
  setLoop(restored.from,restored.to)
  const at=score.value.bars[restored.bar-1]!.start
  session.transport.seek(at)
  show(at)
}
const timer=window.setInterval(()=>{
  if(document.hidden)return
  seconds.value++
  if(seconds.value%5===0)saveVisit()
},1000)
function leave(toOrigin=false){
  if(locked.value)return
  saveVisit()
  if(props.song){
    if(toOrigin && origin)return location.assign(origin==='center'?'?center':'./')
    if(fullscreen.value)void toggleFullscreen()
    emit('library')
  }
  else location.href=drill.value||params.has('center')?'?'+centerQuery(params,drill.value?.group):'./'
}
window.addEventListener('pagehide',saveVisit)
document.addEventListener('keydown',keyboard)
document.addEventListener('visibilitychange',visibility)
navigator.mediaDevices?.addEventListener('devicechange',interrupt)
onUnmounted(() => {
  clearInterval(timer)
  document.removeEventListener('fullscreenchange',syncFullscreen)
  window.removeEventListener('beforeunload',guardRecording)
  window.removeEventListener('pagehide',saveVisit)
  saveVisit()
  document.removeEventListener('keydown',keyboard)
  document.removeEventListener('visibilitychange',visibility)
  navigator.mediaDevices?.removeEventListener('devicechange',interrupt)
  pause()
  session.dispose()
})
</script>

<template>
  <main class="studio">
    <div class="workbar" v-if="!following">
      <button :disabled="locked" @click="leave(true)">‹ {{ song?(origin==='center'?'练习中心':origin==='home'?'首页':'曲库'):drill||params.has('center')?'练习中心':'首页' }}</button>
      <span>{{ clock(seconds) }}</span>
      <button :disabled="waiting" @click="recording?stop():start()" :class="{live:recording}">● {{ recording?'停止录音':'录音' }}</button>
      <button popovertarget="summary" @click="saveVisit">练习报告</button>
      <button v-if="canFullscreen" class="expand" :aria-label="fullscreen?'退出全屏':'全屏练习'" @click="toggleFullscreen">
        <svg viewBox="0 0 24 24"><path :d="fullscreen?'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5':'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5'"/></svg>
      </button>
    </div>
    <button v-if="warning||message" class="notice glass" @click="warning=message=''">{{ warning || message }} ×</button>
    <aside id="summary" popover class="glass">
      <b>{{ visitTitle }}</b><p>{{ clock(seconds) }} · 第 {{ barIndex+1 }} 小节</p>
      <p>{{ judged?'跟练命中 '+hits+' / '+judged:'暂无跟练评分' }}</p>
      <a v-if="!locked" href="?records">查看练习记录 ›</a>
    </aside>
    <header :inert="following" :class="{songHeader:imported}">
      <div class="logo">
        <svg viewBox="0 0 44 48" aria-hidden="true">
          <path fill="currentColor" d="M1 13C1 -3 43 -3 43 13Q43 29 26 45Q22 49 18 45Q1 29 1 13"/>
          <path stroke="white" stroke-width="3" stroke-linecap="round" d="M12 18v4m5-9v14m5-18v23m5-17v10m5-8v6"/>
        </svg>
      </div>
      <div class="title">
        <h1 :title="title">{{ title }}</h1>
        <button class="tempo" popovertarget="practice" aria-label="速度与循环">
          <template v-if="error || interrupted || countdown">{{ error || (interrupted ? '点播放继续' : '预备 ' + countdown) }}</template>
          <template v-else><span :class="{trackLabel:imported && !muted && !partial}">{{ muted ? '静音' : partial ? '↻ ' + from + '–' + to : imported?song?.entry.track:'木吉他' }} · </span>{{ speed }}</template>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
        </button>
      </div>
      <aside id="practice" popover class="glass">
        <div class="row"><b>练习速度</b><b>{{ speed }}</b></div>
        <p v-if="imported">当前位置原速 {{ sourceBpm }} BPM · {{ meter }} 拍<template v-if="score.tempos.length>1"> · 随谱变速</template></p>
        <div class="row">
          <button aria-label="减速" :disabled="bpm<=32" @click="setTempo(bpm-4)">−</button>
          <input type="range" aria-label="练习速度" min="32" max="120" step="4" :value="bpm"
            @input="setTempo(($event.target as HTMLInputElement).valueAsNumber)">
          <button aria-label="加速" :disabled="bpm>=120" @click="setTempo(bpm+4)">+</button>
        </div>
        <div v-if="drill && drill.bpm!==80" class="row presets">
          <button v-for="value in [...new Set([Math.max(32,drill.bpm-16),drill.bpm,Math.min(120,drill.bpm+16)])]" :key="value" :aria-pressed="bpm===value" @click="setTempo(value)">{{ value }} BPM</button>
        </div>
        <div v-else class="row presets">
          <button v-for="rate in [.5,.75,1,1.25,1.5]" :key="rate" :aria-pressed="bpm===80*rate" @click="setTempo(80*rate)">{{ rate }}×</button>
        </div>
        <template v-if="!imported">
        <label>节拍器<span class="meter-note">每小节首拍加重</span><input v-model="metronome" aria-label="节拍器" type="checkbox"></label>
        <div v-if="metronome" class="row click-volume">
          <span>音量</span>
          <input v-model.number="clickVolume" type="range" aria-label="节拍器音量" min="0" max="100" step="5">
          <span>{{ clickVolume }}%</span>
        </div>
        <label v-if="metronome">仅听节拍器<input type="checkbox" v-model="rhythmOnly"></label>
        <label>播放前预备 4 拍<input v-model="leadIn" type="checkbox"></label>
        </template>
        <p v-else>每轮 {{ duration }} 秒</p>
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
        <div class="row"><button class="reset" @click="setTempo(drill?.bpm??80); leadIn=true; metronome=drill?.group==='节奏训练'||division>1; rhythmOnly=false; clickVolume=65; setLoop(1,bars)">恢复默认</button>
          <button class="done" popovertarget="practice" popovertargetaction="hide">完成</button>
        </div>
      </aside>
      <button class="glass rewind" aria-label="回到起点" @click="home">
        <svg viewBox="0 0 24 24"><path d="M5 5v14M19 5 9 12l10 7z"/></svg>
      </button>
      <button class="glass play" :disabled="noChords" :aria-label="playing ? '暂停示范' : '循环示范'" @click="toggle">
        <svg viewBox="0 0 24 24"><path :d="playing ? 'M6 4h4v16H6z M14 4h4v16h-4z' : 'M6 3L21 12 6 21Z'"/></svg>
        <span v-if="metronome && !imported" class="pulses" aria-hidden="true">
          <i v-for="n in 4" :key="n" :class="{ lit: playing && n === (countdown ? 5-countdown : Math.floor(beat/division)%4+1) }"/>
        </span>
      </button>
      <div class="glass modes">
        <button v-if="drill" class="mode" popovertarget="guide" @click="playing && pause()">练法与自检</button>
        <button v-if="drill" class="mode" @click="jump(-1)">上一节</button>
        <button v-if="drill" class="mode" @click="jump(1)">下一节</button>
        <button v-for="key in drill||song?[]:shortcuts" :disabled="locked" :key="key" class="mode" :aria-current="mode===key || undefined"
          @click="changeMode(key)">{{ key }}</button>
        <button v-for="key in song?songModes:[]" :key="key" :disabled="locked" class="mode" :aria-current="focus===key || undefined" @click="changeFocus(key)">{{ key }}</button>
        <button v-if="!harmony" :disabled="locked||noChords" class="mode train" @click="openFollow">跟练</button>
      </div>
      <output class="glass" :role="following?'presentation':'status'">
        <template v-if="chordView && shapeNow && !preview">
          <span class="song-shape">{{ shapeNow.chordLabel || '休' }}</span>
          <div>{{ shapeNow.source ?? (noChords?'暂无手型':'等待换弦') }}<strong>第 {{ barIndex+1 }} 小节</strong></div>
        </template>
        <template v-else-if="rhythmView && !preview">
          <span>{{ score.bars[barIndex]!.num }}/{{ score.bars[barIndex]!.den }}</span>
          <div>跟拍<strong>第 {{ Math.floor((tick-score.bars[barIndex]!.start)*score.bars[barIndex]!.den/(PPQ*4))+1 }} 拍</strong></div>
        </template>
        <template v-else-if="drill && !preview">
          <span>{{ current.name || (active?selectedName:'休') }}</span>
          <div>{{ active && !harmony?active.string+' 弦 · '+active.fret+' 品':'第 '+(barIndex+1)+' 小节' }}<strong>{{ current.accent?'› ':'' }}{{ current.cue }}</strong></div>
        </template>
        <template v-else-if="harmony && !preview">
          <span>{{ current.name }}</span>
          <div>第 {{ Math.floor(beat/4)+1 }} 小节 · {{ beat%4+1 }} 拍<strong>{{ ['低音','下扫','拨弦','上扫'][beat%4] }}</strong></div>
        </template>
        <template v-else-if="active">
          <span>{{ selectedName }}</span>
          <div>{{ active.string }} 弦 · {{ score.capo && !active.fret ? '空弦' : (active.fret+score.capo)+' 品' }}<strong>{{ frequencyHz(midi).toFixed(2) }} Hz</strong></div>
        </template>
        <template v-else><span>{{ imported && pickAction.contacts.length?'闷':'休' }}</span>第 {{ barIndex+1 }} 小节</template>
      </output>
      <button class="glass settings" popovertarget="options" aria-label="显示设置">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>
        </svg>
      </button>
      <aside id="options" popover class="glass">
        <label>静音<input v-model="muted" type="checkbox" @change="player.volume(muted)"></label>
        <label>显示弦名<input v-model="labels" type="checkbox"></label>
        <label>右手拨弦示范<input v-model="rightHand" type="checkbox"></label>
        <label v-if="!rhythmView" for="x-tab">显示 X 号谱<input id="x-tab" v-model="xTab" type="checkbox"></label>
        <label>左手镜像<input v-model="mirror" type="checkbox"></label>
        <template v-if="!locked">
          <button v-if="song" class="audio-link" @click="leave()">返回曲库</button>
          <a v-else class="audio-link" href="?library">本地曲库 · 导入 GP5 →</a>
          <button v-if="!harmony" :disabled="noChords" class="audio-link" @click="openFollow">{{ rhythmView||chordView?'节奏跟练':'单音跟练 · 弹对再走' }} →</button>
          <a class="audio-link" href="?audio">音频诊断与校准 →</a>
        </template>
        <small v-else>录音保存后可切换练习</small>
        <small v-if="dev">{{ diagnostics }}</small>
        <button v-if="dev" class="simulate" @click="inject">{{ simulated || '模拟输入当前音' }}</button>
      </aside>
    </header>
    <aside v-if="drill" id="guide" popover class="glass">
      <b>{{ drill.title }}</b>
      <p>{{ drill.goal }}</p>
      <b>练习方法</b><p>{{ drill.guide }}</p>
      <p>建议 {{ drill.bpm }} BPM · 每拍 {{ division }} 格<span v-if="division===2">，数 1 &amp; 2 &amp; 3 &amp; 4 &amp;</span><span v-if="division===4">，每拍数 1 e &amp; a</span>。<template v-if="steps.some(s=>s.accent)">› 表示重音。</template></p>
      <b>自检标准</b><p>{{ drill.check }}</p>
      <p>{{ harmony?'和弦请录音回听，自行检查每根弦的发音。':'跟练可判断单音音高和节奏，指法、力度与拨向请自行检查。' }}</p>
      <label v-if="byTitle.has(mode)">已通过自检<input type="checkbox" :checked="passed.includes(mode)" @change="togglePassed(mode)"></label>
      <a v-if="nextDrill && !locked" class="audio-link" :href="drillLink(nextDrill,params)">下一项 · {{ nextDrill.title }} ›</a>
      <button v-else-if="!locked" class="audio-link" @click="leave()">{{ byTitle.has(mode)?'返回练习中心':'返回编排' }}</button>
      <button class="audio-link" popovertarget="guide" popovertargetaction="hide">回到练习</button>
    </aside>
    <div class="stage" :inert="following" :class="{ demo: showHand || imported, openNote:!imported && showHand && !active?.fret && !harmony, dual:rightHand && !noChords, reflected:mirror }">
      <small class="position-note glass" v-if="pagedTab">
        <template v-if="noChords">区间内没有可练手型，请换小节或轨道</template>
        <template v-else>
        第 {{ barIndex+1 }} 小节<template v-if="drill"> · {{ count }} 拍</template><template v-if="score.capo"> · 夹 {{ score.capo }} 品</template>
        <template v-if="fretBase && !connection"> · 第 {{ score.capo+fretBase+1 }} 品起</template>
        <template v-if="connection"> · {{ techniqueNames[connection.kind] }} {{ connection.from }}→{{ connection.to }}</template>
        <template v-if="!chordView && shapeNow?.chordLabel"> · {{ shapeNow.chordLabel }}</template>
        <template v-if="rhythmView"> · 按 × 跟拍</template>
        <template v-if="chordView"> · {{ chordIndices.length }} 组手型</template>
        </template>
      </small>
      <div class="neck">
      <div class="guitar" :class="{ mirror }" :style="{'--string-start':stringStart}">
        <FretHand v-if="showHand" ref="hand" v-show="!preview || harmony || imported" :grip="fingeringNow?.display??current.grip" :mirror="mirror"
          :arrival="connection && score.targets[beat]!.notes[0]?.incoming"
          :base="imported?score.capo+fretBase:0" :style="{left:pct(neck.offset),width:neck.scale*100+'%'}" />
        <CapoNeck v-if="dynamicNeck" :capo="score.capo" :base="fretBase" />
        <img v-else src="./assets/acoustic.png" alt="六弦木吉他指板" draggable="false">
        <template v-if="imported">
          <span v-for="n in showHand?notes.filter(n=>!n.fret):notes" :key="n.string" class="spot"
            :style="{left:marker(n.fret),top:centres[n.string-1]!/724*100+'%'}">{{ n.fret ? n.fret+score.capo : 0 }}</span>
        </template>
        <button v-for="s in strings" :key="s.id" class="string"
          :style="{ top: centres[s.id - 1]! / 724 * 100 + '%' }"
          :aria-label="s.id + ' 弦 ' + s.name" :aria-pressed="notes.some(n => n.string===s.id)"
          @click="pick(s.id)">
          <span v-if="labels">{{ s.name }}</span>
        </button>
      </div>
      </div>
      <PickingHand v-if="rightHand && !noChords" ref="pickingHand" :action="pickAction" :mirror="mirror"
        :cycle="cycle" :running="(playing && !countdown) || following" @replay="replayPick"/>
    </div>
    <ChordCoach v-if="fingeringNow && nextChord!==undefined" :capo="score.capo" :hand="fingeringNow" :target="shapeNow??score.targets[beat]!"
      :next="fingerings[nextChord]!" :next-target="arrangement.shapes[nextChord]!" :slow="slow" :following="following"
      @slow="slowChange"/>
    <HandTab ref="tab" :inert="following" :begin="playing ? offset : 0" :end="playing ? to*perBar : steps.length"
      :score="score" :x-tab="rhythmView || xTab" :division="division" :bar-index="barIndex" :imported="imported" :paged="pagedTab" :tick="tick" :marks="following?marks:null"
      :steps="steps" :beat="beat" :a="from" :b="to" @drag-start="pause()" @range="setLoop" @select="select" />
    <FollowPanel v-if="!harmony" :key="score.id+focus" ref="follow" :score="score" :from="from" :to="to" :rate="rate"
      :timing-only="rhythmView||chordView" :song-title="song?visitTitle:undefined"
      :muted="muted" :rhythm="drill?.group==='节奏训练'" :bpm="drill?bpm:undefined" @active="setFollowing" @position="followPosition" @judged="mark" @retry="setLoop($event,$event)"/>
    <nav v-if="!following && imported" class="glass song-controls" aria-label="曲谱控制">
      <button :disabled="locked" @click="leave()">‹ 返回曲库</button>
      <button v-if="chordView" :disabled="noChords" @click="jumpChord(-1)">上一组</button>
      <button v-else @click="jump(-1)">上一节</button>
      <b>第 {{ barIndex+1 }} / {{ bars }} 节</b>
      <button v-if="chordView" :disabled="noChords" @click="jumpChord(1)">下一组</button>
      <button v-else @click="jump(1)">下一节</button>
      <button popovertarget="details">曲谱信息{{ score.warnings.length?' · '+score.warnings.length:'' }}</button>
    </nav>
    <aside v-if="imported" popover id="details" class="glass">
      <b>{{ song?.entry.title }}</b><p>{{ song?.entry.track }} · {{ bars }} 小节 · 变调夹 {{ score.capo }} 品</p>
      <p>原谱第 {{ score.bars[barIndex]!.sourceBar }} 小节 · 第 {{ score.bars[barIndex]!.pass }} 次</p>
      <p>{{ meter }} 拍 · 原速 {{ sourceBpm }} BPM · 练习 {{ practiceBpm }} BPM<template v-if="score.tempos.length>1">（随谱变速）</template></p>
      <p v-if="writtenChords.count">原谱和弦标注 {{ writtenChords.count }} 处 · {{ writtenChords.names.join('、') }}</p>
      <p v-else>这条轨道没有和弦名标注。显示的和弦名按实际音高推算。</p>
      <p v-if="shapeNow?.source">{{ shapeNow.chordLabel }} · {{ shapeNow.source }} · {{ fingeringNow?.source }}</p>
      <template v-if="connections">
        <p>S 滑弦 {{ connections.slide }} 处 · H 击弦 {{ connections.hammer }} 处 · P 勾弦 {{ connections.pull }} 处<template v-if="connections.inferred">（含 {{ connections.inferred }} 处推断）</template></p>
        <p>连奏时只拨起音，点击落音可试听两个音。标有“滑弦再拨”时，滑到目标品后再拨一次。</p>
      </template>
      <p>指板上的彩色数字 1–4 依次代表食指、中指、无名指、小指，0 为空弦。指板和按弦提示显示实际品位。<template v-if="score.capo">六线谱从变调夹起算，谱上 1 品对应琴颈第 {{ score.capo+1 }} 品。</template></p>
      <p v-if="chordView">原谱和弦图与拨弦吻合时，按图示范。只有和弦名时，尝试匹配和弦库手型。没有标注时，按实际音高推算和弦名，仅供参考。</p>
      <p v-for="w in score.warnings" :key="w">{{ w }}</p>
      <button popovertarget="details" popovertargetaction="hide">完成</button>
    </aside>
    <nav ref="chordBar" v-if="!following && !imported" class="glass" :class="{ chords:harmony }" :aria-label="harmony ? '选择和弦' : '选择琴弦'">
      <button class="step" :aria-label="division===1?'上一拍':'上一格'" @click="select(beat - 1)">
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
        <button v-for="s in strings" :key="s.id" :aria-label="s.id + ' 弦 ' + s.name" :aria-pressed="active?.string === s.id"
          @click="pick(s.id)"><b>{{ s.name }}</b>{{ s.id }} 弦</button>
      </template>
      <button class="step" :aria-label="division===1?'下一拍':'下一格'" @click="select(beat + 1)">
        <svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </nav>
    <p v-if="storage" role="alert">{{ storage }}</p>
  </main>
</template>
