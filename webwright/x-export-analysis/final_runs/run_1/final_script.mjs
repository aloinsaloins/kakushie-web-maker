import { chromium, firefox } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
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
try {
  try {
    browser = await firefox.launch({ headless: true })
    page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
  } catch (error) {
    await browser?.close()
    await log(`step 0 action: Firefox unavailable (${error instanceof Error ? error.message : String(error)}); used Chromium fallback`)
    browser = await chromium.launch({ headless: true })
    page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
  }

  page.setDefaultTimeout(60_000)
  await page.goto('https://kakushie-maker.netlify.app/')
  await page.locator('input[type=file]').setInputFiles(join(rootDir, 'webwright/x-export-analysis/fixtures/controlled-quadrants.png'))
  await page.getByRole('button', { name: '全面を「隠す」にリセット' }).click()
  await page.getByRole('button', { name: 'タップ前に見せる' }).click()
  await page.locator('input[type=range]').first().fill('200')

  const overlay = page.locator('canvas.stage__overlay')
  await overlay.scrollIntoViewIfNeeded()
  const box = await overlay.boundingBox()
  if (!box) throw new Error('Mask canvas is not visible')
  for (let x = box.x + 12; x <= box.x + box.width / 2 - 8; x += 28) {
    await page.mouse.move(x, box.y + 12)
    await page.mouse.down()
    await page.mouse.move(x, box.y + box.height - 12, { steps: 24 })
    await page.mouse.up()
  }
  await page.screenshot({ path: join(screenshots, 'final_execution_1_half_mask_painted.png') })
  await log('step 1 action: uploaded self-authored quadrant PNG; reset to hidden; painted the left half with the public reveal brush')

  const format = page.locator('select').nth(2)
  const downloadButton = page.getByRole('button', { name: 'PNGでダウンロード' })

  await format.selectOption('png8')
  const png8Promise = page.waitForEvent('download')
  await downloadButton.click()
  const png8Download = await png8Promise
  const png8Path = join(downloads, 'reference-png8.png')
  await png8Download.saveAs(png8Path)
  await log(`step 2 action: downloaded public PNG8 output as ${png8Download.suggestedFilename()}`)

  await format.selectOption('rgba')
  const rgbaPromise = page.waitForEvent('download')
  await downloadButton.click()
  const rgbaDownload = await rgbaPromise
  const rgbaPath = join(downloads, 'reference-rgba.png')
  await rgbaDownload.saveAs(rgbaPath)
  await log(`step 3 action: downloaded public RGBA output as ${rgbaDownload.suggestedFilename()}`)

  await downloadButton.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(screenshots, 'final_execution_2_export_controls.png') })
  await log('FINAL_RESPONSE: controlled public export completed without external posting; files=reference-png8.png,reference-rgba.png')
} finally {
  await browser?.close()
}
