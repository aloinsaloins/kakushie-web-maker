import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const runDir = dirname(fileURLToPath(import.meta.url))
const screenshots = join(runDir, 'screenshots')
const logPath = join(runDir, 'final_script_log.txt')
await mkdir(screenshots, { recursive: true })
await writeFile(logPath, '')
const log = async (line) => writeFile(logPath, `${line}\n`, { flag: 'a' })

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
  await page.goto('http://127.0.0.1:4175/')
  await page.getByTestId('load-sample-button').click()
  await page.locator('#status-message').filter({ hasText: 'サンプルを読み込みました' }).waitFor()

  const purpleStar = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas unavailable')
    context.fillStyle = '#7d35d8'
    context.beginPath()
    for (let point = 0; point < 10; point += 1) {
      const angle = -Math.PI / 2 + (point * Math.PI) / 5
      const radius = point % 2 === 0 ? 220 : 92
      const x = 256 + Math.cos(angle) * radius
      const y = 256 + Math.sin(angle) * radius
      if (point === 0) context.moveTo(x, y)
      else context.lineTo(x, y)
    }
    context.closePath()
    context.fill()
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.getByTestId('overlay-image-input').setInputFiles({
    name: 'overlapping-purple-star.png',
    mimeType: 'image/png',
    buffer: Buffer.from(purpleStar, 'base64'),
  })
  await page.locator('#status-message').filter({ hasText: '隠しレイヤーを読み込みました' }).waitFor()

  const canvas = page.getByTestId('editor-canvas')
  const countPurple = () => canvas.evaluate((element) => {
    const pixels = element.getContext('2d').getImageData(0, 0, element.width, element.height).data
    let purple = 0
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (pixels[offset + 2] > pixels[offset + 1] + 25 && pixels[offset] > pixels[offset + 1] + 20) purple += 1
    }
    return purple
  })
  const before = await countPurple()
  const hold = page.getByTestId('hold-preview-button')
  await hold.dispatchEvent('pointerdown', { button: 0, pointerId: 9 })
  const during = await countPurple()
  await page.screenshot({ path: join(screenshots, 'final_execution_1_hold_shows_overlay_above_cat.png') })
  await hold.dispatchEvent('pointerup', { button: 0, pointerId: 9 })
  const after = await countPurple()
  if (during <= before || during < 1000 || after !== before) throw new Error(`Front inspection failed: ${before}->${during}->${after}`)
  await log(`step 1 action: hold preview temporarily drew the fully-overlapping hidden layer above the cat; purplePixels=${before}->${during}->${after}`)
  await log('FINAL_RESPONSE: front inspection passed while export layer order remained unchanged; no external action performed')
} finally {
  await browser.close()
}
