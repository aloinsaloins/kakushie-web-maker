export interface XEffectOptions {
  exposure?: number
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

const crcTable = new Uint32Array(256).map((_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  }
  return value >>> 0
})

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const uint32 = (value: number): Uint8Array => new Uint8Array([
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
])

const pngChunk = (type: string, data: Uint8Array): Uint8Array => {
  const typeBytes = new TextEncoder().encode(type)
  const body = new Uint8Array(typeBytes.length + data.length)
  body.set(typeBytes)
  body.set(data, typeBytes.length)
  const chunk = new Uint8Array(12 + data.length)
  chunk.set(uint32(data.length), 0)
  chunk.set(body, 4)
  chunk.set(uint32(crc32(body)), 8 + data.length)
  return chunk
}

const joinBytes = (parts: Uint8Array[]): Uint8Array => {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

export const encodePng8 = async (image: ImageData): Promise<Blob> => {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('このブラウザはPNG8圧縮に対応していません。')
  }

  // One transparent entry plus a compact 7 x 8 x 4 RGB palette (225 entries total).
  const palette = new Uint8Array(225 * 3)
  const transparency = new Uint8Array(225).fill(255)
  transparency[0] = 0
  for (let red = 0; red < 7; red += 1) {
    for (let green = 0; green < 8; green += 1) {
      for (let blue = 0; blue < 4; blue += 1) {
        const index = 1 + (red * 8 + green) * 4 + blue
        palette[index * 3] = Math.round((red / 6) * 255)
        palette[index * 3 + 1] = Math.round((green / 7) * 255)
        palette[index * 3 + 2] = Math.round((blue / 3) * 255)
      }
    }
  }

  const rows = new Uint8Array((image.width + 1) * image.height)
  for (let y = 0; y < image.height; y += 1) {
    const rowOffset = y * (image.width + 1)
    rows[rowOffset] = 0
    for (let x = 0; x < image.width; x += 1) {
      const source = (y * image.width + x) * 4
      if (image.data[source + 3] < 128) {
        rows[rowOffset + x + 1] = 0
        continue
      }
      const red = Math.round((image.data[source] / 255) * 6)
      const green = Math.round((image.data[source + 1] / 255) * 7)
      const blue = Math.round((image.data[source + 2] / 255) * 3)
      rows[rowOffset + x + 1] = 1 + (red * 8 + green) * 4 + blue
    }
  }

  const compressed = new Uint8Array(await new Response(
    new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate')),
  ).arrayBuffer())
  const header = new Uint8Array(13)
  header.set(uint32(image.width), 0)
  header.set(uint32(image.height), 4)
  header.set([8, 3, 0, 0, 0], 8)

  const png = joinBytes([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('PLTE', palette),
    pngChunk('tRNS', transparency),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', new Uint8Array()),
  ])
  const pngBuffer = new Uint8Array(png.length)
  pngBuffer.set(png)
  return new Blob([pngBuffer.buffer], { type: 'image/png' })
}
