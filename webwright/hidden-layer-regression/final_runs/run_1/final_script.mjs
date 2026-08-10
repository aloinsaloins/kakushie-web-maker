import { chromium, firefox } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const runDir = dirname(fileURLToPath(import.meta.url))
const screenshots = join(runDir, 'screenshots')
const logPath = join(runDir, 'final_script_log.txt')
await mkdir(screenshots, { recursive: true })
await writeFile(logPath, '')
const log = async (line) => writeFile(logPath, `${line}\n`, { flag: 'a' })

let browser
try {
  try {
    browser = await firefox.launch({ headless: true })
    const probe = await browser.newPage()
    await probe.close()
  } catch (error) {
    await browser?.close()
    await log(`step 0 action: Firefox unavailable (${error instanceof Error ? error.message : String(error)}); used Chromium fallback`)
    browser = await chromium.launch({ headless: true })
  }
  const page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
  page.setDefaultTimeout(180_000)
  await page.goto('http://127.0.0.1:4175/')
  const overlayBase64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas unavailable')
    context.fillStyle = '#00a83b'
    context.fillRect(0, 0, 512, 512)
    context.fillStyle = '#7d35d8'
    context.beginPath()
    for (let point = 0; point < 10; point += 1) {
      const angle = -Math.PI / 2 + (point * Math.PI) / 5
      const radius = point % 2 === 0 ? 185 : 78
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
    name: 'self-authored-green-star.png',
    mimeType: 'image/png',
    buffer: Buffer.from(overlayBase64, 'base64'),
  })
  await page.locator('#status-message').getByText('隠しレイヤーを読み込みました').waitFor()
  await page.getByTestId('reveal-strength').fill('0')
  await page.screenshot({ path: join(screenshots, 'final_execution_1_overlay_before_ai.png') })
  await log('step 1 action: loaded self-authored green-background purple-star hidden layer and forced visible preview')

  await page.getByTestId('ai-cutout-button').click()
  await page.locator('#status-message').filter({ hasText: /完了|失敗/ }).waitFor()
  const status = await page.locator('#status-message').innerText()
  await page.screenshot({ path: join(screenshots, 'final_execution_2_overlay_after_ai.png') })
  const canvasStats = await page.getByTestId('editor-canvas').evaluate((canvas) => {
    const context = canvas.getContext('2d')
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let colored = 0
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (Math.max(pixels[offset], pixels[offset + 1], pixels[offset + 2]) - Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]) > 25) colored += 1
    }
    return { colored, total: pixels.length / 4 }
  })
  await log(`step 2 action: ran current overlay AI removal; status=${status}; canvasStats=${JSON.stringify(canvasStats)}`)
  await log('FINAL_RESPONSE: regression baseline captured without upload or external post')
} finally {
  await browser?.close()
}
