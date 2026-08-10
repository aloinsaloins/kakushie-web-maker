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
  const inputs = await page.locator('input[type=file]').count()
  if (inputs !== 1 || await page.getByTestId('overlay-image-input').count() !== 0) throw new Error(`Expected one file input, found ${inputs}`)
  await log('step 1 action: confirmed one completed-image input and no hidden-layer input')

  await page.getByTestId('load-sample-button').click()
  await page.locator('#status-message').filter({ hasText: 'サンプルを読み込みました' }).waitFor()
  await page.screenshot({ path: join(screenshots, 'final_execution_2_subject_only_before_hold.png') })
  await log('step 2 action: loaded self-contained sample foreground mask; subject-only view visible')

  const canvas = page.getByTestId('editor-canvas')
  const greenCount = () => canvas.evaluate((element) => {
    const data = element.getContext('2d').getImageData(0, 0, element.width, element.height).data
    let green = 0
    for (let offset = 0; offset < data.length; offset += 4) if (data[offset + 1] > data[offset] + 15 && data[offset + 1] > data[offset + 2] + 15) green += 1
    return green
  })
  const before = await greenCount()
  const hold = page.getByTestId('hold-preview-button')
  await hold.dispatchEvent('pointerdown', { button: 0, pointerId: 13 })
  const during = await greenCount()
  await page.screenshot({ path: join(screenshots, 'final_execution_3_complete_image_while_held.png') })
  await hold.dispatchEvent('pointerup', { button: 0, pointerId: 13 })
  const after = await greenCount()
  if (during <= before || after !== before) throw new Error(`Hold flow failed: ${before}->${during}->${after}`)
  await log(`step 3 action: hold switched subject-only to complete image and restored it on release; greenPixels=${before}->${during}->${after}`)

  await page.getByTestId('x-preview-button').click()
  await page.locator('#x-preview-grid:not([hidden])').waitFor()
  const transparent = await page.locator('#x-preview-light').evaluate((element) => {
    const data = element.getContext('2d').getImageData(0, 0, element.width, element.height).data
    let count = 0
    for (let offset = 3; offset < data.length; offset += 4) if (data[offset] === 0) count += 1
    return count
  })
  if (transparent === 0) throw new Error('Expected transparent background pixels')
  await page.locator('#x-preview-grid').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(screenshots, 'final_execution_4_single_image_x_previews.png') })
  await log(`step 4 action: X white/black previews rendered from inverse ONNX foreground mask; transparentPixels=${transparent}`)
  await log('FINAL_RESPONSE: single-image ONNX mask flow passed; no external upload or post performed')
} finally {
  await browser.close()
}
