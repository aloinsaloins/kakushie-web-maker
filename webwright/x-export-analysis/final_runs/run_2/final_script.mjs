import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const runDir = dirname(fileURLToPath(import.meta.url))
const screenshots = join(runDir, 'screenshots')
const downloads = join(runDir, 'downloads')
const logPath = join(runDir, 'final_script_log.txt')
await mkdir(screenshots, { recursive: true })
await mkdir(downloads, { recursive: true })
await writeFile(logPath, '')
const log = async (line) => writeFile(logPath, `${line}\n`, { flag: 'a' })

const inspectPng = async (path) => {
  const bytes = await readFile(path)
  const chunks = []
  let offset = 8
  let colorType = -1
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.subarray(offset + 4, offset + 8).toString('ascii')
    chunks.push(type)
    if (type === 'IHDR') colorType = bytes[offset + 17]
    offset += 12 + length
    if (type === 'IEND') break
  }
  return { chunks: chunks.join(','), colorType, size: bytes.length }
}

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1600 }, acceptDownloads: true })
  page.setDefaultTimeout(30_000)
  await page.goto('http://127.0.0.1:4175/')
  await page.getByTestId('load-sample-button').click()
  await page.getByText('サンプルを読み込みました。ボタンを押して翼を確認できます').waitFor()
  await page.getByTestId('x-preview-button').click()
  await page.locator('#x-preview-grid:not([hidden])').waitFor()
  await page.locator('#x-preview-grid').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(screenshots, 'final_execution_1_white_black_preview.png'), fullPage: true })

  const alpha = await page.locator('#x-preview-light').evaluate((canvas) => {
    const context = canvas.getContext('2d')
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data
    let transparent = 0
    let opaque = 0
    let min = 255
    for (let index = 3; index < data.length; index += 4) {
      min = Math.min(min, data[index])
      if (data[index] === 0) transparent += 1
      if (data[index] === 255) opaque += 1
    }
    return { min, transparent, opaque, pixels: data.length / 4 }
  })
  await log(`step 1 action: loaded bundled base + hidden-layer sample and rendered white/black previews; alpha=${JSON.stringify(alpha)}`)

  const format = page.getByTestId('x-export-format')
  const save = page.getByTestId('x-save-button')
  await format.selectOption('png8')
  let downloadPromise = page.waitForEvent('download')
  await save.click()
  let download = await downloadPromise
  const png8Path = join(downloads, 'local-x-png8.png')
  await download.saveAs(png8Path)
  const png8 = await inspectPng(png8Path)
  await log(`step 2 action: saved PNG8; inspection=${JSON.stringify(png8)}`)

  await format.selectOption('rgba')
  downloadPromise = page.waitForEvent('download')
  await save.click()
  download = await downloadPromise
  const rgbaPath = join(downloads, 'local-x-rgba.png')
  await download.saveAs(rgbaPath)
  const rgba = await inspectPng(rgbaPath)
  await log(`step 3 action: saved RGBA; inspection=${JSON.stringify(rgba)}`)

  if (alpha.transparent <= 0 || alpha.opaque <= 0) throw new Error('Expected both transparent and opaque pixels')
  if (png8.colorType !== 3 || !png8.chunks.includes('PLTE') || !png8.chunks.includes('tRNS')) {
    throw new Error(`PNG8 validation failed: ${JSON.stringify(png8)}`)
  }
  if (rgba.colorType !== 6) throw new Error(`RGBA validation failed: ${JSON.stringify(rgba)}`)
  await log('FINAL_RESPONSE: local X-effect preview and both downloads verified; no upload or external post performed')
} finally {
  await browser.close()
}
