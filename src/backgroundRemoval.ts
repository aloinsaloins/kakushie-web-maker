export interface BackgroundRemovalProgress {
  asset: string
  current: number
  total: number
  percent: number
}

export type BackgroundRemovalProgressHandler = (progress: BackgroundRemovalProgress) => void

export interface AlphaSummary {
  pixels: number
  transparentRatio: number
  visibleRatio: number
}

export const progressPercent = (current: number, total: number): number => {
  if (!Number.isFinite(current) || !Number.isFinite(total) || total <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((current / total) * 100)))
}

export const summariseAlpha = (rgba: ArrayLike<number>): AlphaSummary => {
  if (rgba.length % 4 !== 0) throw new RangeError('RGBA data length must be divisible by four.')
  const pixels = rgba.length / 4
  if (pixels === 0) return { pixels: 0, transparentRatio: 1, visibleRatio: 0 }
  let transparent = 0
  let visible = 0
  for (let offset = 3; offset < rgba.length; offset += 4) {
    if (rgba[offset] <= 8) transparent += 1
    if (rgba[offset] >= 16) visible += 1
  }
  return {
    pixels,
    transparentRatio: transparent / pixels,
    visibleRatio: visible / pixels,
  }
}

export const isUsableCutout = (summary: AlphaSummary): boolean =>
  summary.pixels > 0 && summary.visibleRatio >= 0.001 && summary.transparentRatio >= 0.001

export const inspectImageAlpha = async (blob: Blob): Promise<AlphaSummary> => {
  const image = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('画像の透明度を確認できませんでした。')
    context.drawImage(image, 0, 0)
    return summariseAlpha(context.getImageData(0, 0, canvas.width, canvas.height).data)
  } finally {
    image.close()
  }
}

export const removeBackgroundOnDevice = async (
  image: File,
  onProgress?: BackgroundRemovalProgressHandler,
): Promise<Blob> => {
  if (!image.type.startsWith('image/')) throw new TypeError('画像ファイルを選択してください。')

  const { removeBackground } = await import('@imgly/background-removal')
  return await removeBackground(image, {
    device: 'cpu',
    model: 'isnet_quint8',
    output: {
      format: 'image/png',
      quality: 1,
    },
    progress: (asset: string, current: number, total: number) => {
      onProgress?.({
        asset,
        current,
        total,
        percent: progressPercent(current, total),
      })
    },
  })
}
