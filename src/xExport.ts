import UPNG from 'upng-js'

export interface XEffectOptions {
  exposure?: number
}

export const X_EXPORT_LONG_EDGE = 2432

export const computeXExportDimensions = (
  width: number,
  height: number,
): { width: number; height: number } => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new RangeError('Image dimensions must be positive finite numbers.')
  }
  const scale = X_EXPORT_LONG_EDGE / Math.max(width, height)
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
]

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export const applyXTransparencyEffect = (
  composite: ImageData,
  backgroundMask: ImageData,
  foregroundMask?: ImageData,
  options: XEffectOptions = {},
): ImageData => {
  if (composite.width !== backgroundMask.width || composite.height !== backgroundMask.height) {
    throw new RangeError('Composite and mask dimensions must match.')
  }
  if (foregroundMask && (
    composite.width !== foregroundMask.width || composite.height !== foregroundMask.height
  )) {
    throw new RangeError('Composite and foreground dimensions must match.')
  }

  const exposure = clamp(options.exposure ?? 1.5, 0.5, 2)
  const pixels = new Uint8ClampedArray(composite.data)

  for (let y = 0; y < composite.height; y += 1) {
    for (let x = 0; x < composite.width; x += 1) {
      const offset = (y * composite.width + x) * 4
      const foregroundAlpha = foregroundMask?.data[offset + 3] ?? 0
      // ONNX cutouts commonly use 254 rather than 255 for pixels that are visually opaque.
      // Treat the mask as binary here; even a tiny positive effect would otherwise replace
      // the original subject color with a transparent/white dither pixel.
      if (foregroundAlpha >= 128) continue

      const maskStrength = backgroundMask.data[offset + 3] / 255
      if (maskStrength <= 0) continue

      // The reference effect keeps the source hue, boosts it for visibility, and
      // represents the hidden layer with an even 50% binary-alpha pattern.
      const targetOpacity = 0.5 * maskStrength
      const threshold = (BAYER_4X4[(y % 4) * 4 + (x % 4)] + 0.5) / 16
      pixels[offset] = clamp(Math.round(pixels[offset] * exposure), 0, 255)
      pixels[offset + 1] = clamp(Math.round(pixels[offset + 1] * exposure), 0, 255)
      pixels[offset + 2] = clamp(Math.round(pixels[offset + 2] * exposure), 0, 255)
      pixels[offset + 3] = threshold < targetOpacity ? 255 : 0
    }
  }

  return new ImageData(pixels, composite.width, composite.height)
}

export const encodePng8 = async (image: ImageData): Promise<Blob> => {
  const rgba = new Uint8Array(image.data)
  const firstPass = UPNG.encode([rgba.buffer], image.width, image.height, 256)
  // Match the public reference's canonical palette representation. A second pass
  // only normalizes palette/index choices; it does not introduce another visible
  // quantization step because the first pass has already reduced the image to PNG8.
  const decoded = UPNG.decode(firstPass)
  const normalizedRgba = UPNG.toRGBA8(decoded)[0]
  const png = UPNG.encode([normalizedRgba], image.width, image.height, 256)
  return new Blob([png], { type: 'image/png' })
}
