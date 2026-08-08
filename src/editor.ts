import { SAMPLE_ASSETS } from './sampleAssets'
import {
  DEFAULT_TRANSFORM,
  type Backdrop,
  type EditorSnapshot,
  type LayerTransform,
} from './types'

export interface CanvasEditorOptions {
  onChange?: (snapshot: EditorSnapshot) => void
  maxDimension?: number
}

type LoadedImage = CanvasImageSource & { width: number; height: number }

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const copyTransform = (value: LayerTransform): LayerTransform => ({ ...value })

export class CanvasEditor {
  readonly canvas: HTMLCanvasElement

  private readonly context: CanvasRenderingContext2D
  private readonly maxDimension: number
  private onChange?: (snapshot: EditorSnapshot) => void
  private transform: LayerTransform = copyTransform(DEFAULT_TRANSFORM)
  private revealStrength = 1
  private backdrop: Backdrop = 'light'
  private revealing = false
  private baseImage: LoadedImage | null = null
  private overlayImage: LoadedImage | null = null
  private foregroundImage: LoadedImage | null = null
  private activePointerId: number | null = null
  private dragOffset = { x: 0, y: 0 }

  constructor(canvas: HTMLCanvasElement, options: CanvasEditorOptions = {}) {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('2D Canvas is not supported in this browser.')

    this.canvas = canvas
    this.context = context
    this.maxDimension = Math.max(256, options.maxDimension ?? 1800)
    this.onChange = options.onChange

    if (!canvas.width || !canvas.height) {
      canvas.width = 1200
      canvas.height = 1200
    }
    canvas.style.touchAction = 'none'
    canvas.addEventListener('pointerdown', this.handlePointerDown)
    canvas.addEventListener('pointermove', this.handlePointerMove)
    canvas.addEventListener('pointerup', this.handlePointerUp)
    canvas.addEventListener('pointercancel', this.handlePointerUp)
    this.render()
  }

  getSnapshot(): EditorSnapshot {
    return {
      transform: copyTransform(this.transform),
      revealStrength: this.revealStrength,
      backdrop: this.backdrop,
      revealing: this.revealing,
      hasBaseImage: this.baseImage !== null,
      hasOverlayImage: this.overlayImage !== null,
      hasForegroundImage: this.foregroundImage !== null,
    }
  }

  setOnChange(callback?: (snapshot: EditorSnapshot) => void): void {
    this.onChange = callback
    callback?.(this.getSnapshot())
  }

  async loadBaseFile(file: File): Promise<void> {
    this.assertImageFile(file)
    const image = await this.decodeFile(file)
    this.replaceImage('base', image)
    this.replaceImage('foreground', null)
    this.resizeForBase(image)
    this.commit()
  }

  async loadOverlayFile(file: File): Promise<void> {
    this.assertImageFile(file)
    const image = await this.decodeFile(file)
    this.replaceImage('overlay', image)
    this.commit()
  }

  async loadForegroundBlob(blob: Blob): Promise<void> {
    const image = await this.decodeFile(blob)
    this.replaceImage('foreground', image)
    this.commit()
  }

  async loadSampleOverlay(): Promise<void> {
    const overlay = await this.decodeUrl(SAMPLE_ASSETS.overlay)
    this.replaceImage('overlay', overlay)
    this.commit()
  }

  clearForeground(): void {
    this.replaceImage('foreground', null)
    this.commit()
  }

  async loadSample(): Promise<void> {
    const [base, overlay] = await Promise.all([
      this.decodeUrl(SAMPLE_ASSETS.base),
      this.decodeUrl(SAMPLE_ASSETS.overlay),
    ])
    this.replaceImage('base', base)
    this.replaceImage('overlay', overlay)
    this.replaceImage('foreground', null)
    this.resizeForBase(base)
    this.transform = copyTransform(DEFAULT_TRANSFORM)
    this.commit()
  }

  setTransform(update: Partial<LayerTransform>): void {
    this.transform = {
      x: clamp(update.x ?? this.transform.x, -1, 2),
      y: clamp(update.y ?? this.transform.y, -1, 2),
      scale: clamp(update.scale ?? this.transform.scale, 0.02, 5),
      rotation: this.normaliseRotation(update.rotation ?? this.transform.rotation),
      opacity: clamp(update.opacity ?? this.transform.opacity, 0, 1),
    }
    this.commit()
  }

  setRevealStrength(value: number): void {
    this.revealStrength = clamp(value, 0, 1)
    this.commit()
  }

  setBackdrop(value: Backdrop): void {
    this.backdrop = value
    this.commit()
  }

  setRevealing(value: boolean): void {
    if (this.revealing === value) return
    this.revealing = value
    this.commit()
  }

  render(): void {
    const { context: ctx, canvas } = this
    ctx.save()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    this.drawBackdrop(ctx)
    if (this.baseImage) {
      ctx.drawImage(this.baseImage, 0, 0, canvas.width, canvas.height)
    }
    if (this.overlayImage) this.drawOverlay(ctx, this.overlayImage)
    if (this.foregroundImage) {
      ctx.drawImage(this.foregroundImage, 0, 0, canvas.width, canvas.height)
    }
    ctx.restore()
  }

  reset(): void {
    this.transform = copyTransform(DEFAULT_TRANSFORM)
    this.revealStrength = 1
    this.backdrop = 'light'
    this.revealing = false
    this.commit()
  }

  async toPngBlob(): Promise<Blob> {
    this.render()
    return await new Promise<Blob>((resolve, reject) => {
      this.canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('PNG export failed.'))
      }, 'image/png')
    })
  }

  async downloadPng(filename = 'kakushie.png'): Promise<void> {
    const blob = await this.toPngBlob()
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename.toLowerCase().endsWith('.png') ? filename : `${filename}.png`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown)
    this.canvas.removeEventListener('pointermove', this.handlePointerMove)
    this.canvas.removeEventListener('pointerup', this.handlePointerUp)
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp)
    this.closeImage(this.baseImage)
    this.closeImage(this.overlayImage)
    this.closeImage(this.foregroundImage)
  }

  private commit(): void {
    this.render()
    this.onChange?.(this.getSnapshot())
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const { width, height } = this.canvas
    if (this.backdrop !== 'checker') {
      ctx.fillStyle = this.backdrop === 'dark' ? '#141519' : '#ffffff'
      ctx.fillRect(0, 0, width, height)
      return
    }
    const size = Math.max(16, Math.round(Math.min(width, height) / 32))
    ctx.fillStyle = '#f4f4f4'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#d8d8d8'
    for (let y = 0; y < height; y += size) {
      for (let x = (y / size) % 2 === 0 ? 0 : size; x < width; x += size * 2) {
        ctx.fillRect(x, y, size, size)
      }
    }
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, image: LoadedImage): void {
    const canvasShortSide = Math.min(this.canvas.width, this.canvas.height)
    const naturalShortSide = Math.min(image.width, image.height)
    const scale = (canvasShortSide / naturalShortSide) * this.transform.scale
    const visibleFactor = this.revealing ? 1 : 1 - this.revealStrength

    ctx.save()
    ctx.translate(this.transform.x * this.canvas.width, this.transform.y * this.canvas.height)
    ctx.rotate((this.transform.rotation * Math.PI) / 180)
    ctx.globalAlpha = this.transform.opacity * visibleFactor
    ctx.drawImage(image, (-image.width * scale) / 2, (-image.height * scale) / 2, image.width * scale, image.height * scale)
    ctx.restore()
  }

  private resizeForBase(image: LoadedImage): void {
    const ratio = Math.min(1, this.maxDimension / Math.max(image.width, image.height))
    this.canvas.width = Math.max(1, Math.round(image.width * ratio))
    this.canvas.height = Math.max(1, Math.round(image.height * ratio))
  }

  private replaceImage(kind: 'base' | 'overlay' | 'foreground', image: LoadedImage | null): void {
    const previous = kind === 'base'
      ? this.baseImage
      : kind === 'overlay'
        ? this.overlayImage
        : this.foregroundImage
    if (kind === 'base') this.baseImage = image
    else if (kind === 'overlay') this.overlayImage = image
    else this.foregroundImage = image
    this.closeImage(previous)
  }

  private closeImage(image: LoadedImage | null): void {
    if (image && 'close' in image && typeof image.close === 'function') image.close()
  }

  private assertImageFile(file: File): void {
    if (!file.type.startsWith('image/')) throw new TypeError('Please select an image file.')
  }

  private async decodeFile(file: Blob): Promise<LoadedImage> {
    if ('createImageBitmap' in window) return await createImageBitmap(file)
    const url = URL.createObjectURL(file)
    try {
      return await this.decodeUrl(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  private async decodeUrl(url: string): Promise<HTMLImageElement> {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('The image could not be decoded.'))
      image.src = url
    })
  }

  private normaliseRotation(value: number): number {
    return ((value + 180) % 360 + 360) % 360 - 180
  }

  private pointerPosition(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: (event.clientX - rect.left) / Math.max(1, rect.width),
      y: (event.clientY - rect.top) / Math.max(1, rect.height),
    }
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (!this.overlayImage || event.button !== 0) return
    const point = this.pointerPosition(event)
    this.activePointerId = event.pointerId
    this.dragOffset = {
      x: point.x - this.transform.x,
      y: point.y - this.transform.y,
    }
    this.canvas.setPointerCapture(event.pointerId)
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId) return
    const point = this.pointerPosition(event)
    this.setTransform({
      x: point.x - this.dragOffset.x,
      y: point.y - this.dragOffset.y,
    })
  }

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId) return
    this.activePointerId = null
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId)
    }
  }
}

export type { Backdrop, EditorSnapshot, LayerTransform } from './types'
