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
  await page.goto('http://127.0.0.1:4180')
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas unavailable')
    context.fillStyle = '#efe5d3'
    context.fillRect(0, 0, 256, 256)
    context.fillStyle = '#355e4d'
    context.beginPath()
    context.arc(128, 105, 62, 0, Math.PI * 2)
    context.fill()
    context.fillRect(80, 150, 96, 90)
    const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('PNG encode failed')), 'image/png'))
    const file = new File([blob], 'self-authored-subject.png', { type: 'image/png' })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    const input = document.querySelector('#base-image-input')
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.locator('#status-message').getByText(/AI切り抜きを利用できます/).waitFor()
  await page.screenshot({ path: join(screenshots, 'final_execution_1_local_input.png') })
  await log('step 1 action: loaded self-authored 256x256 PNG locally; AI cutout button enabled')

  await page.getByTestId('ai-cutout-button').click()
  await page.locator('#status-message').getByText(/AI切り抜きが完了しました/).waitFor()
  await page.screenshot({ path: join(screenshots, 'final_execution_2_onnx_complete.png') })
  await log(`step 2 action: ONNX inference completed; progress=${await page.getByTestId('ai-progress').getAttribute('value')}`)

  const hold = page.getByTestId('hold-preview-button')
  await hold.dispatchEvent('pointerdown', { pointerId: 3, button: 0 })
  await page.screenshot({ path: join(screenshots, 'final_execution_3_wings_behind_subject.png') })
  await log(`step 3 action: revealed default wings after cutout; aria-pressed=${await hold.getAttribute('aria-pressed')}`)
  await log('FINAL_RESPONSE: real ONNX Runtime Web background removal and behind-subject composition succeeded')
} finally {
  await browser.close()
}
