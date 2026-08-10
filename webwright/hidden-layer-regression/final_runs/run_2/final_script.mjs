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
  page.setDefaultTimeout(180_000)
  await page.goto('http://127.0.0.1:4175/')
  const solidGreen = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas unavailable')
    context.fillStyle = '#00a83b'
    context.fillRect(0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.getByTestId('overlay-image-input').setInputFiles({
    name: 'self-authored-solid-green.png',
    mimeType: 'image/png',
    buffer: Buffer.from(solidGreen, 'base64'),
  })
  await page.locator('#status-message').getByText('隠しレイヤーを読み込みました').waitFor()
  await page.getByTestId('reveal-strength').fill('0')
  await page.screenshot({ path: join(screenshots, 'final_execution_1_original_overlay_visible.png') })
  await log('step 1 action: loaded a self-authored solid-green hidden layer and made it visible')

  await page.getByTestId('ai-cutout-button').click()
  await page.locator('#status-message').filter({ hasText: /元画像を保持|失敗/ }).waitFor()
  const status = await page.locator('#status-message').innerText()
  const stats = await page.getByTestId('editor-canvas').evaluate((canvas) => {
    const context = canvas.getContext('2d')
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let green = 0
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (pixels[offset + 1] > pixels[offset] + 25 && pixels[offset + 1] > pixels[offset + 2] + 25) green += 1
    }
    return { green, total: pixels.length / 4 }
  })
  await page.screenshot({ path: join(screenshots, 'final_execution_2_invalid_ai_result_preserves_overlay.png') })
  if (!status.includes('元画像を保持')) throw new Error(`Missing fallback warning: ${status}`)
  if (stats.green === 0) throw new Error(`Hidden layer disappeared: ${JSON.stringify(stats)}`)
  await log(`step 2 action: rejected unusable transparent AI output and retained original overlay; status=${status}; stats=${JSON.stringify(stats)}`)
  await log('FINAL_RESPONSE: hidden layer remained visible after invalid AI result; no upload or external post performed')
} finally {
  await browser.close()
}
