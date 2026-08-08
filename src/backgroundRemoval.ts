export interface BackgroundRemovalProgress {
  asset: string
  current: number
  total: number
  percent: number
}

export type BackgroundRemovalProgressHandler = (progress: BackgroundRemovalProgress) => void

export const progressPercent = (current: number, total: number): number => {
  if (!Number.isFinite(current) || !Number.isFinite(total) || total <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((current / total) * 100)))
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
