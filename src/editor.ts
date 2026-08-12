import { SAMPLE_ASSETS } from './sampleAssets'
import { type Backdrop, type EditorSnapshot } from './types'
import { applyXTransparencyEffect, encodePng8 } from './xExport'

export interface CanvasEditorOptions {
  onChange?: (snapshot: EditorSnapshot) => void
  maxDimension?: number
  revealCanvas?: HTMLCanvasElement
}

type LoadedImage = CanvasImageSource & { width: number; height: number }

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export class CanvasEditor {
  readonly canvas: HTMLCanvasElement

  private readonly context: CanvasRenderingContext2D
  private readonly revealCanvas?: HTMLCanvasElement
  private readonly revealContext?: CanvasRenderingContext2D
  private readonly maxDimension: number
  private onChange?: (snapshot: EditorSnapshot) => void
  private revealStrength = 1
  private backdrop: Backdrop = 'light'
  private revealing = false
  private baseImage: LoadedImage | null = null
  private foregroundImage: LoadedImage | null = null

  constructor(canvas: HTMLCanvasElement, options: CanvasEditorOptions = {}) {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('2D Canvas is not supported in this browser.')

    this.canvas = canvas
    this.context = context
    this.revealCanvas = options.revealCanvas
    this.revealContext = options.revealCanvas?.getContext('2d') ?? undefined
    if (options.revealCanvas && !this.revealContext) {
      throw new Error('2D Canvas is not supported in this browser.')
    }
    this.maxDimension = Math.max(256, options.maxDimension ?? 1800)
    this.onChange = options.onChange

    if (!canvas.width || !canvas.height) {
      canvas.width = 1200
      canvas.height = 1200
    }
    this.render()
  }

  getSnapshot(): EditorSnapshot {
    return {
      revealStrength: this.revealStrength,
      backdrop: this.backdrop,
      revealing: this.revealing,
      hasBaseImage: this.baseImage !== null,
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

  async loadForegroundBlob(blob: Blob): Promise<void> {
    const image = await this.decodeFile(blob)
    this.replaceImage('foreground', image)
    this.commit()
  }

  clearForeground(): void {
    this.replaceImage('foreground', null)
    this.commit()
  }

  async loadSample(): Promise<void> {
    const [base, foreground] = await Promise.all([
      this.decodeUrl(SAMPLE_ASSETS.base),
      this.decodeUrl(SAMPLE_ASSETS.foreground),
    ])
    this.replaceImage('base', base)
    this.replaceImage('foreground', foreground)
    this.resizeForBase(base)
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
    this.renderPreview(this.context, this.canvas, this.revealing)
    if (this.revealCanvas && this.revealContext) {
      this.renderPreview(this.revealContext, this.revealCanvas, true)
    }
  }

  private renderPreview(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    revealing: boolean,
  ): void {
    ctx.save()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    this.drawBackdrop(ctx, canvas)
    if (this.foregroundImage) {
      if (revealing && this.baseImage) {
        ctx.drawImage(this.baseImage, 0, 0, canvas.width, canvas.height)
      } else {
        if (this.baseImage && this.revealStrength < 1) {
          ctx.globalAlpha = 1 - this.revealStrength
          ctx.drawImage(this.baseImage, 0, 0, canvas.width, canvas.height)
          ctx.globalAlpha = 1
        }
        ctx.drawImage(this.foregroundImage, 0, 0, canvas.width, canvas.height)
      }
    } else if (this.baseImage) {
      ctx.drawImage(this.baseImage, 0, 0, canvas.width, canvas.height)
    }
    ctx.restore()
  }

  reset(): void {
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

  createXEffectImageData(): ImageData {
    if (!this.baseImage) throw new Error('先に完成画像を読み込んでください。')
    if (!this.foregroundImage) throw new Error('先にAIで被写体を切り抜いてください。')

    const composite = this.makeOffscreenCanvas()
    const compositeContext = composite.getContext('2d')
    const backgroundMask = this.makeOffscreenCanvas()
    const backgroundMaskContext = backgroundMask.getContext('2d')
    const foregroundMask = this.makeOffscreenCanvas()
    const foregroundContext = foregroundMask.getContext('2d')
    if (!compositeContext || !backgroundMaskContext || !foregroundContext) {
      throw new Error('X向け画像を作成できませんでした。')
    }

    compositeContext.drawImage(this.baseImage, 0, 0, composite.width, composite.height)

    backgroundMaskContext.globalAlpha = this.revealStrength
    backgroundMaskContext.fillStyle = '#ffffff'
    backgroundMaskContext.fillRect(0, 0, backgroundMask.width, backgroundMask.height)
    backgroundMaskContext.globalAlpha = 1
    backgroundMaskContext.globalCompositeOperation = 'destination-out'
    backgroundMaskContext.drawImage(
      this.foregroundImage,
      0,
      0,
      backgroundMask.width,
      backgroundMask.height,
    )
    backgroundMaskContext.globalCompositeOperation = 'source-over'

    foregroundContext.drawImage(
      this.foregroundImage,
      0,
      0,
      foregroundMask.width,
      foregroundMask.height,
    )

    return applyXTransparencyEffect(
      compositeContext.getImageData(0, 0, composite.width, composite.height),
      backgroundMaskContext.getImageData(0, 0, backgroundMask.width, backgroundMask.height),
      foregroundContext.getImageData(0, 0, foregroundMask.width, foregroundMask.height),
    )
  }

  async toXEffectPngBlob(): Promise<Blob> {
    return await encodePng8(this.createXEffectImageData())
  }

  async downloadXEffectPng(filename = 'kakushie-x-png8.png'): Promise<void> {
    const blob = await this.toXEffectPngBlob()
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename.toLowerCase().endsWith('.png') ? filename : `${filename}.png`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  destroy(): void {
    this.closeImage(this.baseImage)
    this.closeImage(this.foregroundImage)
  }

  private commit(): void {
    this.render()
    this.onChange?.(this.getSnapshot())
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
    const { width, height } = canvas
    ctx.fillStyle = this.backdrop === 'dark' ? '#141519' : '#ffffff'
    ctx.fillRect(0, 0, width, height)
  }

  private makeOffscreenCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas')
    canvas.width = this.canvas.width
    canvas.height = this.canvas.height
    return canvas
  }

  private resizeForBase(image: LoadedImage): void {
    const ratio = Math.min(1, this.maxDimension / Math.max(image.width, image.height))
    this.canvas.width = Math.max(1, Math.round(image.width * ratio))
    this.canvas.height = Math.max(1, Math.round(image.height * ratio))
    if (this.revealCanvas) {
      this.revealCanvas.width = this.canvas.width
      this.revealCanvas.height = this.canvas.height
    }
  }

  private replaceImage(kind: 'base' | 'foreground', image: LoadedImage | null): void {
    const previous = kind === 'base' ? this.baseImage : this.foregroundImage
    if (kind === 'base') this.baseImage = image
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

}

export type { Backdrop, EditorSnapshot } from './types'
