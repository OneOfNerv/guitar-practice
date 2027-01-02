import { readdirSync } from 'node:fs'
import {expect,test} from '@playwright/test'

test('tuner tracks one continuous tone, settles on silence and releases the mic',async({page})=>{
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext(), mic=ctx.createMediaStreamDestination()
      const tone=ctx.createOscillator(), gain=ctx.createGain()
      tone.frequency.value=78.2
      gain.gain.value=.25
      tone.connect(gain).connect(mic)
      tone.start()
      document.addEventListener('overtones',()=>{
        const wave=ctx.createPeriodicWave(new Float32Array(4),new Float32Array([0,.16,1,.1]))
        tone.setPeriodicWave(wave)
      })
      document.addEventListener('pitch',e=>{
        const hz=(e as CustomEvent<number>).detail
        if(hz)tone.frequency.value=hz
        else tone.stop()
      })
      document.addEventListener('check',()=>document.body.dataset.track=mic.stream.getTracks()[0]!.readyState)
      await ctx.resume()
      return mic.stream
    }
  })
  await page.setViewportSize({width:390,height:844})
  await page.goto('/?tools=0')
  const pitch=(hz:number)=>page.evaluate(detail=>document.dispatchEvent(new CustomEvent('pitch',{detail})),hz)
  const status=page.getByRole('status'), needle=page.locator('.needle')
  await page.getByText('开启麦克风').click()
  await expect(status).toContainText('偏低')
  await expect(needle).toHaveAttribute('style',/rotate\(-82deg\)/)
  await pitch(82.41)
  await expect(status).toHaveText('音准合适')
  await expect(page.getByLabel('6 弦 · E2')).toHaveClass(/tuned/)
  await pitch(84)
  await expect(status).toContainText('偏高')
  await expect(needle).toHaveAttribute('style',/rotate\([1-9]/)
  // A dominant second harmonic used to mislabel G3 and silence B3 and E4.
  await page.evaluate(()=>document.dispatchEvent(new Event('overtones')))
  for(const [hz,label] of [[196,'3 弦 · G3'],[246.94,'2 弦 · B3'],[329.63,'1 弦 · E4']] as const){
    await pitch(hz)
    await expect(page.getByLabel(label)).toHaveClass(/tuned.*selected/)
    await expect(status).toHaveText('音准合适')
  }
  await pitch(0)
  await expect(status).toContainText('请拨响')
  await expect(needle).toHaveAttribute('style',/rotate\(0deg\)/)
  await page.getByText('节拍器').click()
  await page.evaluate(()=>document.dispatchEvent(new Event('check')))
  await expect(page.locator('body')).toHaveAttribute('data-track','ended')
})

test('denial is explicit, does not retry or disable practice',async({page})=>{
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      document.body.dataset.calls=String(Number(document.body.dataset.calls || 0)+1)
      throw new DOMException('denied','NotAllowedError')
    }
  })
  await page.goto('/?practice=和弦练习')
  await page.getByLabel('显示设置').click()
  await page.getByText('音频诊断与校准').click()
  await expect(page.getByRole('status')).toHaveText('麦克风已关闭')
  expect(await page.locator('body').getAttribute('data-calls')).toBeNull()
  await page.getByText('开启麦克风').click()
  await expect(page.getByRole('status')).toContainText('权限被拒绝')
  await expect(page.locator('body')).toHaveAttribute('data-calls','1')
  await page.getByText('返回练习').click()
  await page.getByText('空弦练习').click()
  await expect(page.getByRole('status')).toContainText('82.41')
})

test('synthetic stream through worklet and WASM, loopback and cleanup',async({page},info)=>{
  const assets:string[]=[]
  page.on('response',r=>{
    if(r.ok() && /assets\/(capture-|analyze-|dsp_web_bg-)/.test(r.url()))
      assets.push(r.headers()['content-type']!)
  })
  await page.addInitScript(()=>{
    // Route scheduled clicks into a delayed virtual mic instead of hardware.
    const original=AudioContext.prototype.createMediaStreamSource
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext()
      const mic=ctx.createMediaStreamDestination()
      const track=mic.stream.getAudioTracks()[0]!
      document.addEventListener('tone',e=>{
        const osc=ctx.createOscillator(), gain=ctx.createGain()
        gain.gain.value=.35
        osc.frequency.value=(e as CustomEvent).detail
        osc.connect(gain).connect(mic)
        osc.start()
        osc.stop(ctx.currentTime+.35)
      })
      document.addEventListener('check',()=>document.body.dataset.track=track.readyState)
      return mic.stream
    }
    AudioContext.prototype.createMediaStreamSource=function(stream){
      const input=original.call(this,stream)
      const bus=this.createGain()
      input.connect(bus)
      const delay=this.createDelay()
      delay.delayTime.value=.09
      delay.connect(bus)
      const make=this.createBufferSource.bind(this)
      this.createBufferSource=()=>{
        const node=make()
        node.connect(delay)
        return node
      }
      return bus as unknown as MediaStreamAudioSourceNode
    }
  })
  await page.setViewportSize({width:1194,height:834})
  await page.goto('/?audio')
  await page.getByText('开启麦克风').click()
  await expect(page.getByRole('status')).toContainText('请拨响')
  expect(assets).toContain('text/javascript')
  const worklet=readdirSync('apps/web/dist/assets').find(f=>f.startsWith('capture-'))!
  const response=await page.request.get('/assets/'+worklet)
  expect(response.headers()['content-type']).toContain('javascript')
  expect(assets).toContain('application/wasm')
  for(const [hz,name] of [[82.41,'E2'],[329.63,'E4']] as const){
    await page.evaluate(f=>document.dispatchEvent(new CustomEvent('tone',{detail:f})),hz)
    await expect(page.locator('strong')).toHaveText(name)
    await page.waitForTimeout(450)
  }
  await page.screenshot({path:info.outputPath('audio.png')})
  await page.getByText('开始测量').click()
  await expect(page.locator('.value')).toHaveText('90 ms',{timeout:10000})
  await page.getByText('保存补偿').click()
  await expect(page.getByText('已保存到本机')).toBeVisible()
  await page.setViewportSize({width:390,height:844})
  await page.screenshot({path:info.outputPath('calibration.png'),fullPage:true})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
  await page.getByText('关闭麦克风').click()
  await page.evaluate(()=>document.dispatchEvent(new Event('check')))
  await expect(page.locator('body')).toHaveAttribute('data-track','ended')
})

test('native and Worker agree on the same PCM and a gap resets the detector',async({page})=>{
  const {execFileSync}=await import('node:child_process')
  const file=readdirSync('apps/web/dist/assets').find(f=>f.startsWith('analyze-'))!
  const pcm=Float32Array.from({length:512*112},(_,i)=>i<48000?0:.3*Math.sin(2*Math.PI*82.41*(i-48000)/48000))
  const native=execFileSync('cargo',['run','--quiet','-p','dsp','--example','reference'],{input:Buffer.from(pcm.buffer)})
  const [frame,hz]=native.toString().trim().split(' ').map(Number)
  await page.goto('/?audio')
  const events=await page.evaluate(async({file,signal})=>{
    const worker=new Worker('/assets/'+file,{type:'module'})
    const {port1,port2}=new MessageChannel()
    const found:{onsetFrame:number,hz:number}[]=[]
    let gap=false
    const done=new Promise<void>(resolve=>{
      worker.onmessage=({data})=>{
        if(data.ready)resolve()
        if(data.gap)gap=true
        for(const e of data.events || [])if(e.hz)found.push(e)
      }
    })
    worker.postMessage({port:port1,epoch:1,rate:48000},[port1])
    await done
    for(let i=0;i<signal.length+16384;i+=512){
      const pcm=new Float32Array(signal.slice(i,i+512))
      const block=pcm.length?pcm:new Float32Array(signal.slice(49000,49512))
      const ack=new Promise<void>(resolve=>port2.onmessage=()=>resolve())
      port2.postMessage({pcm:block,frame0:i+(i>=signal.length?512:0),epoch:1,sampleRate:48000,pending:0},[block.buffer])
      await ack
    }
    worker.terminate()
    return {found,gap}
  },{file,signal:Array.from(pcm)})
  expect(events.gap).toBe(true)
  expect(events.found).toHaveLength(1)
  expect(Math.abs(events.found[0]!.onsetFrame-frame!)).toBeLessThanOrEqual(384)
  expect(Math.abs(1200*Math.log2(events.found[0]!.hz/hz!))).toBeLessThanOrEqual(1)
})
