import { chromium, firefox } from '@playwright/test'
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
    offset += length + 12
    if (type === 'IEND') break
  }
  return { colorType, chunks, bytes: bytes.length }
}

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
  const page = await browser.newPage({ viewport: { width: 1280, height: 1800 }, acceptDownloads: true })
  page.setDefaultTimeout(240_000)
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
        context.arc(256, 270, 135, 0, Math.PI * 2)
        context.fill()
        context.fillStyle = '#352a29'
        context.beginPath()
        context.arc(215, 245, 14, 0, Math.PI * 2)
        context.arc(297, 245, 14, 0, Math.PI * 2)
        context.fill()
      }),
      overlay: make((context) => {
        context.fillStyle = '#00a83b'
        context.fillRect(0, 0, 512, 512)
        context.fillStyle = '#7d35d8'
        context.beginPath()
        for (let point = 0; point < 10; point += 1) {
          const angle = -Math.PI / 2 + (point * Math.PI) / 5
          const radius = point % 2 === 0 ? 215 : 86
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
  await page.getByTestId('base-image-input').setInputFiles({ name: 'desired-base.png', mimeType: 'image/png', buffer: Buffer.from(fixtures.base, 'base64') })
  await page.locator('#status-message').filter({ hasText: 'ベース画像を読み込みました' }).waitFor()
  await page.getByTestId('overlay-image-input').setInputFiles({ name: 'desired-hidden-green-star.png', mimeType: 'image/png', buffer: Buffer.from(fixtures.overlay, 'base64') })
  await page.locator('#status-message').filter({ hasText: '隠しレイヤーを読み込みました' }).waitFor()
  const labels = await Promise.all([
    page.locator('#base-image-help').innerText(),
    page.locator('#overlay-image-help').innerText(),
  ])
  await page.screenshot({ path: join(screenshots, 'final_execution_1_both_files_selected.png') })
  await log(`step 1 action: selected both self-authored fixtures; labels=${JSON.stringify(labels)}`)

  await page.getByTestId('ai-cutout-button').click()
  await page.locator('#status-message').filter({ hasText: /背景除去が完了|AI処理は完了|失敗/ }).waitFor()
  const status = await page.locator('#status-message').innerText()
  if (status.includes('失敗')) throw new Error(status)
  await log(`step 2 action: one click completed the two-stage ONNX flow; status=${status}`)

  const canvas = page.getByTestId('editor-canvas')
  const countPurple = () => canvas.evaluate((element) => {
    const context = element.getContext('2d')
    const pixels = context.getImageData(0, 0, element.width, element.height).data
    let purple = 0
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (pixels[offset + 2] > pixels[offset + 1] + 25 && pixels[offset] > pixels[offset + 1] + 20) purple += 1
    }
    return purple
  })
  const concealedPurple = await countPurple()
  const hold = page.getByTestId('hold-preview-button')
  await hold.dispatchEvent('pointerdown', { button: 0, pointerId: 7 })
  const revealedPurple = await countPurple()
  await page.screenshot({ path: join(screenshots, 'final_execution_3_hold_reveals_hidden_layer.png') })
  await hold.dispatchEvent('pointerup', { button: 0, pointerId: 7 })
  if (revealedPurple <= concealedPurple) throw new Error(`Hidden layer did not reveal: ${concealedPurple} -> ${revealedPurple}`)
  await log(`step 3 action: hidden layer is concealed normally and visible while held; purplePixels=${concealedPurple}->${revealedPurple}`)

  await page.getByTestId('x-preview-button').click()
  await page.locator('#x-preview-grid:not([hidden])').waitFor()
  const alpha = await page.locator('#x-preview-light').evaluate((element) => {
    const data = element.getContext('2d').getImageData(0, 0, element.width, element.height).data
    let transparent = 0
    for (let offset = 3; offset < data.length; offset += 4) if (data[offset] === 0) transparent += 1
    return { transparent, total: data.length / 4 }
  })
  if (alpha.transparent === 0) throw new Error(`X preview has no transparent pixels: ${JSON.stringify(alpha)}`)
  await page.locator('#x-preview-grid').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(screenshots, 'final_execution_4_white_black_x_previews.png') })
  await log(`step 4 action: rendered white/black X previews with transparent pixels; alpha=${JSON.stringify(alpha)}`)

  await page.getByTestId('x-export-format').selectOption('png8')
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('x-save-button').click()
  const download = await downloadPromise
  const downloadPath = join(downloads, 'desired-flow-png8.png')
  await download.saveAs(downloadPath)
  const png = await inspectPng(downloadPath)
  if (png.colorType !== 3 || !png.chunks.includes('PLTE') || !png.chunks.includes('tRNS')) throw new Error(`Invalid PNG8: ${JSON.stringify(png)}`)
  await log(`step 5 action: saved and inspected PNG8; png=${JSON.stringify(png)}`)
  await log('FINAL_RESPONSE: desired two-image flow passed end to end; no upload or external post performed')
} finally {
  await browser?.close()
}
