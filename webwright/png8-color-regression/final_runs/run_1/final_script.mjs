import { chromium } from '@playwright/test'
import { inflateSync } from 'node:zlib'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const runDir = dirname(fileURLToPath(import.meta.url))
const workspace = resolve(runDir, '..', '..', '..', '..')
const screenshots = join(runDir, 'screenshots')
const logPath = join(runDir, 'final_script_log.txt')
const outputPath = join(runDir, 'color-preserving-png8.png')
const baseUrl = process.env.WEBWRIGHT_BASE_URL ?? 'http://127.0.0.1:4191'

await mkdir(screenshots, { recursive: true })
const log = async (line) => {
  await writeFile(logPath, `${line}\n`, { flag: 'a' })
  console.log(line)
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
await page.goto(baseUrl, { waitUntil: 'networkidle' })
await page.locator('#base-image-input').setInputFiles(
  join(workspace, 'public/test-images/sample-hidden-owl-fox.png'),
)
await page.locator('#ai-cutout-button').click()
await page.locator('#status-message')
  .filter({ hasText: 'ONNXで被写体マスクを作成しました' })
  .waitFor({ timeout: 180_000 })
await page.screenshot({ path: join(screenshots, 'final_execution_1_onnx_cutout_ready.png') })
await log('step 1 action: 狐とフクロウのサンプルを読み込み、ONNX切り抜き完了を確認')

const downloadPromise = page.waitForEvent('download')
await page.locator('#save-png-button').click()
const download = await downloadPromise
await download.saveAs(outputPath)

const png = await readFile(outputPath)
let offset = 8
let width = 0
let height = 0
let colorType = -1
let palette = Buffer.alloc(0)
let transparency = Buffer.alloc(0)
let idat = Buffer.alloc(0)
const chunks = []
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
  if (type === 'PLTE') palette = data
  if (type === 'tRNS') transparency = data
  if (type === 'IDAT') idat = Buffer.concat([idat, data])
  offset += 12 + length
  if (type === 'IEND') break
}

const rows = inflateSync(idat)
let upperTransparent = 0
let upperOpaque = 0
let upperChromatic = 0
const upperHeight = Math.floor(height * 0.6)
for (let y = 0; y < upperHeight; y += 1) {
  const row = y * (width + 1)
  if (rows[row] !== 0) throw new Error(`Unexpected PNG row filter: ${rows[row]}`)
  for (let x = 0; x < width; x += 1) {
    const index = rows[row + x + 1]
    const alpha = transparency[index] ?? 255
    if (alpha === 0) {
      upperTransparent += 1
      continue
    }
    upperOpaque += 1
    const red = palette[index * 3]
    const green = palette[index * 3 + 1]
    const blue = palette[index * 3 + 2]
    if (Math.max(red, green, blue) - Math.min(red, green, blue) >= 20) upperChromatic += 1
  }
}
const upperPixels = upperTransparent + upperOpaque
const opaqueRatio = upperOpaque / upperPixels
const binaryTransparency = transparency[0] === 0
  && Array.from(transparency.subarray(1)).every((alpha) => alpha === 255)
await log(`step 2 action: PNG構造 colorType=${colorType}, chunks=${chunks.join(',')}, binaryTransparency=${binaryTransparency}`)
await log(`step 3 action: 上部背景の有彩色不透明画素=${upperChromatic}`)
await log(`step 4 action: 上部背景の不透明率=${opaqueRatio.toFixed(4)}（期待値0.5000）`)

if (colorType !== 3 || !chunks.includes('PLTE') || !chunks.includes('tRNS') || !binaryTransparency) {
  throw new Error('PNG8 structure validation failed')
}
if (upperChromatic < upperPixels * 0.1) throw new Error('Background chroma was not preserved')
if (Math.abs(opaqueRatio - 0.5) > 0.001) throw new Error('Background binary-alpha ratio is not 50%')

const dataUrl = `data:image/png;base64,${png.toString('base64')}`
await page.setContent(`<!doctype html><style>
  body{margin:0;padding:40px;background:#eee;font-family:sans-serif}h1{font-size:24px}
  main{display:flex;gap:24px}.panel{width:560px;padding:16px;background:white;border-radius:16px}
  .stage{width:528px;height:528px;background:#fff}.dark{background:#000}
  img{width:100%;height:100%;object-fit:contain}
</style><h1>色を保持した同一PNG8：白／黒背景比較</h1><main>
  <section class="panel"><h2>白背景</h2><div class="stage"><img src="${dataUrl}"></div></section>
  <section class="panel"><h2>黒背景</h2><div class="stage dark"><img src="${dataUrl}"></div></section>
</main>`)
await page.locator('img').first().waitFor()
await page.screenshot({ path: join(screenshots, 'final_execution_5_colored_white_black.png') })
await log(`FINAL_RESPONSE: 色保持PNG8=${outputPath}; 有彩色背景画素=${upperChromatic}; 不透明率=${opaqueRatio.toFixed(4)}`)
await browser.close()
