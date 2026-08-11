import { chromium, firefox } from '@playwright/test'
import { inflateSync } from 'node:zlib'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const runDir = dirname(fileURLToPath(import.meta.url))
const screenshots = join(runDir, 'screenshots')
const logPath = join(runDir, 'final_script_log.txt')
const today = new Date().toISOString().slice(0, 10)
const downloadPath = join(runDir, `kakushie-x-png8-${today}.png`)
await mkdir(screenshots, { recursive: true })
await writeFile(logPath, '')
const log = async (step, message) => writeFile(logPath, `step ${step} action: ${message}\n`, { flag: 'a' })

const inspectPng = (bytes) => {
  const chunks = []
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.subarray(offset + 4, offset + 8).toString('ascii')
    const data = bytes.subarray(offset + 8, offset + 8 + length)
    chunks.push({ type, data })
    offset += 12 + length
    if (type === 'IEND') break
  }
  const header = chunks.find(({ type }) => type === 'IHDR').data
  const width = header.readUInt32BE(0)
  const height = header.readUInt32BE(4)
  const colorType = header[9]
  const transparency = chunks.find(({ type }) => type === 'tRNS').data
  const raw = inflateSync(Buffer.concat(chunks.filter(({ type }) => type === 'IDAT').map(({ data }) => data)))
  let transparent = 0
  let opaque = 0
  for (let y = 0; y < height; y += 1) {
    const row = y * (width + 1)
    if (raw[row] !== 0) throw new Error(`Unexpected PNG filter at row ${y}: ${raw[row]}`)
    for (let x = 0; x < width; x += 1) {
      if (transparency[raw[row + x + 1]] === 0) transparent += 1
      else opaque += 1
    }
  }
  return { width, height, colorType, chunkNames: chunks.map(({ type }) => type), transparent, opaque }
}

let browser
try {
  try {
    browser = await firefox.launch({ headless: true })
    const probe = await browser.newPage()
    await probe.close()
  } catch (error) {
    await browser?.close()
    await log(0, `Firefox unavailable (${error instanceof Error ? error.message : String(error)}); used Chromium fallback`)
    browser = await chromium.launch({ headless: true })
  }

  const page = await browser.newPage({ viewport: { width: 1280, height: 1800 }, acceptDownloads: true })
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await page.getByTestId('load-sample-button').click()
  await page.locator('#status-message').filter({ hasText: 'サンプルを読み込みました' }).waitFor()
  const saveButton = page.getByTestId('save-png-button')
  await saveButton.scrollIntoViewIfNeeded()
  if (!(await saveButton.isEnabled()) || !(await saveButton.innerText()).includes('X向けPNG8')) {
    throw new Error('X向けPNG8保存ボタンが有効になりませんでした。')
  }
  await page.screenshot({ path: join(screenshots, 'final_execution_1_x_png8_save_ready.png') })
  await log(1, 'サンプル読み込み後、X向けPNG8保存ボタンが有効であることを確認')

  const downloadPromise = page.waitForEvent('download')
  await saveButton.click()
  const download = await downloadPromise
  const expectedName = `kakushie-x-png8-${today}.png`
  if (download.suggestedFilename() !== expectedName) throw new Error(`Unexpected filename: ${download.suggestedFilename()}`)
  await download.saveAs(downloadPath)
  await log(2, `保存ファイル名を確認: ${download.suggestedFilename()}`)

  const bytes = await readFile(downloadPath)
  const png = inspectPng(bytes)
  if (png.colorType !== 3 || !png.chunkNames.includes('PLTE') || !png.chunkNames.includes('tRNS')) {
    throw new Error(`Invalid PNG8: ${JSON.stringify(png)}`)
  }
  if (png.transparent === 0 || png.opaque === 0) throw new Error(`Invalid alpha distribution: ${JSON.stringify(png)}`)
  await log(3, `PNG8構造を確認: ${JSON.stringify(png)}`)

  const imageData = bytes.toString('base64')
  await page.setContent(`
    <style>
      body { margin: 0; padding: 56px; font-family: sans-serif; background: #ece9e2; }
      h1 { margin: 0 0 28px; font-size: 34px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
      figure { margin: 0; border-radius: 18px; overflow: hidden; box-shadow: 0 8px 30px #0002; }
      img { display: block; width: 100%; }
      .light { background: #fff; }
      .dark { background: #141519; }
      figcaption { padding: 16px; background: #fff; font-size: 22px; font-weight: 700; }
    </style>
    <h1>保存した同一PNG8の白／黒背景比較</h1>
    <div class="grid">
      <figure><div class="light"><img src="data:image/png;base64,${imageData}"></div><figcaption>白背景</figcaption></figure>
      <figure><div class="dark"><img src="data:image/png;base64,${imageData}"></div><figcaption>黒背景</figcaption></figure>
    </div>
  `)
  await page.locator('img').first().waitFor({ state: 'visible' })
  await page.screenshot({ path: join(screenshots, 'final_execution_2_white_black_difference.png') })
  await log(4, '同一PNG8を白背景と黒背景へ重ねた比較を表示し、見え方の差を記録')
  await log(5, `final datum: ${downloadPath}`)
} finally {
  await browser?.close()
}
