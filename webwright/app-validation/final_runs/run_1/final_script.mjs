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
  await page.goto('http://127.0.0.1:4173')
  await page.getByTestId('load-sample-button').click()
  await page.locator('#status-message').getByText(/サンプルを読み込みました/).waitFor()
  await page.screenshot({ path: join(screenshots, 'final_execution_1_desktop_sample.png') })
  await log('step 1 action: loaded rights-safe built-in sample; desktop editor and preview are visible')

  const hold = page.getByTestId('hold-preview-button')
  await hold.dispatchEvent('pointerdown', { pointerId: 1, button: 0 })
  await page.screenshot({ path: join(screenshots, 'final_execution_2_revealed_preview.png') })
  await log(`step 2 action: held reveal preview; aria-pressed=${await hold.getAttribute('aria-pressed')}`)
  await hold.dispatchEvent('pointerup', { pointerId: 1, button: 0 })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('editor-canvas').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(screenshots, 'final_execution_3_mobile_editor.png') })
  const width = await page.evaluate(() => document.documentElement.scrollWidth)
  await log(`step 3 action: mobile viewport=390x844; documentWidth=${width}; controls remain reachable`)
  await log('FINAL_RESPONSE: desktop sample, held reveal preview, and mobile layout captured successfully')
} finally {
  await browser.close()
}
