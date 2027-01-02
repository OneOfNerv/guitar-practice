import captureUrl from './capture.js?url&no-inline'
import { click } from './calibration'
import type { Detection } from '@guitar/core'

export interface Health {
  processedFrame:number
  ready:boolean
  clipped:boolean
  rmsDbfs:number
  noise:number
  lost:number
  pending:number
  cost:number
  progress?:number
}

export interface Report {
  processedFrame?:number
  tuning?:{hz:number,clipped:boolean}
  health?:Health
  events?:Detection[]
  gap?:boolean
  result?:number|null
  samples?:number[]
  error?:string
  ready?:boolean
}

async function microphone() {
  try {
    return await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,
      autoGainControl:false,noiseSuppression:false,echoCancellation:false}})
  } catch(e) {
    if (!(e instanceof DOMException && e.name==='OverconstrainedError')) throw e
    return navigator.mediaDevices.getUserMedia({audio:true})
  }
}

export class Session {
  context=new AudioContext()
  private stream?:MediaStream
  private source?:MediaStreamAudioSourceNode
  private capture?:AudioWorkletNode
  private worker?:Worker
  private closed=false
  private clicks:AudioBufferSourceNode[]=[]
  private watchdog=0
  private last=0
  private fail=()=>this.stop('音频设备或路线已变化，请重新开启并校准')
  private hide=()=>{if(document.hidden)this.stop('页面已转入后台，采集已关闭')}
  private leave=()=>this.stop('采集已关闭')
  constructor(private epoch:number,private update:(report:Report)=>void) {}

  async start(info:(s:MediaTrackSettings)=>void, mode:'events'|'tuner'|'legato'='events') {
    const ctx=this.context
    document.addEventListener('visibilitychange',this.hide)
    window.addEventListener('pagehide',this.leave)
    try {
      await ctx.resume()
      if(this.closed)return
      const stream=await microphone()
      if(this.closed){stream.getTracks().forEach(t=>t.stop());return}
      this.stream=stream
      const track=stream.getAudioTracks()[0]!
      track.onended=track.onmute=this.fail
      navigator.mediaDevices.addEventListener('devicechange',this.fail)
      ctx.onstatechange=()=>{if(ctx.state!=='running')this.fail()}
      info(track.getSettings())
      this.last=performance.now()
      this.watchdog=window.setInterval(()=>{
        if(performance.now()-this.last>6000)this.stop('未收到音频，请检查麦克风和分析模块')
      },1000)
      await ctx.audioWorklet.addModule(captureUrl)
      if(this.closed)return
      const worker=this.worker=new Worker(new URL('./analyze.ts',import.meta.url),{type:'module'})
      worker.onerror=()=>this.stop('分析线程加载失败，请检查 Worker 资源')
      const channel=new MessageChannel()
      const capture=this.capture=new AudioWorkletNode(ctx,'capture',{
        channelCount:1,channelCountMode:'explicit',outputChannelCount:[1],processorOptions:{epoch:this.epoch}})
      capture.onprocessorerror=()=>this.stop('AudioWorklet 处理失败')
      capture.port.postMessage(channel.port1,[channel.port1])
      worker.onmessage=({data}:MessageEvent<Report>)=>{
        if(this.closed)return
        if(data.error){this.stop(data.error);return}
        if(data.ready) {
          this.source=ctx.createMediaStreamSource(stream)
          const silent=ctx.createGain()
          silent.gain.value=0
          this.source.connect(capture).connect(silent).connect(ctx.destination)
        }
        this.last=performance.now()
        this.update(data)
      }
      worker.postMessage({port:channel.port2,epoch:this.epoch,rate:ctx.sampleRate,tuning:mode==='tuner',legato:mode==='legato'},[channel.port2])
    } catch(e) {
      this.stop(e instanceof DOMException && e.name==='NotAllowedError'
        ? '麦克风权限被拒绝，请在浏览器设置中允许后重试'
        : this.stream ? 'AudioWorklet 初始化失败，请检查浏览器和资源' : '麦克风不可用，请检查设备和权限')
    }
  }

  calibrate(method:'speaker'|'tap') {
    this.cancel()
    const ctx=this.context,rate=ctx.sampleRate
    const pulse=click(rate)
    const buffer=ctx.createBuffer(1,pulse.length,rate)
    buffer.getChannelData(0).set(pulse)
    const start=ctx.currentTime+.75
    const frames=Array.from({length:8},(_,i)=>Math.round((start+i*.75)*rate))
    this.worker?.postMessage({frames,method})
    for(const frame of frames){
      const node=ctx.createBufferSource()
      node.buffer=buffer
      node.connect(ctx.destination)
      node.start(frame/rate)
      this.clicks.push(node)
    }
  }
  cancel(){
    for(const node of this.clicks){node.stop();node.disconnect()}
    this.clicks=[]
    this.worker?.postMessage({frames:null})
  }
  stop(reason:string){
    if(this.closed)return
    this.closed=true
    clearInterval(this.watchdog)
    document.removeEventListener('visibilitychange',this.hide)
    window.removeEventListener('pagehide',this.leave)
    navigator.mediaDevices.removeEventListener('devicechange',this.fail)
    this.cancel()
    this.stream?.getTracks().forEach(t=>t.stop())
    this.source?.disconnect()
    this.capture?.port.close()
    this.capture?.disconnect()
    this.worker?.terminate()
    void this.context.close()
    this.update({error:reason})
  }
}
