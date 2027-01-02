import init, { Detector } from '../../../../crates/dsp-web/pkg/dsp_web.js'
import type { Detection } from '@guitar/core'
import { click, echo, estimate } from './calibration'

const db = (x:number) => 20*Math.log10(Math.max(x,1e-6))
type Trial = {method:'speaker'|'tap', frames:number[], samples:number[], signal:Float32Array}
type Setup = {port:MessagePort,rate:number,epoch:number,tuning:boolean,legato:boolean}
self.onmessage = async ({data:{port,rate,epoch,tuning,legato}}:MessageEvent<Setup>) => {
  try {
    await init()
    const dsp=new Detector(rate)
    dsp.push(new Float32Array(512),0)
    dsp.reset()
    const pulse=click(rate)
    let next:number|undefined, lost=0, last=0, clipUntil=0
    let trial:Trial|undefined
    let lastPitch=0, lastSample=0, reportedPitch=0
    self.onmessage=({data})=>{
      trial=data.frames ? {...data,samples:[],signal:new Float32Array(Math.round(rate*.5))} : undefined
    }
    port.onmessage=({data})=>{
      const {pcm, frame0, pending}=data
      const start=performance.now()
      const gap=data.gap || (next!==undefined && frame0!==next) || pending>=5
      const frameEnd:number=frame0+pcm.length
      next=frameEnd
      try {
        if (gap || data.epoch!==epoch || data.sampleRate!==rate) {
          lost+=data.drops || 1
          dsp.reset()
          lastPitch=reportedPitch=0
          trial=undefined
          self.postMessage({gap:true,lost,processedFrame:next})
          return
        }
        if(tuning) {
          const hz=dsp.tune(pcm)
          if(hz!==undefined) self.postMessage({tuning:{hz,clipped:dsp.clipped()}})
          return
        }
        dsp.push(pcm,frame0)
        const records=dsp.drain_events()
        const rmsDbfs=db(dsp.level())
        const events:Detection[]=[]
        for(let i=0;i<records.length;i+=4) {
          events.push({epoch,onsetFrame:records[i]!,emittedFrame:records[i+1]!,
            hz:records[i+2] || null,confidence:records[i+3]!,rmsDbfs,gap:false})
        }
        // Two consistent windows reject passing pitches during a slide. Date
        // the observation at the centre of the first 2048/48000 s window.
        if(legato && dsp.ready() && frameEnd-lastSample>=rate/80){
          const hz=dsp.level()>dsp.noise()*3.5 ? dsp.tracked_pitch()??0 : 0
          // A held pitch is one observation, even if another target with
          // the same pitch comes around after a missed hammer-on.
          if(!hz && !lastPitch)reportedPitch=0
          if(hz && lastPitch && Math.abs(1200*Math.log2(hz/lastPitch))<35 &&
            (!reportedPitch || Math.abs(1200*Math.log2(hz/reportedPitch))>40)){
            events.push({epoch,continuous:true,onsetFrame:lastSample-Math.round(rate*1024/48000),
              emittedFrame:frameEnd,hz,confidence:.88,rmsDbfs,gap:false})
            reportedPitch=hz
          }
          lastSample=frameEnd
          lastPitch=hz
        }
        if (trial) {
          const {frames,signal,samples,method}=trial
          const target=frames[samples.length]!
          if (method==='speaker') {
            const offset=frame0-target
            if(offset<signal.length && offset+pcm.length>0)
              signal.set(pcm.subarray(Math.max(0,-offset),signal.length-offset),Math.max(0,offset))
            if (offset+pcm.length>=signal.length) {
              const peak=echo(signal,pulse)
              samples.push(peak<0 ? NaN : peak*1000/rate)
              signal.fill(0)
            }
          } else {
            const onset=events.find(e=>!e.hz && Math.abs(e.onsetFrame-target)<rate*.34)
            if (onset) samples.push(1000*(onset.onsetFrame-target)/rate)
            else if(frame0>target+rate*.36) samples.push(NaN)
          }
          if(samples.length===8) {
            self.postMessage({result:estimate(samples,method),samples})
            trial=undefined
          }
        } else if(events.length) self.postMessage({events})
        if(dsp.clipped()) clipUntil=frame0+rate*.5
        const cost=performance.now()-start
        if(frame0-last>rate/12 || cost>8) {
          self.postMessage({health:{processedFrame:next,ready:dsp.ready(),rmsDbfs,noise:db(dsp.noise()),
            clipped:frame0<clipUntil,pending,lost,cost,progress:trial?.samples.length}})
          last=frame0
        }
      } catch { self.postMessage({error:'音频分析中断，请重新开启'}) }
      finally { port.postMessage(pcm,[pcm.buffer]) }
    }
    self.postMessage({ready:true})
  } catch { self.postMessage({error:'WASM 加载失败，请检查资源与采样率'}) }
}
