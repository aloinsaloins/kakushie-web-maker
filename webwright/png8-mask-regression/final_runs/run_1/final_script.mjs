import { chromium } from '@playwright/test'
import { inflateSync } from 'node:zlib'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

const runDir = dirname(new URL(import.meta.url).pathname.slice(1))
const workspace = resolve(runDir, '..', '..', '..', '..')
const screenshots = join(runDir, 'screenshots')
const logPath = join(runDir, 'final_script_log.txt')
const outputPath = join(runDir, 'kakushie-x-png8-fixed.png')
const baseUrl = process.env.WEBWRIGHT_BASE_URL ?? 'http://127.0.0.1:4190'

await mkdir(screenshots, { recursive: true })
const log = async (line) => {
  await writeFile(logPath, `${line}\n`, { flag: 'a' })
  console.log(line)
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
await page.goto(baseUrl, { waitUntil: 'networkidle' })
await page.locator('#base-image-input').setInputFiles(join(workspace, 'public/test-images/onnx-hidden-rabbit.png'))
await page.locator('#ai-cutout-button').click()
await page.locator('#status-message').filter({ hasText: 'ONNXで被写体マスクを作成しました' }).waitFor({ timeout: 180_000 })
const previewPixel = await page.locator('#editor-canvas').evaluate((canvas) => {
  const c = /** @type {HTMLCanvasElement} */ (canvas)
  return Array.from(c.getContext('2d').getImageData(c.width / 2, c.height * 0.65, 1, 1).data)
})
await page.screenshot({ path: join(screenshots, 'final_execution_1_colored_subject_preview.png') })
await log(`step 1 action: ONNX切り抜き後の通常プレビュー中央画素=${JSON.stringify(previewPixel)}`)

const downloadPromise = page.waitForEvent('download')
await page.locator('#save-png-button').click()
const download = await downloadPromise
await download.saveAs(outputPath)

const png = await readFile(outputPath)
let offset = 8
const chunks = []
let idat = Buffer.alloc(0)
let width = 0
let height = 0
let colorType = -1
while (offset + 12 <= png.length) {
  const length = png.readUInt32BE(offset)
  const type = png.toString('ascii', offset + 4, offset + 8)
  const data = png.subarray(offset + 8, offset + 8 + length)
  chunks.push(type)
  if (type === 'IHDR') {
    width = data.readUInt32BE(0)
    height = data.readUInt32BE(4)
    colorType = data[9]
  }
  if (type === 'IDAT') idat = Buffer.concat([idat, data])
  offset += 12 + length
  if (type === 'IEND') break
}
const rows = inflateSync(idat)
const paletteCounts = new Map()
for (let y = 0; y < height; y += 1) {
  const start = y * (width + 1) + 1
  for (let x = 0; x < width; x += 1) {
    const index = rows[start + x]
    paletteCounts.set(index, (paletteCounts.get(index) ?? 0) + 1)
  }
}
const coloredPixels = [...paletteCounts].reduce(
  (sum, [index, count]) => sum + (index !== 0 && index !== 224 ? count : 0),
  0,
)
await log(`step 2 action: 保存PNG8の有色被写体画素=${coloredPixels}, 使用パレット色数=${paletteCounts.size}`)
await log(`step 3 action: PNG構造 colorType=${colorType}, chunks=${chunks.join(',')}`)
if (colorType !== 3 || !chunks.includes('PLTE') || !chunks.includes('tRNS') || coloredPixels === 0) {
  throw new Error('PNG8 validation failed')
}

const dataUrl = `data:image/png;base64,${png.toString('base64')}`
await page.setContent(`<!doctype html><style>
  body{margin:0;padding:40px;background:#eee;font-family:sans-serif}h1{font-size:24px}
  main{display:flex;gap:24px}.panel{width:560px;padding:16px;background:white;border-radius:16px}
  .stage{width:528px;height:528px;background:#fff}.dark{background:#141519}
  img{width:100%;height:100%;object-fit:contain}
</style><h1>修正後の同一PNG8：白／黒背景比較</h1><main>
  <section class="panel"><h2>白背景</h2><div class="stage"><img src="${dataUrl}"></div></section>
  <section class="panel"><h2>黒背景</h2><div class="stage dark"><img src="${dataUrl}"></div></section>
</main>`)
await page.locator('img').first().waitFor()
await page.screenshot({ path: join(screenshots, 'final_execution_2_fixed_png_white_black.png') })
await log(`FINAL_RESPONSE: 修正後PNG8=${outputPath}; 猫の有色画素=${coloredPixels}; PNG color type=${colorType}`)
await browser.close()
