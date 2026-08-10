export interface ChromaKeyResult {
  applied: boolean
  borderGreenRatio: number
  data: Uint8ClampedArray
  keyedRatio: number
}

const isGreenScreenPixel = (red: number, green: number, blue: number): boolean => {
  const competitor = Math.max(red, blue)
  return green >= 70 && green - competitor >= 35 && green >= competitor * 1.2
}

export const chromaKeyGreen = (
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): ChromaKeyResult => {
  if (width <= 0 || height <= 0 || rgba.length !== width * height * 4) {
    throw new RangeError('RGBA dimensions do not match the pixel data.')
  }

  let borderGreen = 0
  let borderPixels = 0
  const sample = (x: number, y: number): void => {
    const offset = (y * width + x) * 4
    if (isGreenScreenPixel(rgba[offset], rgba[offset + 1], rgba[offset + 2])) borderGreen += 1
    borderPixels += 1
  }
  for (let x = 0; x < width; x += 1) {
    sample(x, 0)
    if (height > 1) sample(x, height - 1)
  }
  for (let y = 1; y < height - 1; y += 1) {
    sample(0, y)
    if (width > 1) sample(width - 1, y)
  }

  const borderGreenRatio = borderGreen / Math.max(1, borderPixels)
  const data = new Uint8ClampedArray(rgba)
  if (borderGreenRatio < 0.6) {
    return { applied: false, borderGreenRatio, data, keyedRatio: 0 }
  }

  let keyed = 0
  for (let offset = 0; offset < data.length; offset += 4) {
    const red = data[offset]
    const green = data[offset + 1]
    const blue = data[offset + 2]
    const dominance = green - Math.max(red, blue)
    if (!isGreenScreenPixel(red, green, blue)) continue
    const remainingAlpha = dominance >= 65 ? 0 : Math.max(0, Math.min(1, (65 - dominance) / 30))
    data[offset + 3] = Math.round(data[offset + 3] * remainingAlpha)
    if (data[offset + 3] < 128) keyed += 1
  }

  return {
    applied: true,
    borderGreenRatio,
    data,
    keyedRatio: keyed / (width * height),
  }
}

export const removeGreenScreen = async (blob: Blob): Promise<Blob | null> => {
  const image = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('緑背景を処理できませんでした。')
    context.drawImage(image, 0, 0)
    const source = context.getImageData(0, 0, canvas.width, canvas.height)
    const result = chromaKeyGreen(source.data, canvas.width, canvas.height)
    if (!result.applied) return null
    const outputPixels = new Uint8ClampedArray(result.data.length)
    outputPixels.set(result.data)
    context.putImageData(new ImageData(outputPixels, canvas.width, canvas.height), 0, 0)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((output) => {
        if (output) resolve(output)
        else reject(new Error('緑背景の透過PNGを作成できませんでした。'))
      }, 'image/png')
    })
  } finally {
    image.close()
  }
}
