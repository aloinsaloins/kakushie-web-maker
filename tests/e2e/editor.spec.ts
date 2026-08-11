import { expect, test, type Page } from '@playwright/test'

const loadSample = async (page: Page): Promise<void> => {
  await page.getByTestId('load-sample-button').click()
  await expect(page.locator('#status-message')).toContainText('サンプルを読み込みました')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('initial state is ready for local image editing', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toContainText('画像の中に')
  await expect(page.getByText('ここに画像が表示されます')).toBeVisible()
  await expect(page.getByTestId('save-png-button')).toBeDisabled()
  await expect(page.getByTestId('reset-button')).toHaveCount(0)
  await expect(page.getByTestId('hold-preview-button')).toBeDisabled()
  await expect(page.getByTestId('ai-cutout-button')).toBeDisabled()
  await expect(page.getByTestId('x-export-format')).toHaveCount(0)
  await expect(page.getByTestId('save-png-button')).toContainText('X向けPNG8')
  await expect(page.locator('#backdrop-checker')).toBeChecked()
  await expect(page.getByTestId('canvas-wrap')).toHaveClass(/backdrop-checker/)
  await expect(page.locator('#status-message')).toHaveText('')
})

test('sample loading enables preview controls and hides the empty state', async ({ page }) => {
  await loadSample(page)

  await expect(page.locator('#empty-state')).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('#empty-state')).toHaveAttribute('hidden', '')
  await expect(page.locator('#empty-state')).toBeHidden()
  await expect(page.getByTestId('hold-preview-button')).toBeEnabled()
  await expect(page.getByTestId('ai-cutout-button')).toBeDisabled()
  const canvasSize = await page.getByTestId('editor-canvas').evaluate((canvas: HTMLCanvasElement) => ({
    width: canvas.width,
    height: canvas.height,
  }))
  expect(canvasSize).toEqual({ width: 1200, height: 1200 })
})

test('the completed image enables ONNX subject-mask processing', async ({ page }) => {
  await page.getByTestId('base-image-input').setInputFiles({
    name: 'self-authored.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  })

  await expect(page.locator('#base-image-help')).toHaveText('選択: self-authored.png')
  await expect(page.getByTestId('base-image-dropzone')).toHaveClass(/is-selected/)
  await expect(page.getByTestId('base-image-dropzone').locator('.upload-action')).toHaveText('変更')
  await expect(page.locator('#base-image-thumbnail')).toBeVisible()
  await expect(page.locator('#base-image-thumbnail')).toHaveAttribute('src', /^blob:/)

  await expect(page.locator('#status-message')).toContainText('AI切り抜きを利用できます')
  await expect(page.getByTestId('ai-cutout-button')).toBeEnabled()
  await expect(page.locator('#ai-progress-wrap')).toBeHidden()

  await expect(page.getByTestId('overlay-image-input')).toHaveCount(0)
  await expect(page.getByTestId('ai-cutout-button')).toHaveText(/被写体を自動認識/)
  await expect(page.getByTestId('ai-cutout-button')).toBeEnabled()
})

test('range controls update their displayed values', async ({ page }) => {
  const adjustments = [
    ['reveal-strength', '67', '#reveal-strength-output', '67%'],
  ] as const

  for (const [testId, value, output, expected] of adjustments) {
    await page.getByTestId(testId).fill(value)
    await expect(page.locator(output)).toHaveText(expected)
    await expect(page.getByTestId(testId)).toHaveCSS('--range-progress', `${value}%`)
  }
})

test('the completed image can be saved as an X-compatible transparent PNG8', async ({ page }) => {
  await loadSample(page)
  const saveButton = page.getByTestId('save-png-button')
  await expect(saveButton).toBeEnabled()

  const downloadPromise = page.waitForEvent('download')
  await saveButton.click()
  const download = await downloadPromise

  expect(download.suggestedFilename()).toMatch(/^kakushie-x-png8-\d{4}-\d{2}-\d{2}\.png$/)
  const path = await download.path()
  expect(path).not.toBeNull()
  const bytes = await import('node:fs').then(({ readFileSync }) => readFileSync(path!))
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG')
  expect(bytes[25]).toBe(3)
  expect(bytes.includes(Buffer.from('PLTE'))).toBe(true)
  expect(bytes.includes(Buffer.from('tRNS'))).toBe(true)
  await expect(page.locator('#status-message')).toContainText('X向け透過PNG8を保存しました')
})

test('light, dark, and checker backdrops can be selected', async ({ page }) => {
  const canvasWrap = page.getByTestId('canvas-wrap')

  for (const backdrop of ['light', 'dark', 'checker'] as const) {
    await page.locator(`#backdrop-${backdrop}`).check()
    await expect(page.locator(`#backdrop-${backdrop}`)).toBeChecked()
    await expect(canvasWrap).toHaveClass(new RegExp(`backdrop-${backdrop}`))
  }
})

test('hold preview reports pressed state only while the pointer is held', async ({ page }) => {
  await loadSample(page)
  const holdButton = page.getByTestId('hold-preview-button')

  await expect(holdButton).toHaveAttribute('aria-pressed', 'false')
  await holdButton.dispatchEvent('pointerdown', { button: 0, pointerId: 1 })
  await expect(holdButton).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('canvas-wrap')).toHaveClass(/is-revealing/)

  await holdButton.dispatchEvent('pointerup', { button: 0, pointerId: 1 })
  await expect(holdButton).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByTestId('canvas-wrap')).not.toHaveClass(/is-revealing/)
})

test.describe('mobile viewport', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('primary editing controls remain operable', async ({ page }) => {
    await expect(page.getByTestId('load-sample-button')).toBeVisible()
    await loadSample(page)

    const strengthRange = page.getByTestId('reveal-strength')
    await strengthRange.scrollIntoViewIfNeeded()
    await strengthRange.fill('85')
    await expect(page.locator('#reveal-strength-output')).toHaveText('85%')

    await page.locator('#backdrop-dark').check()
    await expect(page.getByTestId('canvas-wrap')).toHaveClass(/backdrop-dark/)

    const holdButton = page.getByTestId('hold-preview-button')
    await holdButton.scrollIntoViewIfNeeded()
    await holdButton.dispatchEvent('pointerdown', { pointerId: 2 })
    await expect(holdButton).toHaveAttribute('aria-pressed', 'true')
    await holdButton.dispatchEvent('pointerup', { pointerId: 2 })
    await expect(holdButton).toHaveAttribute('aria-pressed', 'false')

    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(documentWidth).toBeLessThanOrEqual(390)
  })
})
