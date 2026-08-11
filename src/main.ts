import { CanvasEditor, type Backdrop, type EditorSnapshot } from './editor'
import { inspectImageAlpha, isUsableCutout, removeBackgroundOnDevice } from './backgroundRemoval'
import { SAMPLE_ASSETS } from './sampleAssets'
import type { XExportFormat } from './xExport'
import './style.css'

const element = <T extends HTMLElement>(id: string): T => {
  const value = document.getElementById(id)
  if (!value) throw new Error(`Missing element: #${id}`)
  return value as T
}

const canvas = element<HTMLCanvasElement>('editor-canvas')
const canvasWrap = element<HTMLDivElement>('canvas-wrap')
const emptyState = element<HTMLDivElement>('empty-state')
const statusMessage = element<HTMLParagraphElement>('status-message')
const saveButton = element<HTMLButtonElement>('save-png-button')
const holdButton = element<HTMLButtonElement>('hold-preview-button')
const aiButton = element<HTMLButtonElement>('ai-cutout-button')
const aiProgressWrap = element<HTMLDivElement>('ai-progress-wrap')
const aiProgress = element<HTMLProgressElement>('ai-progress')
const aiProgressLabel = element<HTMLSpanElement>('ai-progress-label')
const aiProgressOutput = element<HTMLOutputElement>('ai-progress-output')
const baseInput = element<HTMLInputElement>('base-image-input')
const hiddenInput = element<HTMLInputElement>('hidden-image-input')
const baseImageCard = element<HTMLLabelElement>('base-image-card')
const hiddenImageCard = element<HTMLLabelElement>('hidden-image-card')
const baseImageHelp = element<HTMLElement>('base-image-help')
const hiddenImageHelp = element<HTMLElement>('hidden-image-help')
const baseImageThumbnail = element<HTMLImageElement>('base-image-thumbnail')
const hiddenImageThumbnail = element<HTMLImageElement>('hidden-image-thumbnail')
const xPreviewButton = element<HTMLButtonElement>('x-preview-button')
const xSaveButton = element<HTMLButtonElement>('x-save-button')
const xFormat = element<HTMLSelectElement>('x-export-format')
const xPreviewGrid = element<HTMLDivElement>('x-preview-grid')
const xPreviewLight = element<HTMLCanvasElement>('x-preview-light')
const xPreviewDark = element<HTMLCanvasElement>('x-preview-dark')
let selectedBaseFile: File | null = null
let selectedHiddenFile: File | null = null
let aiBusy = false
let baseThumbnailUrl: string | null = null
let hiddenThumbnailUrl: string | null = null

const showThumbnail = (kind: 'base' | 'hidden', source: File | string | null): void => {
  const image = kind === 'base' ? baseImageThumbnail : hiddenImageThumbnail
  const previousUrl = kind === 'base' ? baseThumbnailUrl : hiddenThumbnailUrl
  if (previousUrl) URL.revokeObjectURL(previousUrl)

  const objectUrl = source instanceof File ? URL.createObjectURL(source) : null
  if (kind === 'base') baseThumbnailUrl = objectUrl
  else hiddenThumbnailUrl = objectUrl

  image.hidden = source === null
  image.src = objectUrl ?? (typeof source === 'string' ? source : '')
}

const showFileSelection = (
  card: HTMLLabelElement,
  help: HTMLElement,
  filename: string | null,
  fallback: string,
): void => {
  card.classList.toggle('is-selected', filename !== null)
  card.dataset.filename = filename ?? ''
  help.textContent = filename ? `選択: ${filename}` : fallback
  help.title = filename ?? ''
  const action = card.querySelector<HTMLElement>('.upload-action')
  if (action) action.textContent = filename ? '変更' : '選択'
}

const ranges = {
  revealStrength: element<HTMLInputElement>('reveal-strength'),
}

const outputs = {
  revealStrength: element<HTMLOutputElement>('reveal-strength-output'),
}

const setStatus = (message: string, error = false): void => {
  statusMessage.textContent = message
  statusMessage.dataset.state = error ? 'error' : 'ready'
}

const syncUi = (snapshot: EditorSnapshot): void => {
  const percent = (value: number): string => String(Math.round(value * 100))
  ranges.revealStrength.value = percent(snapshot.revealStrength)
  outputs.revealStrength.value = `${ranges.revealStrength.value}%`

  const hasContent = snapshot.hasBaseImage
  emptyState.hidden = hasContent
  emptyState.setAttribute('aria-hidden', String(hasContent))
  saveButton.disabled = !snapshot.hasHiddenForegroundImage
  holdButton.disabled = !snapshot.hasForegroundImage || !snapshot.hasHiddenForegroundImage
  holdButton.setAttribute('aria-pressed', String(snapshot.revealing))
  canvasWrap.classList.toggle('is-revealing', snapshot.revealing)
  const canProcessPair = selectedBaseFile !== null && selectedHiddenFile !== null && snapshot.hasBaseImage && snapshot.hasHiddenImage
  aiButton.disabled = aiBusy || !canProcessPair
  const canExportX = snapshot.hasForegroundImage && snapshot.hasHiddenForegroundImage
  xPreviewButton.disabled = !canExportX
  xSaveButton.disabled = !canExportX
}

const editor = new CanvasEditor(canvas, { onChange: syncUi })
editor.setBackdrop('checker')

const runImageTask = async (task: () => Promise<void>, success: string): Promise<void> => {
  try {
    setStatus('画像を処理しています…')
    await task()
    setStatus(success)
  } catch (error) {
    const message = error instanceof Error ? error.message : '画像を処理できませんでした。'
    setStatus(message, true)
  }
}

baseInput.addEventListener('change', (event) => {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (file) {
    showFileSelection(baseImageCard, baseImageHelp, file.name, 'JPG / PNG / WebP')
    showThumbnail('base', file)
    selectedBaseFile = file
    void runImageTask(() => editor.loadBaseFile(file), '表画像を読み込みました。隠し画像も選択してください')
  } else {
    selectedBaseFile = null
    showFileSelection(baseImageCard, baseImageHelp, null, 'JPG / PNG / WebP')
    showThumbnail('base', null)
  }
})

hiddenInput.addEventListener('change', (event) => {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (file) {
    showFileSelection(hiddenImageCard, hiddenImageHelp, file.name, 'JPG / PNG / WebP')
    showThumbnail('hidden', file)
    selectedHiddenFile = file
    void runImageTask(() => editor.loadHiddenFile(file), '隠し画像を読み込みました。2枚をONNXで切り抜けます')
  } else {
    selectedHiddenFile = null
    showFileSelection(hiddenImageCard, hiddenImageHelp, null, 'JPG / PNG / WebP')
    showThumbnail('hidden', null)
  }
})

element<HTMLButtonElement>('load-sample-button').addEventListener('click', () => {
  selectedBaseFile = null
  selectedHiddenFile = null
  baseInput.value = ''
  hiddenInput.value = ''
  showFileSelection(baseImageCard, baseImageHelp, '内蔵サンプル（猫）', 'JPG / PNG / WebP')
  showFileSelection(hiddenImageCard, hiddenImageHelp, '内蔵サンプル（うさぎ）', 'JPG / PNG / WebP')
  showThumbnail('base', SAMPLE_ASSETS.base)
  showThumbnail('hidden', SAMPLE_ASSETS.hidden)
  void runImageTask(() => editor.loadSample(), 'サンプルを読み込みました。長押しで猫からうさぎへ切り替わります')
})

aiButton.addEventListener('click', async () => {
  const baseSource = selectedBaseFile
  const hiddenSource = selectedHiddenFile
  if (!baseSource || !hiddenSource || aiBusy) return

  aiBusy = true
  aiButton.disabled = true
  aiButton.setAttribute('aria-busy', 'true')
  aiProgressWrap.hidden = false
  aiProgress.value = 0
  aiProgressOutput.value = '0%'
  aiProgressLabel.textContent = '軽量ONNXモデルを準備しています'
  setStatus('2枚のAI切り抜きを開始しました。初回はモデル取得に時間がかかります')

  try {
    const baseResult = await removeBackgroundOnDevice(baseSource, ({ asset, percent }) => {
      const totalPercent = Math.round(percent / 2)
      aiProgress.value = totalPercent
      aiProgressOutput.value = `${totalPercent}%`
      aiProgressLabel.textContent = asset.includes('model') ? '軽量ONNXモデルを取得中' : '表画像を切り抜き中'
    })
    if (selectedBaseFile !== baseSource || selectedHiddenFile !== hiddenSource) {
      throw new Error('画像が処理中に変更されました。もう一度実行してください。')
    }
    const hiddenResult = await removeBackgroundOnDevice(hiddenSource, ({ percent }) => {
      const totalPercent = 50 + Math.round(percent / 2)
      aiProgress.value = totalPercent
      aiProgressOutput.value = `${totalPercent}%`
      aiProgressLabel.textContent = '隠し画像を切り抜き中'
    })
    if (selectedBaseFile !== baseSource || selectedHiddenFile !== hiddenSource) {
      throw new Error('画像が処理中に変更されました。もう一度実行してください。')
    }
    const [baseAlpha, hiddenAlpha] = await Promise.all([
      inspectImageAlpha(baseResult),
      inspectImageAlpha(hiddenResult),
    ])
    aiProgress.value = 100
    aiProgressOutput.value = '100%'
    aiProgressLabel.textContent = '2枚の切り抜きが完了しました'
    if (!isUsableCutout(baseAlpha) || !isUsableCutout(hiddenAlpha)) {
      setStatus('切り抜けない画像があったため結果を適用しませんでした。人物・ペット・物体が明確な写真をお試しください', true)
    } else {
      await editor.loadForegroundBlob(baseResult)
      await editor.loadHiddenForegroundBlob(hiddenResult)
      setStatus('ONNXで2枚を切り抜きました。長押しで隠し画像へ切り替わります')
    }
  } catch (error) {
    setStatus(error instanceof Error ? `ONNX切り抜きに失敗しました: ${error.message}` : 'ONNX切り抜きに失敗しました。', true)
  } finally {
    aiBusy = false
    aiButton.removeAttribute('aria-busy')
    syncUi(editor.getSnapshot())
  }
})

ranges.revealStrength.addEventListener('input', () => editor.setRevealStrength(Number(ranges.revealStrength.value) / 100))

document.querySelectorAll<HTMLInputElement>('input[name="backdrop"]').forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return
    const backdrop = input.value as Backdrop
    editor.setBackdrop(backdrop)
    canvasWrap.classList.remove('backdrop-light', 'backdrop-dark', 'backdrop-checker')
    canvasWrap.classList.add(`backdrop-${backdrop}`)
  })
})

const reveal = (): void => editor.setRevealing(true)
const conceal = (): void => editor.setRevealing(false)
holdButton.addEventListener('pointerdown', reveal)
holdButton.addEventListener('pointerup', conceal)
holdButton.addEventListener('pointercancel', conceal)
holdButton.addEventListener('pointerleave', conceal)
holdButton.addEventListener('contextmenu', (event) => event.preventDefault())
holdButton.addEventListener('keydown', (event) => {
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    reveal()
  }
})
holdButton.addEventListener('keyup', (event) => {
  if (event.key === ' ' || event.key === 'Enter') conceal()
})
window.addEventListener('pointerup', conceal)
window.addEventListener('blur', conceal)

element<HTMLButtonElement>('reset-button').addEventListener('click', () => {
  editor.reset()
  editor.setBackdrop('checker')
  element<HTMLInputElement>('backdrop-checker').checked = true
  canvasWrap.classList.remove('backdrop-light', 'backdrop-dark')
  canvasWrap.classList.add('backdrop-checker')
  setStatus('調整値をリセットしました')
})

saveButton.addEventListener('click', async () => {
  const wasRevealing = editor.getSnapshot().revealing
  try {
    saveButton.disabled = true
    editor.setRevealing(true)
    await editor.downloadPng(`kakushie-${new Date().toISOString().slice(0, 10)}.png`)
    setStatus('隠し画像の切り抜きPNGを保存しました')
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'PNGを保存できませんでした。', true)
  } finally {
    editor.setRevealing(wasRevealing)
    saveButton.disabled = !editor.getSnapshot().hasHiddenForegroundImage
  }
})

const updateXPreviews = (): void => {
  const image = editor.createXEffectImageData()
  for (const preview of [xPreviewLight, xPreviewDark]) {
    preview.width = image.width
    preview.height = image.height
    const context = preview.getContext('2d')
    if (!context) throw new Error('プレビューを表示できませんでした。')
    context.putImageData(image, 0, 0)
  }
  xPreviewGrid.hidden = false
}

xPreviewButton.addEventListener('click', () => {
  try {
    updateXPreviews()
    setStatus('白背景と黒背景の差を表示しました。差が見える部分が隠し領域です')
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'X向けプレビューを作成できませんでした。', true)
  }
})

xSaveButton.addEventListener('click', async () => {
  try {
    xSaveButton.disabled = true
    updateXPreviews()
    const format = xFormat.value as XExportFormat
    await editor.downloadXEffectPng(format, `kakushie-x-${format}-${new Date().toISOString().slice(0, 10)}.png`)
    setStatus(`${format === 'png8' ? 'PNG8' : 'RGBA'}形式のX向け透過PNGを保存しました`)
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'X向けPNGを保存できませんでした。', true)
  } finally {
    const snapshot = editor.getSnapshot()
    xSaveButton.disabled = !snapshot.hasForegroundImage || !snapshot.hasHiddenForegroundImage
  }
})

window.addEventListener('beforeunload', () => {
  if (baseThumbnailUrl) URL.revokeObjectURL(baseThumbnailUrl)
  if (hiddenThumbnailUrl) URL.revokeObjectURL(hiddenThumbnailUrl)
  editor.destroy()
})
