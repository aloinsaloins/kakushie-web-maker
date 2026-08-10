import { CanvasEditor, type Backdrop, type EditorSnapshot } from './editor'
import { inspectImageAlpha, isUsableCutout, removeBackgroundOnDevice } from './backgroundRemoval'
import { removeGreenScreen } from './chromaKey'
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
const overlayInput = element<HTMLInputElement>('overlay-image-input')
const baseImageCard = element<HTMLLabelElement>('base-image-card')
const overlayImageCard = element<HTMLLabelElement>('overlay-image-card')
const baseImageHelp = element<HTMLElement>('base-image-help')
const overlayImageHelp = element<HTMLElement>('overlay-image-help')
const xPreviewButton = element<HTMLButtonElement>('x-preview-button')
const xSaveButton = element<HTMLButtonElement>('x-save-button')
const xFormat = element<HTMLSelectElement>('x-export-format')
const xPreviewGrid = element<HTMLDivElement>('x-preview-grid')
const xPreviewLight = element<HTMLCanvasElement>('x-preview-light')
const xPreviewDark = element<HTMLCanvasElement>('x-preview-dark')
let selectedBaseFile: File | null = null
let selectedOverlayFile: File | null = null
let aiBusy = false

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
  x: element<HTMLInputElement>('position-x'),
  y: element<HTMLInputElement>('position-y'),
  scale: element<HTMLInputElement>('layer-size'),
  rotation: element<HTMLInputElement>('layer-rotation'),
  opacity: element<HTMLInputElement>('layer-opacity'),
  revealStrength: element<HTMLInputElement>('reveal-strength'),
}

const outputs = {
  x: element<HTMLOutputElement>('position-x-output'),
  y: element<HTMLOutputElement>('position-y-output'),
  scale: element<HTMLOutputElement>('layer-size-output'),
  rotation: element<HTMLOutputElement>('layer-rotation-output'),
  opacity: element<HTMLOutputElement>('layer-opacity-output'),
  revealStrength: element<HTMLOutputElement>('reveal-strength-output'),
}

const setStatus = (message: string, error = false): void => {
  statusMessage.textContent = message
  statusMessage.dataset.state = error ? 'error' : 'ready'
}

const syncUi = (snapshot: EditorSnapshot): void => {
  const percent = (value: number): string => String(Math.round(value * 100))
  ranges.x.value = percent(snapshot.transform.x)
  ranges.y.value = percent(snapshot.transform.y)
  ranges.scale.value = percent(snapshot.transform.scale)
  ranges.rotation.value = String(Math.round(snapshot.transform.rotation))
  ranges.opacity.value = percent(snapshot.transform.opacity)
  ranges.revealStrength.value = percent(snapshot.revealStrength)
  outputs.x.value = `${ranges.x.value}%`
  outputs.y.value = `${ranges.y.value}%`
  outputs.scale.value = `${ranges.scale.value}%`
  outputs.rotation.value = `${ranges.rotation.value}°`
  outputs.opacity.value = `${ranges.opacity.value}%`
  outputs.revealStrength.value = `${ranges.revealStrength.value}%`

  const hasContent = snapshot.hasBaseImage || snapshot.hasOverlayImage
  emptyState.hidden = hasContent
  emptyState.setAttribute('aria-hidden', String(hasContent))
  saveButton.disabled = !snapshot.hasBaseImage
  holdButton.disabled = !snapshot.hasOverlayImage
  holdButton.setAttribute('aria-pressed', String(snapshot.revealing))
  canvasWrap.classList.toggle('is-revealing', snapshot.revealing)
  const canProcessBase = selectedBaseFile !== null && snapshot.hasBaseImage
  aiButton.disabled = aiBusy || !canProcessBase
  const canExportX = snapshot.hasBaseImage && snapshot.hasOverlayImage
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
    selectedBaseFile = file
    void runImageTask(() => editor.loadBaseFile(file), 'ベース画像を読み込みました。AI切り抜きを利用できます')
  } else {
    selectedBaseFile = null
    showFileSelection(baseImageCard, baseImageHelp, null, 'JPG / PNG / WebP')
  }
})

overlayInput.addEventListener('change', (event) => {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (file) {
    selectedOverlayFile = file
    showFileSelection(overlayImageCard, overlayImageHelp, file.name, '透過PNGがおすすめ')
    void (async () => {
      try {
        setStatus('隠しレイヤーを確認しています…')
        const keyed = await removeGreenScreen(file)
        if (selectedOverlayFile !== file) return
        await editor.loadOverlayBlob(keyed ?? file)
        setStatus(keyed
          ? '隠しレイヤーの緑背景を自動で透過し、読み込みました'
          : '隠しレイヤーを読み込みました。透過PNGはそのまま使用します')
      } catch (error) {
        setStatus(error instanceof Error ? error.message : '隠しレイヤーを読み込めませんでした。', true)
      }
    })()
  } else {
    selectedOverlayFile = null
    showFileSelection(overlayImageCard, overlayImageHelp, null, '透過PNGがおすすめ')
  }
})

element<HTMLButtonElement>('load-sample-button').addEventListener('click', () => {
  selectedBaseFile = null
  selectedOverlayFile = null
  baseInput.value = ''
  overlayInput.value = ''
  showFileSelection(baseImageCard, baseImageHelp, '内蔵サンプル（ベース）', 'JPG / PNG / WebP')
  showFileSelection(overlayImageCard, overlayImageHelp, '内蔵サンプル（隠しレイヤー）', '透過PNGがおすすめ')
  void runImageTask(() => editor.loadSample(), 'サンプルを読み込みました。ボタンを押して翼を確認できます')
})

aiButton.addEventListener('click', async () => {
  const baseSource = selectedBaseFile
  if (!baseSource || aiBusy) return

  aiBusy = true
  aiButton.disabled = true
  aiButton.setAttribute('aria-busy', 'true')
  aiProgressWrap.hidden = false
  aiProgress.value = 0
  aiProgressOutput.value = '0%'
  aiProgressLabel.textContent = '高品質ONNXモデルを準備しています'
  setStatus('ベース被写体のAI切り抜きを開始しました。初回はモデル取得に時間がかかります')

  try {
    const result = await removeBackgroundOnDevice(baseSource, ({ asset, percent }) => {
      aiProgress.value = percent
      aiProgressOutput.value = `${percent}%`
      aiProgressLabel.textContent = asset.includes('model') ? '高品質ONNXモデルを取得中' : 'ベース被写体を切り抜き中'
    })
    if (selectedBaseFile !== baseSource) {
      throw new Error('ベース画像が処理中に変更されました。もう一度実行してください。')
    }
    const alpha = await inspectImageAlpha(result)
    aiProgress.value = 100
    aiProgressOutput.value = '100%'
    aiProgressLabel.textContent = 'ベース被写体の切り抜きが完了しました'
    if (!isUsableCutout(alpha)) {
      setStatus('AI切り抜き結果を利用できなかったため元画像を保持しました。別の写真をお試しください')
    } else {
      if (!editor.getSnapshot().hasOverlayImage) await editor.loadSampleOverlay()
      await editor.loadForegroundBlob(result)
      setStatus('ONNXで被写体を切り抜きました。長押しで背後の隠しレイヤーを確認できます')
    }
  } catch (error) {
    setStatus(error instanceof Error ? `AI切り抜きに失敗しました: ${error.message}` : 'AI切り抜きに失敗しました。', true)
  } finally {
    aiBusy = false
    aiButton.removeAttribute('aria-busy')
    syncUi(editor.getSnapshot())
  }
})

ranges.x.addEventListener('input', () => editor.setTransform({ x: Number(ranges.x.value) / 100 }))
ranges.y.addEventListener('input', () => editor.setTransform({ y: Number(ranges.y.value) / 100 }))
ranges.scale.addEventListener('input', () => editor.setTransform({ scale: Number(ranges.scale.value) / 100 }))
ranges.rotation.addEventListener('input', () => editor.setTransform({ rotation: Number(ranges.rotation.value) }))
ranges.opacity.addEventListener('input', () => editor.setTransform({ opacity: Number(ranges.opacity.value) / 100 }))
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

const reveal = (): void => editor.setRevealing(true, true)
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
    setStatus('隠しレイヤーを含む完成PNGを保存しました')
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'PNGを保存できませんでした。', true)
  } finally {
    editor.setRevealing(wasRevealing)
    saveButton.disabled = !editor.getSnapshot().hasBaseImage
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
    xSaveButton.disabled = !snapshot.hasBaseImage || !snapshot.hasOverlayImage
  }
})

window.addEventListener('beforeunload', () => editor.destroy())
