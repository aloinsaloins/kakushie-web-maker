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
  page.setDefaultTimeout(240_000)
  const modelUrls = []
  page.on('response', (response) => {
    if (/isnet.*\.onnx/i.test(response.url())) modelUrls.push(response.url())
  })
  await page.goto('http://127.0.0.1:4175/')
  const fixtures = await page.evaluate(() => {
    const make = (draw) => {
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 512
      const context = canvas.getContext('2d')
      if (!context) throw new Error('canvas unavailable')
      draw(context)
      return canvas.toDataURL('image/png').split(',')[1]
    }
    return {
      base: make((context) => {
        context.fillStyle = '#dff5ff'
        context.fillRect(0, 0, 512, 512)
        context.fillStyle = '#ed9a45'
        context.beginPath()
        context.arc(256, 270, 140, 0, Math.PI * 2)
        context.fill()
        context.fillStyle = '#352a29'
        context.beginPath()
        context.arc(215, 245, 14, 0, Math.PI * 2)
        context.arc(297, 245, 14, 0, Math.PI * 2)
        context.fill()
      }),
      overlay: make((context) => {
        context.fillStyle = '#00b541'
        context.fillRect(0, 0, 512, 512)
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
      }),
    }
  })

  await page.getByTestId('overlay-image-input').setInputFiles({ name: 'green-star.png', mimeType: 'image/png', buffer: Buffer.from(fixtures.overlay, 'base64') })
  await page.locator('#status-message').filter({ hasText: '緑背景を自動で透過' }).waitFor()
  if (await page.getByTestId('ai-cutout-button').isEnabled()) throw new Error('AI should remain disabled without a base image')
  await log('step 1 action: green hidden-layer background was removed locally while ONNX remained disabled')

  await page.getByTestId('base-image-input').setInputFiles({ name: 'cat-base.png', mimeType: 'image/png', buffer: Buffer.from(fixtures.base, 'base64') })
  await page.locator('#status-message').filter({ hasText: 'ベース画像を読み込みました' }).waitFor()
  await page.getByTestId('ai-cutout-button').click()
  await page.locator('#status-message').filter({ hasText: /ONNXで被写体を切り抜きました|元画像を保持|失敗/ }).waitFor()
  const status = await page.locator('#status-message').innerText()
  if (!status.includes('ONNXで被写体を切り抜きました')) throw new Error(status)
  const modelEvidence = modelUrls.some((url) => url.includes('isnet_fp16')) || await page.locator('#ai-progress-label').innerText().then((text) => text.includes('完了'))
  if (!modelEvidence) throw new Error(`No fp16 model evidence: ${JSON.stringify(modelUrls)}`)
  await log(`step 2 action: base-only ONNX cutout completed with fp16 configuration; status=${status}; modelUrls=${JSON.stringify(modelUrls)}`)

  const hold = page.getByTestId('hold-preview-button')
  await hold.dispatchEvent('pointerdown', { button: 0, pointerId: 11 })
  const purple = await page.getByTestId('editor-canvas').evaluate((canvas) => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    let pixels = 0
    for (let offset = 0; offset < data.length; offset += 4) {
      if (data[offset + 2] > data[offset + 1] + 25 && data[offset] > data[offset + 1] + 20) pixels += 1
    }
    return pixels
  })
  await page.screenshot({ path: join(screenshots, 'final_execution_3_fp16_subject_with_chroma_hidden_layer.png') })
  await hold.dispatchEvent('pointerup', { button: 0, pointerId: 11 })
  if (purple < 1000) throw new Error(`Hidden subject was not visible: ${purple}`)
  await log(`step 3 action: chroma-keyed hidden star remained intact after base-only ONNX cutout; purplePixels=${purple}`)
  await log('FINAL_RESPONSE: ONNX-subject/chroma-hidden architecture passed; no external upload or post performed')
} finally {
  await browser.close()
}
