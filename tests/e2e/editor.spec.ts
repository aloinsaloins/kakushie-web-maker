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
  await expect(page.getByTestId('hold-preview-button')).toBeDisabled()
  await expect(page.getByTestId('ai-cutout-button')).toBeDisabled()
  await expect(page.locator('#backdrop-checker')).toBeChecked()
  await expect(page.getByTestId('canvas-wrap')).toHaveClass(/backdrop-checker/)
  await expect(page.locator('#status-message')).toHaveText('画像を選ぶと編集を開始できます')
})

test('sample loading enables preview controls and hides the empty state', async ({ page }) => {
  await loadSample(page)

  await expect(page.locator('#empty-state')).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('#empty-state')).toHaveAttribute('hidden', '')
  await expect(page.locator('#empty-state')).toBeHidden()
  await expect(page.getByTestId('save-png-button')).toBeEnabled()
  await expect(page.getByTestId('hold-preview-button')).toBeEnabled()
  await expect(page.getByTestId('ai-cutout-button')).toBeDisabled()
  const canvasSize = await page.getByTestId('editor-canvas').evaluate((canvas: HTMLCanvasElement) => ({
    width: canvas.width,
    height: canvas.height,
  }))
  expect(canvasSize).toEqual({ width: 1200, height: 1200 })
})

test('the base file enables ONNX while the hidden layer stays outside ONNX processing', async ({ page }) => {
  await page.getByTestId('base-image-input').setInputFiles({
    name: 'self-authored.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  })

  await expect(page.locator('#base-image-help')).toHaveText('選択: self-authored.png')
  await expect(page.getByTestId('base-image-dropzone')).toHaveClass(/is-selected/)
  await expect(page.getByTestId('base-image-dropzone').locator('.upload-action')).toHaveText('変更')

  await expect(page.locator('#status-message')).toContainText('AI切り抜きを利用できます')
  await expect(page.getByTestId('ai-cutout-button')).toBeEnabled()
  await expect(page.locator('#ai-progress-wrap')).toBeHidden()

  await page.getByTestId('overlay-image-input').setInputFiles({
    name: 'hidden-layer.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  })
  await expect(page.locator('#overlay-image-help')).toHaveText('選択: hidden-layer.png')
  await expect(page.getByTestId('overlay-image-dropzone')).toHaveClass(/is-selected/)
  await expect(page.getByTestId('ai-cutout-button')).toHaveText(/被写体を切り抜いて合成/)
  await expect(page.getByTestId('ai-cutout-button')).toBeEnabled()
})

test('range controls update their displayed values', async ({ page }) => {
  const adjustments = [
    ['position-x', '24', '#position-x-output', '24%'],
    ['position-y', '81', '#position-y-output', '81%'],
    ['layer-size', '145', '#layer-size-output', '145%'],
    ['layer-rotation', '-32', '#layer-rotation-output', '-32°'],
    ['layer-opacity', '43', '#layer-opacity-output', '43%'],
    ['reveal-strength', '67', '#reveal-strength-output', '67%'],
  ] as const

  for (const [testId, value, output, expected] of adjustments) {
    await page.getByTestId(testId).fill(value)
    await expect(page.locator(output)).toHaveText(expected)
  }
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

test('PNG save downloads the rendered image', async ({ page }) => {
  await loadSample(page)

  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('save-png-button').click()
  const download = await downloadPromise

  expect(download.suggestedFilename()).toMatch(/^kakushie-\d{4}-\d{2}-\d{2}\.png$/)
  await expect(page.locator('#status-message')).toHaveText('隠しレイヤーを含む完成PNGを保存しました')
  await expect(page.getByTestId('save-png-button')).toBeEnabled()
})

test.describe('mobile viewport', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('primary editing controls remain operable', async ({ page }) => {
    await expect(page.getByTestId('load-sample-button')).toBeVisible()
    await loadSample(page)

    const sizeRange = page.getByTestId('layer-size')
    await sizeRange.scrollIntoViewIfNeeded()
    await sizeRange.fill('115')
    await expect(page.locator('#layer-size-output')).toHaveText('115%')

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
