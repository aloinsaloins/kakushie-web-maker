import { chromium, firefox } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const runDir = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(runDir, '../../../..')
const screenshots = join(runDir, 'screenshots')
const downloads = join(runDir, 'downloads')
const logPath = join(runDir, 'final_script_log.txt')
await mkdir(screenshots, { recursive: true })
await mkdir(downloads, { recursive: true })
await writeFile(logPath, '')
const log = async (line) => writeFile(logPath, `${line}\n`, { flag: 'a' })

let browser
let page
let engine = 'firefox'
try {
  try {
    browser = await firefox.launch({ headless: true })
    page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
  } catch (error) {
    await browser?.close()
    engine = 'chromium'
    await log(`step 0 action: Firefox unavailable (${error instanceof Error ? error.message : String(error)}); used installed Chromium fallback`)
    browser = await chromium.launch({ headless: true })
    page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
  }

  page.setDefaultTimeout(240_000)
  await page.goto('http://127.0.0.1:4182')
  await page.getByTestId('base-image-input').setInputFiles(join(rootDir, 'public/test-images/onnx-test-cat.png'))
  await page.locator('#status-message').getByText(/AI切り抜きを利用できます/).waitFor()
  await page.getByTestId('overlay-image-input').setInputFiles(join(rootDir, 'public/test-images/hidden-wings-layer.png'))
  await page.locator('#status-message').getByText(/隠しレイヤーを読み込みました/).waitFor()
  await page.screenshot({ path: join(screenshots, 'final_execution_1_generated_files_loaded.png') })
  await log('step 1 action: loaded generated cat base and transparent wing layer from project files')

  await page.getByTestId('ai-cutout-button').click()
  await page.locator('#status-message').getByText(/AI切り抜きが完了しました/).waitFor()
  const progress = await page.getByTestId('ai-progress').getAttribute('value')
  const canvasSize = await page.getByTestId('editor-canvas').evaluate(canvas => ({ width: canvas.width, height: canvas.height }))
  await page.screenshot({ path: join(screenshots, 'final_execution_2_onnx_cutout_complete.png') })
  await log(`step 2 action: real ONNX cutout completed; progress=${progress}; canvas=${canvasSize.width}x${canvasSize.height}`)

  await page.getByTestId('layer-size').fill('100')
  await page.getByTestId('layer-opacity').fill('88')
  const hold = page.getByTestId('hold-preview-button')
  await hold.dispatchEvent('pointerdown', { pointerId: 7, button: 0 })
  await page.screenshot({ path: join(screenshots, 'final_execution_3_cat_with_hidden_wings.png') })
  await log(`step 3 action: held reveal preview with generated assets; aria-pressed=${await hold.getAttribute('aria-pressed')}; size=100%; opacity=88%`)
  await hold.dispatchEvent('pointerup', { pointerId: 7, button: 0 })

  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('save-png-button').click()
  const download = await downloadPromise
  const downloadPath = join(downloads, 'generated-cat-with-wings.png')
  await download.saveAs(downloadPath)
  const bytes = await readFile(downloadPath)
  const signature = bytes.subarray(1, 4).toString('ascii')
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  if (signature !== 'PNG' || bytes.length < 100_000) throw new Error('Downloaded PNG is invalid or unexpectedly small')
  await page.screenshot({ path: join(screenshots, 'final_execution_4_png_saved.png') })
  await log(`step 4 action: downloaded PNG; bytes=${bytes.length}; dimensions=${width}x${height}; filename=${download.suggestedFilename()}`)
  await log(`FINAL_RESPONSE: generated asset pair works end-to-end in ${engine}; ONNX=100%; output=${width}x${height} PNG (${bytes.length} bytes)`)
} finally {
  await browser?.close()
}
