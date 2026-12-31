import {expect,test,type Page} from '@playwright/test'

async function virtualMic(page:Page,playAlong=false){
  await page.addInitScript(playAlong=>{
    if(playAlong){
      const rate=new AudioContext().sampleRate
      localStorage.setItem(JSON.stringify(['audio:v1','模拟耳机',rate,'manual']),JSON.stringify({offset:90}))
    }
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext(), mic=ctx.createMediaStreamDestination()
      document.addEventListener('check',()=>document.body.dataset.state=mic.stream.getTracks()[0]!.readyState)
      return mic.stream
    }
    // Generate the test signal on the capture clock, without a second stream resampler.
    AudioContext.prototype.createMediaStreamSource=function(){
      const ctx=this, mic=ctx.createGain()
      const silence=ctx.createConstantSource()
      silence.offset.value=0
      silence.connect(mic)
      silence.start()
      function pluck(hz:number,time:number){
        const tone=ctx.createOscillator(), gain=ctx.createGain()
        tone.frequency.value=hz
        gain.gain.setValueAtTime(.3,time)
        tone.connect(gain).connect(mic)
        tone.start(time)
        gain.gain.exponentialRampToValueAtTime(.001,time+.25)
        tone.stop(time+.26)
      }
      document.addEventListener('pluck',e=>pluck((e as CustomEvent).detail,ctx.currentTime))
      if(playAlong){
        // After the four count-in clicks, emulate delayed open strings on the same clock.
        const buffer=ctx.createBufferSource.bind(ctx)
        let beat=-4
        ctx.createBufferSource=()=>{
          const node=buffer(),start=node.start.bind(node)
          node.start=(time=0)=>{
            const hz=[82.41,110,146.83,196][beat++]
            if(hz) pluck(hz,time+.125)
            start(time)
          }
          return node
        }
      }
      return mic as unknown as MediaStreamAudioSourceNode
    }
  },playAlong)
}
test('calibrated tempo scores four scheduled synthetic pitches after count-in',async({page},info)=>{
  await virtualMic(page,true)
  await page.goto('/?practice')
  await page.getByLabel('速度与循环').click()
  await page.getByLabel('结束小节').selectOption('1')
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'跟练',exact:true}).click()
  await page.getByText('节拍跟练').click()
  await page.getByLabel('耳机节拍器').check()
  await page.getByRole('combobox',{name:'延迟'}).selectOption({index:1})
  await page.getByText('开启麦克风跟练').click()
  await expect(page.getByRole('status')).toContainText('已补偿 90 ms')
  await expect(page.locator('article')).toContainText('准时 4',{timeout:12000})
  await expect(page.locator('article')).toContainText(/节奏偏差中位数 3[4-7] ms/)
  await page.locator('article').screenshot({path:info.outputPath('calibrated.png')})
})
test('wait mode advances on a fresh pitch, retries and releases the mic',async({page},info)=>{
  await virtualMic(page)
  await page.setViewportSize({width:390,height:844})
  await page.goto('/?practice=和弦练习')
  await page.getByRole('button',{name:'空弦练习'}).click()
  await page.getByLabel('显示设置').click()
  await page.getByRole('button',{name:/单音跟练/}).click()
  await page.getByText('开启麦克风跟练').click()
  const status=page.getByRole('status')
  await expect(status).toContainText('请弹 E2')
  const pluck=(detail:number)=>page.evaluate(detail=>document.dispatchEvent(new CustomEvent('pluck',{detail})),detail)
  await pluck(164.81)
  await expect(status).toContainText('偏高')
  await expect(status).toContainText('请弹 E2')
  await page.waitForTimeout(400)
  await pluck(82.41)
  await expect(status).toContainText('请弹 A2')
  await expect(page.locator('.guitar .string[aria-pressed=true]')).toHaveAttribute('aria-label','5 弦 A2')
  await expect(page.locator('.paper [aria-current]')).toHaveAttribute('data-bar','1')
  await expect(page.locator('.paper em.hit')).toHaveCount(1)
  await page.screenshot({path:info.outputPath('wait.png'),fullPage:true})
  await page.getByText('跳过此音').click()
  await expect(status).toContainText('请弹 D3')
  await page.getByText('暂停跟练').click()
  await page.getByText('继续跟练').click()
  await expect(status).toContainText('请弹 D3')
  await page.getByText('结束跟练').click()
  await expect(page.locator('article')).toContainText('尝试 2 次')
  await expect(page.locator('article')).toContainText('跳过 1 次')
  await page.evaluate(()=>document.dispatchEvent(new Event('check')))
  await expect(page.locator('body')).toHaveAttribute('data-state','ended')
  await page.getByRole('button',{name:/重练第 1 小节/}).click()
  await page.getByLabel('速度与循环').click()
  await expect(page.getByLabel('结束小节')).toHaveValue('1')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
})
test('finger practice keeps hand, string and TAB on one target in the main view',async({page},info)=>{
  await virtualMic(page)
  await page.setViewportSize({width:1194,height:834})
  await page.goto('/?practice=和弦练习')
  await page.getByRole('button',{name:'指法示范'}).click()
  await page.getByRole('button',{name:'跟练',exact:true}).click()
  await page.getByText('开启麦克风跟练').click()
  await expect(page.locator('.live')).toContainText('请弹 F2')
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('pluck',{detail:87.31})))
  await expect(page.locator('.live')).toContainText('请弹 B2')
  await expect(page.locator('.hand')).toHaveAttribute('aria-label','2 指按 5 弦 2 品')
  await expect(page.locator('.string[aria-pressed=true]')).toHaveAttribute('aria-label','5 弦 A2')
  await expect(page.locator('.paper [aria-current]')).toHaveAttribute('aria-label','第 2 拍，第 5 弦')
  await expect(page.locator('.hand span[data-index="1"]')).toBeVisible()
  await expect(page.locator('.live')).toBeInViewport({ratio:.99})
  await page.screenshot({path:info.outputPath('finger-follow.png')})
  await page.getByText('结束跟练').click()
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'和弦练习'}).click()
  await expect(page.locator('nav.chords')).toBeVisible()
  expect(new URL(page.url()).searchParams.get('practice')).toBe('和弦练习')
})
test('tempo mode drains two rounds, shows misses for silence and supports retry',async({page},info)=>{
  await virtualMic(page)
  await page.goto('/?practice')
  await page.getByLabel('速度与循环').click()
  await page.getByLabel('结束小节').selectOption('1')
  await page.getByText('1.5×',{exact:true}).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'跟练',exact:true}).click()
  await page.getByText('节拍跟练').click()
  await page.getByLabel('轮数').selectOption('2')
  await page.getByText('开启麦克风跟练').click()
  await expect(page.getByRole('status')).toContainText('预备')
  await expect(page.locator('article')).toContainText('全部轮次',{timeout:12000})
  await expect(page.locator('article')).toContainText('漏弹 8')
  await expect(page.locator('.group')).toHaveCount(3)
  await page.screenshot({path:info.outputPath('report.png'),fullPage:true})
})
test('song rhythm scores a chord onset once without grading the pitch',async({page})=>{
  await virtualMic(page,true)
  await page.goto('/?library')
  await page.locator('input[type=file]').setInputFiles('packages/gp-adapter/tests/study.gp5')
  await page.getByText('保存并练习').click()
  await page.getByLabel('速度与循环').click()
  await page.getByLabel('结束小节').selectOption('2')
  await page.getByLabel('起始小节').selectOption('2')
  await page.keyboard.press('Escape')
  await page.getByText('节奏练习',{exact:true}).click()
  await page.getByRole('button',{name:'跟练',exact:true}).click()
  await page.getByLabel('耳机节拍器').check()
  await page.getByRole('combobox',{name:'延迟'}).selectOption({index:1})
  await page.getByText('开启麦克风跟练').click()
  await expect(page.locator('article')).toContainText('准时 1',{timeout:12000})
  await expect(page.locator('article')).not.toContainText('音高达标率')
  await expect(page.locator('article')).toContainText('额外拨弦 3 次')
})

test('GP5 display-only bar disables scoring and denial preserves preview',async({page})=>{
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}
  })
  await page.goto('/?library')
  await page.locator('input[type=file]').setInputFiles('packages/gp-adapter/tests/study.gp5')
  await page.getByText('保存并练习').click()
  await page.getByLabel('速度与循环').click()
  await page.getByLabel('结束小节').selectOption('2')
  await page.getByLabel('起始小节').selectOption('2')
  await page.keyboard.press('Escape')
  const follow=page.getByRole('button',{name:'跟练',exact:true})
  await follow.click()
  const start=page.getByText('开启麦克风跟练')
  await expect(start).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.getByLabel('速度与循环').click()
  await page.getByText('全曲').click()
  await page.keyboard.press('Escape')
  await follow.click()
  await start.click()
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('权限被拒绝')
  await page.keyboard.press('Escape')
  await page.getByLabel('循环示范').click()
  await expect(page.getByLabel('暂停示范')).toBeVisible()
})
