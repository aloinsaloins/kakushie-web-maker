import { SAMPLE_ASSETS } from './sampleAssets'
import { type Backdrop, type EditorSnapshot } from './types'
import { applyXTransparencyEffect, encodePng8, type XExportFormat } from './xExport'

export interface CanvasEditorOptions {
  onChange?: (snapshot: EditorSnapshot) => void
  maxDimension?: number
}

type LoadedImage = CanvasImageSource & { width: number; height: number }

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export class CanvasEditor {
  readonly canvas: HTMLCanvasElement

  private readonly context: CanvasRenderingContext2D
  private readonly maxDimension: number
  private onChange?: (snapshot: EditorSnapshot) => void
  private revealStrength = 1
  private backdrop: Backdrop = 'light'
  private revealing = false
  private baseImage: LoadedImage | null = null
  private hiddenImage: LoadedImage | null = null
  private foregroundImage: LoadedImage | null = null
  private hiddenForegroundImage: LoadedImage | null = null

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
    this.render()
  }

  getSnapshot(): EditorSnapshot {
    return {
      revealStrength: this.revealStrength,
      backdrop: this.backdrop,
      revealing: this.revealing,
      hasBaseImage: this.baseImage !== null,
      hasHiddenImage: this.hiddenImage !== null,
      hasForegroundImage: this.foregroundImage !== null,
      hasHiddenForegroundImage: this.hiddenForegroundImage !== null,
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

  async loadHiddenFile(file: File): Promise<void> {
    this.assertImageFile(file)
    const image = await this.decodeFile(file)
    this.replaceImage('hidden', image)
    this.replaceImage('hiddenForeground', null)
    this.commit()
  }

  async loadHiddenForegroundBlob(blob: Blob): Promise<void> {
    const image = await this.decodeFile(blob)
    this.replaceImage('hiddenForeground', image)
    this.commit()
  }

  clearForeground(): void {
    this.replaceImage('foreground', null)
    this.commit()
  }

  async loadSample(): Promise<void> {
    const [base, foreground, hidden, hiddenForeground] = await Promise.all([
      this.decodeUrl(SAMPLE_ASSETS.base),
      this.decodeUrl(SAMPLE_ASSETS.foreground),
      this.decodeUrl(SAMPLE_ASSETS.hidden),
      this.decodeUrl(SAMPLE_ASSETS.hiddenForeground),
    ])
    this.replaceImage('base', base)
    this.replaceImage('foreground', foreground)
    this.replaceImage('hidden', hidden)
    this.replaceImage('hiddenForeground', hiddenForeground)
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
    const { context: ctx, canvas } = this
    ctx.save()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    this.drawBackdrop(ctx)
    if (this.foregroundImage && this.hiddenForegroundImage) {
      const target = this.revealing ? this.hiddenForegroundImage : this.foregroundImage
      ctx.drawImage(target, 0, 0, canvas.width, canvas.height)
    } else if (this.foregroundImage) {
      ctx.drawImage(this.foregroundImage, 0, 0, canvas.width, canvas.height)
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
    if (!this.baseImage) throw new Error('先にベース画像を読み込んでください。')
    if (!this.foregroundImage || !this.hiddenForegroundImage) throw new Error('先にONNXで2枚の被写体を切り抜いてください。')

    const composite = this.makeOffscreenCanvas()
    const compositeContext = composite.getContext('2d')
    const backgroundMask = this.makeOffscreenCanvas()
    const backgroundMaskContext = backgroundMask.getContext('2d')
    if (!compositeContext || !backgroundMaskContext) throw new Error('X向け画像を作成できませんでした。')

    compositeContext.drawImage(this.hiddenForegroundImage, 0, 0, composite.width, composite.height)
    compositeContext.drawImage(this.foregroundImage, 0, 0, composite.width, composite.height)
    backgroundMaskContext.globalAlpha = this.revealStrength
    backgroundMaskContext.drawImage(this.hiddenForegroundImage, 0, 0, backgroundMask.width, backgroundMask.height)
    backgroundMaskContext.globalAlpha = 1
    const foregroundMask = this.makeOffscreenCanvas()
    const foregroundContext = foregroundMask.getContext('2d')
    if (!foregroundContext) throw new Error('前景マスクを作成できませんでした。')
    foregroundContext.drawImage(this.foregroundImage, 0, 0, foregroundMask.width, foregroundMask.height)

    return applyXTransparencyEffect(
      compositeContext.getImageData(0, 0, composite.width, composite.height),
      backgroundMaskContext.getImageData(0, 0, backgroundMask.width, backgroundMask.height),
      foregroundContext.getImageData(0, 0, foregroundMask.width, foregroundMask.height),
    )
  }

  async toXEffectPngBlob(format: XExportFormat = 'png8'): Promise<Blob> {
    const image = this.createXEffectImageData()
    if (format === 'png8') return await encodePng8(image)
    const output = this.makeOffscreenCanvas()
    const context = output.getContext('2d')
    if (!context) throw new Error('X向け画像を作成できませんでした。')
    context.putImageData(image, 0, 0)
    return await this.canvasToBlob(output)
  }

  async downloadXEffectPng(format: XExportFormat = 'png8', filename = 'kakushie-x.png'): Promise<void> {
    const blob = await this.toXEffectPngBlob(format)
    this.downloadBlob(blob, filename)
  }

  destroy(): void {
    this.closeImage(this.baseImage)
    this.closeImage(this.hiddenImage)
    this.closeImage(this.foregroundImage)
    this.closeImage(this.hiddenForegroundImage)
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

  private makeOffscreenCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas')
    canvas.width = this.canvas.width
    canvas.height = this.canvas.height
    return canvas
  }

  private async canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('PNG export failed.'))
      }, 'image/png')
    })
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename.toLowerCase().endsWith('.png') ? filename : `${filename}.png`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  private resizeForBase(image: LoadedImage): void {
    const ratio = Math.min(1, this.maxDimension / Math.max(image.width, image.height))
    this.canvas.width = Math.max(1, Math.round(image.width * ratio))
    this.canvas.height = Math.max(1, Math.round(image.height * ratio))
  }

  private replaceImage(kind: 'base' | 'hidden' | 'foreground' | 'hiddenForeground', image: LoadedImage | null): void {
    const previous = kind === 'base'
      ? this.baseImage
      : kind === 'hidden'
        ? this.hiddenImage
        : kind === 'foreground'
          ? this.foregroundImage
          : this.hiddenForegroundImage
    if (kind === 'base') this.baseImage = image
    else if (kind === 'hidden') this.hiddenImage = image
    else if (kind === 'foreground') this.foregroundImage = image
    else this.hiddenForegroundImage = image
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
