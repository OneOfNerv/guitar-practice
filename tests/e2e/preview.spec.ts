import { expect, test } from '@playwright/test'

test('open string selection survives viewport changes without audio input', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.body.dataset.mic = 'requested'
      throw new Error('unexpected microphone request')
    }
  })
  await page.setViewportSize({ width: 1194, height: 834 })
  await page.goto('/')
  await page.getByRole('button', { name: '空弦练习' }).click()
  await expect(page.getByRole('status')).toContainText('82.41')
  await page.screenshot({ path: info.outputPath('open-landscape.png') })
  await page.getByRole('navigation').getByRole('button', { name: '1 弦 E4' }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('status')).toContainText('329.63')
  await expect(page.locator('.string').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('navigation')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: info.outputPath('open-portrait.png') })
  await page.locator('.string').nth(4).click()
  await expect(page.getByRole('status')).toContainText('110.00')
  await expect(page.locator('button[aria-pressed=true]')).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  expect(await page.locator('body').getAttribute('data-mic')).toBeNull()
  expect(errors).toEqual([])
})

test('tab keeps repeated notes distinct and mirrors only the instrument', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '空弦练习' }).click()
  await page.getByRole('button', { name: '第 7 拍，第 2 弦' }).click()
  await expect(page.getByRole('status')).toContainText('246.94')
  await page.getByRole('button', { name: '下一拍' }).click()
  await expect(page.locator('[aria-current=step]')).toHaveAttribute('aria-label', '第 8 拍，第 3 弦')
  await page.getByRole('button', { name: '显示设置' }).click()
  await page.getByLabel('左手镜像').check()
  await page.getByLabel('显示弦名').uncheck()
  await page.keyboard.press('Escape')
  await expect(page.locator('.guitar')).toHaveClass(/mirror/)
  await expect(page.locator('.string span')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('196.00')
  await page.getByRole('button', { name: '下一拍' }).click()
  await expect(page.getByRole('status')).toContainText('82.41')
})

test('finger demo follows the score and pauses on seek', async ({ page }, info) => {
  await page.setViewportSize({width:1194,height:834})
  await page.goto('/')
  await page.getByRole('button',{name:'指法示范'}).click()
  await expect(page.locator('.hand canvas')).toBeVisible()
  await expect(page.getByRole('status')).toContainText('87.31')
  await page.waitForFunction(() => document.querySelector('canvas')?.width === 1080)
  await expect(page.locator('.hand span:visible')).toHaveCount(1)
  await expect(page.locator('.hand span:visible')).toHaveCSS('opacity', '1')
  await page.screenshot({path:info.outputPath('single-landscape.png')})
  await page.getByRole('button',{name:'循环示范'}).click()
  await expect(page.locator('.hand span:visible')).toHaveText(['2'])
  await page.getByRole('button',{name:'第 4 拍，第 3 弦'}).click()
  await expect(page.getByRole('button',{name:'循环示范'})).toBeVisible()
  await expect(page.locator('.hand span:visible')).toHaveText(['4'])
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(450)
  await page.screenshot({path:info.outputPath('single-portrait.png')})
  await page.getByRole('button',{name:'空弦练习'}).click()
  await expect(page.locator('.hand')).toHaveCount(0)
})


test('chord playback, shared fingers, sound and loop', async ({page},info) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function(...args: Parameters<typeof start>) {
      if (this.loop && this.buffer) {
        const pcm = this.buffer.getChannelData(0)
        const rate = this.buffer.sampleRate
        const energy = Array.from({length:16}, (_,i) => {
          const offset = Math.round(i*.75*rate)
          return pcm.slice(offset,offset+rate/4).reduce((sum,x)=>sum+x*x,0)/rate
        })
        document.body.dataset.render = JSON.stringify({energy, seconds:this.buffer.duration})
      }
      return start.apply(this,args)
    }
  })
  await page.setViewportSize({width:1194,height:834})
  await page.goto('/')
  await page.waitForFunction(() => document.querySelector('canvas')?.width === 1080)
  const pads = page.locator('.hand span:visible')
  await expect(pads).toHaveCount(3)
  const anchor = await pads.nth(1).boundingBox()
  await page.screenshot({path:info.outputPath('landscape.png')})
  await page.getByRole('button',{name:'Am',exact:true}).click()
  await expect(page.getByRole('status')).toContainText('Am')
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(350)
  await page.screenshot({path:info.outputPath('portrait.png')})
  await page.setViewportSize({width:1194,height:834})
  expect(await pads.nth(1).boundingBox()).toEqual(anchor)
  await page.getByRole('button',{name:'G6',exact:true}).click()
  await page.getByRole('button',{name:'上一拍'}).click()
  await page.getByRole('button',{name:'循环示范'}).click()
  await expect(page.getByRole('status')).toContainText('G6')
  await expect(pads).toHaveCount(2)
  const audio = JSON.parse((await page.locator('body').getAttribute('data-render'))!)
  expect(audio.seconds).toBeCloseTo(12)
  expect(Math.min(...audio.energy)).toBeGreaterThan(.00001)
  await expect(page.getByRole('status')).toContainText('第 1 小节',{timeout:5500})
  await page.getByRole('button',{name:'暂停示范'}).click()
  await expect(pads).toHaveCount(3)
})
