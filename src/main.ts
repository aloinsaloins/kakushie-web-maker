import { CanvasEditor, type Backdrop, type EditorSnapshot } from './editor'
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

element<HTMLInputElement>('base-image-input').addEventListener('change', (event) => {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (file) void runImageTask(() => editor.loadBaseFile(file), 'ベース画像を読み込みました')
})

element<HTMLInputElement>('overlay-image-input').addEventListener('change', (event) => {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (file) void runImageTask(() => editor.loadOverlayFile(file), '隠しレイヤーを読み込みました')
})

element<HTMLButtonElement>('load-sample-button').addEventListener('click', () => {
  void runImageTask(() => editor.loadSample(), 'サンプルを読み込みました。ボタンを押して翼を確認できます')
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
    setStatus('隠しレイヤーを含む完成PNGを保存しました')
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'PNGを保存できませんでした。', true)
  } finally {
    editor.setRevealing(wasRevealing)
    saveButton.disabled = !editor.getSnapshot().hasBaseImage
  }
})

window.addEventListener('beforeunload', () => editor.destroy())
