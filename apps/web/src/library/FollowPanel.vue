<script setup lang="ts">
import {computed,onUnmounted,ref,shallowRef,watch,nextTick} from 'vue'
import {FollowTransport,followTarget,techniqueNames,unpicked,type Attempt,type Plan,type PracticeScore} from '@guitar/core'
import {Session,type Report} from '../audio/session'
import {click} from '../audio/calibration'
import FollowReport from './FollowReport.vue'

const props=defineProps<{score:PracticeScore,from:number,to:number,rate:number,muted:boolean,rhythm?:boolean,bpm?:number|undefined,timingOnly?:boolean,songTitle?:string|undefined}>()
const emit=defineEmits<{active:[boolean],position:[number,number],retry:[number],judged:[Attempt]}>()
const mode=ref<Plan['mode']>(props.timingOnly?'rhythm':props.rhythm?'tempo':'wait'), rounds=ref(1), audible=ref(false)
const active=ref(false), status=ref(''), feedback=ref(''), compensation=ref('')
const report=shallowRef<FollowTransport>()
const paused=shallowRef<FollowTransport>()
const running=ref(false)
const panel=ref<HTMLDialogElement>()
function open(){
  panel.value?.showModal()
}
defineExpose({open})
watch([mode,rounds,()=>props.from,()=>props.to],()=>{paused.value=undefined})
const eligible=computed(()=>props.score.targets.some(t=>followTarget(t,mode.value) &&
  t.start>=props.score.bars[props.from-1]!.start && t.start<props.score.bars[props.to-1]!.end))
const legato=computed(()=>props.score.targets.some(t=>t.notes.some(unpicked) &&
  t.start>=props.score.bars[props.from-1]!.start && t.start<props.score.bars[props.to-1]!.end))
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const name=(midi:number)=>names[midi%12]!+(Math.floor(midi/12)-1)
const labels={hit:'命中',early:'抢拍',late:'拖拍',wrongPitch:'音高不符'}
const routes:{key:string,label:string}[]=[]
try {
  for(const key of Object.keys(localStorage)){
    if(!key.startsWith('["audio:v1",')) continue
    const [,route,rate,method]=JSON.parse(key)
    const label=method==='speaker'?'外放':method==='tap'?'跟拍':'手动'
    routes.push({key,label:route+' · '+label+' · '+rate+' Hz'})
  }
} catch { /* Storage may be unavailable in private browsing. */ }
const route=ref('')
function offset(rate:number){
  compensation.value='未校准，节奏结果仅供参考'
  if(!route.value) return 0
  try {
    const {offset}=JSON.parse(localStorage.getItem(route.value) || '{}')
    if(JSON.parse(route.value)[2]===rate && Number.isFinite(offset) && Math.abs(offset)<=1000){
      compensation.value='已补偿 '+offset+' ms'
      return offset as number
    }
  } catch { /* Fall back to uncalibrated playback. */ }
  compensation.value='采样率不匹配或记录失效，未补偿，请重新校准'
  return 0
}
let mic:Session|undefined, run:FollowTransport|undefined
let epoch=0, timer=0, nextClick=0, lastFrame=0, unhealthy=false, shown=0
let pulse:AudioBuffer|undefined
function finish(reason:string,failure=false,resumable=false){
  const source=mic
  mic=undefined
  clearInterval(timer)
  if(run && source){
    if(resumable) run.pause(source.context.currentTime)
    else run.stop(source.context.currentTime,failure)
    if(resumable && !run.done) paused.value=run
    report.value=run
  }
  run=undefined
  pulse=undefined
  source?.stop('')
  active.value=false
  running.value=false
  emit('active',false)
  status.value=reason
  if(reason) void nextTick(open)
}
function draw(){
  if(!run || !mic) return
  const ctx=mic.context, now=ctx.currentTime
  const {tick,iteration,count}=run.position(now)
  emit('position',tick,iteration)
  while(shown<run.results.length){
    const row=run.results[shown++]!
    emit('judged',row)
    if(row.verdict==='miss') feedback.value='漏弹 · 请继续跟拍'
    if(row.verdict==='uncertain') feedback.value='未能确认音高，本音不计错'
  }
  const prefix='第 '+(iteration+1)+' / '+run.plan.rounds+' 轮 · '
  if(unhealthy) status.value='信号异常，受影响的音暂不评分'
  if(mode.value==='wait'){
    const n=run.current?.target.notes[0]
    if(!n) return finish('跟练完成')
    const cue=n.incoming?techniqueNames[n.incoming.kind]+'到':'请弹'
    if(!unhealthy) status.value=prefix+cue+' '+name(n.midi)+'（谱面 '+n.string+' 弦 '+n.fret+' 品）'
    return
  }
  if(!unhealthy) status.value=prefix+(count?'预备 '+count:now>=run.end?'正在结算':'按拍弹奏')
  if(pulse){
    while(nextClick<run.clicks.length){
      const beat=run.clicks[nextClick]!
      if(beat.time>now+.1) break
      nextClick++
      if(beat.time<now-.02) continue
      const src=ctx.createBufferSource(),gain=ctx.createGain()
      src.buffer=pulse
      gain.gain.value=beat.accent?1:.55
      src.connect(gain).connect(ctx.destination)
      src.start(beat.time)
    }
  }
  if(now>=run.end && run.done) finish('跟练完成')
  else if(now>run.drainEnd+1) finish('分析超时，未决音记为不确定',true)
}
function receive(data:Report){
  if(!mic) return
  if(data.error) return finish(data.error,true,/后台|路线/.test(data.error))
  const ctx=mic.context
  if(data.gap){
    unhealthy=true
    run?.gap(lastFrame,data.processedFrame!)
    feedback.value='音频中断，请稍候再弹'
    return
  }
  const h=data.health
  if(h){
    const wasUnhealthy=unhealthy
    unhealthy=!h.ready || h.clipped || h.noise> -35
    if(wasUnhealthy && !unhealthy) feedback.value=''
    if(!run){
      if(!h.ready) return
      if(unhealthy) return finish('环境噪声过大或削波，请调整距离后重试')
      const plan={mode:mode.value,from:props.from,to:props.to,rate:props.rate,rounds:rounds.value,
        sampleRate:ctx.sampleRate,epoch,offsetMs:mode.value!=='wait'?offset(ctx.sampleRate):0}
      let transport:FollowTransport
      try {transport=new FollowTransport(props.score,plan,ctx.currentTime,paused.value)}
      catch(error){return finish(error instanceof Error?error.message:'无法初始化跟练')}
      if(transport.tooFast) return finish('起音间隔不足 68 ms，请降速后再跟练，可继续播放示范')
      run=transport
      paused.value=undefined
      running.value=true
      if(!props.muted && audible.value && mode.value!=='wait'){
        const samples=click(ctx.sampleRate)
        pulse=ctx.createBuffer(1,samples.length,ctx.sampleRate)
        pulse.getChannelData(0).set(samples)
      }
      nextClick=0
      shown=0
      feedback.value=''
      timer=window.setInterval(draw,25)
    }
    if(unhealthy) run.gap(lastFrame,h.processedFrame)
    lastFrame=h.processedFrame
    run.processed(lastFrame)
    draw()
  }
  if(!run || unhealthy) return
  for(const d of data.events??[]){
    const result=run.input(d)
    if(!result){
      if(!props.timingOnly && (!d.hz || d.confidence<.8)) feedback.value='听到起音，等待稳定音高'
      continue
    }
    const heard=props.timingOnly?'起音':name(Math.round(69+12*Math.log2(d.hz!/440)))
    const timing='deltaMs' in result?' · '+(result.deltaMs>0?'+':'')+Math.round(result.deltaMs)+' ms':''
    feedback.value='听到 '+heard+' · '+labels[result.verdict]+
      (result.verdict==='wrongPitch'?(result.cents>0?'，偏高':'，偏低'):timing)
  }
  if(data.events) draw()
}
function begin(resume=false){
  if(active.value) return
  if(!resume) paused.value=undefined
  if(!resume) report.value=undefined
  feedback.value=compensation.value=''
  if(!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode){
    status.value='麦克风或音频分析不可用，请使用 HTTPS 或 localhost'
    return
  }
  panel.value?.close()
  emit('active',true)
  active.value=true
  lastFrame=0
  status.value='正在开启麦克风，请保持安静约一秒'
  try {
    const source:Session=new Session(++epoch,data=>{if(mic===source) receive(data)})
    mic=source
    void source.start(()=>{},legato.value && mode.value!=='rhythm'?'legato':'events')
  } catch { finish('无法启动音频，请检查浏览器和设备') }
}
function skip(){
  if(!run || !mic) return
  run.skip(mic.context.currentTime)
  feedback.value='已跳过'
  draw()
}
onUnmounted(()=>finish(''))
</script>

<template>
  <nav v-if="active" class="glass live" aria-label="跟练控制">
    <div role="status">
      <b>{{ status }}</b>
      <small>{{ feedback || compensation || '麦克风已开启 · 仅在本机分析' }}</small>
      <small v-if="feedback && compensation">{{ compensation }}</small>
    </div>
    <button v-if="running && mode==='wait'" @click="skip">跳过此音</button>
    <button v-if="running" class="primary" @click="finish('已暂停，麦克风已关闭',false,true)">暂停跟练</button>
    <button @click="finish('跟练已结束')">结束跟练</button>
  </nav>
  <dialog ref="panel" class="glass follow" aria-label="跟练设置" @click.self="panel?.close()">
    <div class="row">
      <h2>{{ timingOnly?'节奏跟练':'单音跟练' }}</h2>
      <button aria-label="关闭跟练面板" @click="panel?.close()">关闭</button>
    </div>
    <b v-if="songTitle">{{ songTitle }}</b>
    <p>第 {{ from }}–{{ to }} 小节 · {{ bpm?bpm+' BPM':rate+'×' }} · 仅在本机分析，不录音</p>
    <p v-if="timingOnly">只判断拨弦起音早晚，连奏落音无需再拨。音高和和弦清晰度请录音自检。</p>
    <p v-else-if="songTitle">跟练时，指板显示左手指法，亮弦提示当前拨弦。手型和和弦名可由弦品推算，仅供参考。</p>
    <p v-if="rhythm">用节拍跟练检查起音时机。重音、拨向和休止时的余音请录音自检。</p>
    <div v-if="status" role="status">
      <b>{{ status }}</b>
      <small>{{ compensation }}</small>
    </div>
    <FollowReport v-if="report && !active" :run="report" @retry="emit('retry',$event);report=paused=undefined;status='已选中第 '+$event+' 小节';feedback='';panel?.close()"/>
    <fieldset v-show="!active" :disabled="active || !eligible">
      <div class="row">
        <div v-if="!timingOnly" class="switch">
          <button :aria-pressed="mode==='wait'" @click="mode='wait'">弹对再走</button>
          <button :aria-pressed="mode==='tempo'" @click="mode='tempo'">节拍跟练</button>
        </div>
        <label>轮数<select v-model="rounds"><option v-for="n in [1,2,3,5]" :key="n" :value="n">{{ n }}</option></select></label>
      </div>
      <template v-if="mode!=='wait'">
        <div class="row">
          <label v-if="!muted">耳机节拍器<input v-model="audible" type="checkbox"></label>
          <label>延迟<select v-model="route"><option value="">未校准</option>
            <option v-for="r in routes" :key="r.key" :value="r.key">{{ r.label }}</option>
          </select></label>
        </div>
        <small>预备一小节，跟随蓝线弹奏。请戴耳机避免串音。按当前路线选择<a href="?audio">校准记录</a>。</small>
      </template>
      <small v-else-if="!legato">每次拨弦只推进一音，休止、延音与和弦自动略过。只判断音高，无法识别实际用弦。</small>
      <small v-if="legato && !timingOnly">滑弦、击弦和勾弦可直接连奏。按稳定的落音{{ mode==='tempo'?'和到达时间':'' }}评分，无法判断实际指法。</small>
    </fieldset>
    <p v-if="!eligible">区间内没有可判定的{{ timingOnly?'起音':'单音' }}，请调整小节或播放示范。</p>
    <div class="row actions">
      <button v-if="paused" class="primary" @click="begin(true)">继续跟练</button>
      <button :class="{primary:!paused}" :disabled="!eligible" @click="begin()">{{ paused?'重新开始':'开启麦克风跟练' }}</button>
    </div>
  </dialog>
</template>
<style scoped>
.follow::backdrop { background:#44210d50 }
.live { padding-inline:20px; gap:8px }
.live [role=status] { flex:1; min-width:0 }
.live b { font-size:16px; margin:0 }
.live button { flex:none; font-size:14px; min-height:44px }
@media(max-width:720px) {
  nav.live { display:flex; padding:8px; justify-content:center; gap:4px }
  .live [role=status] { flex:0 0 100%; text-align:center }
  .live b { font-size:14px }
  .live button { font-size:13px }
}
@media(max-height:560px) and (orientation:landscape) {
  nav.live { flex-wrap:nowrap; padding:2px 8px }
  .live [role=status] { flex:1 }
  .live b,.live small { display:block; font-size:11px }
}
.follow { background-color:var(--popover); color:var(--ink); width:min(440px,94vw); max-height:90svh; overflow:auto; padding:clamp(14px,3vw,28px); border-radius:24px; font-size:14px; line-height:1.65 }
fieldset { border:0; margin:10px 0; padding:0; min-width:0 }
.row { display:flex; gap:8px; align-items:center; justify-content:space-between; flex-wrap:wrap }
.actions { justify-content:flex-start; margin-top:12px }
h2 { margin:0; font-size:19px }
small { display:block; font-size:13px; color:var(--muted) }
button,select { background:#ffffffaa; min-height:40px; padding:0 12px; border-radius:24px; border:0; color:var(--accent); font:inherit }
select,input { margin-left:5px; max-width:52vw }
.switch { border-radius:25px; background:#ffffff8c }
.switch button { background:transparent }
.switch [aria-pressed=true] { background:white; box-shadow:0 2px 6px #752f1126; color:var(--accent); font-weight:650 }
.primary { background:var(--accent); color:white; min-height:44px; padding:0 20px }
button:disabled { opacity:.55 }
[role=status] { color:var(--accent); font-size:16px }
</style>
