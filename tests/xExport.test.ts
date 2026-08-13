import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import UPNG from 'upng-js'

import {
  applyXTransparencyEffect,
  computeXExportDimensions,
  encodePng8,
} from '../src/xExport'

class TestImageData {
  readonly colorSpace = 'srgb'
  readonly data: Uint8ClampedArray
  readonly width: number
  readonly height: number

  constructor(data: Uint8ClampedArray, width: number, height: number) {
    if (data.length !== width * height * 4) throw new RangeError('Invalid ImageData length')
    this.data = data
    this.width = width
    this.height = height
  }
}

const imageData = (
  width: number,
  height: number,
  pixel: (x: number, y: number) => readonly [number, number, number, number],
): ImageData => {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(pixel(x, y), (y * width + x) * 4)
    }
  }
  return new ImageData(data, width, height)
}

const readUint32 = (bytes: Uint8Array, offset: number): number => (
  bytes[offset] * 0x1000000
  + (bytes[offset + 1] << 16)
  + (bytes[offset + 2] << 8)
  + bytes[offset + 3]
)

interface PngChunk {
  type: string
  data: Uint8Array
}

const readChunks = (bytes: Uint8Array): PngChunk[] => {
  const chunks: PngChunk[] = []
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = readUint32(bytes, offset)
    const type = new TextDecoder().decode(bytes.subarray(offset + 4, offset + 8))
    chunks.push({ type, data: bytes.slice(offset + 8, offset + 8 + length) })
    offset += 12 + length
    if (type === 'IEND') break
  }
  return chunks
}

describe('X transparency effect', () => {
  beforeAll(() => {
    vi.stubGlobal('ImageData', TestImageData)
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('produces binary alpha values in the affected area', () => {
    const composite = imageData(4, 4, () => [128, 128, 128, 255])
    const background = imageData(4, 4, () => [0, 0, 0, 255])

    const result = applyXTransparencyEffect(composite, background, undefined, { exposure: 1 })
    const alpha = Array.from(result.data).filter((_, index) => index % 4 === 3)
    const colors = Array.from(result.data).filter((_, index) => index % 4 !== 3)

    expect(new Set(alpha)).toEqual(new Set([0, 255]))
    expect(alpha.filter((value) => value === 255)).toHaveLength(8)
    expect(colors.every((value) => value === 128)).toBe(true)
  })

  it('uses the deterministic 4x4 Bayer pattern at 50% regardless of color luminance', () => {
    const composite = imageData(4, 4, (x, y) => (
      (x + y) % 2 === 0 ? [8, 16, 32, 255] : [255, 255, 255, 255]
    ))
    const background = imageData(4, 4, () => [0, 0, 0, 255])

    const result = applyXTransparencyEffect(composite, background, undefined, { exposure: 1 })
    const alphaRows = Array.from({ length: 4 }, (_, y) => (
      Array.from({ length: 4 }, (_, x) => result.data[(y * 4 + x) * 4 + 3])
    ))

    expect(alphaRows).toEqual([
      [255, 0, 255, 0],
      [0, 255, 0, 255],
      [255, 0, 255, 0],
      [0, 255, 0, 255],
    ])
  })

  it('keeps fully opaque foreground pixels unchanged while preserving hidden-area color', () => {
    const composite = imageData(2, 1, (x) => x === 0
      ? [100, 120, 140, 255]
      : [32, 32, 32, 255])
    const background = imageData(2, 1, () => [0, 0, 0, 255])
    const foreground = imageData(2, 1, (x) => [0, 0, 0, x === 0 ? 255 : 0])

    const result = applyXTransparencyEffect(composite, background, foreground, { exposure: 1 })

    expect(Array.from(result.data.slice(0, 4))).toEqual([100, 120, 140, 255])
    expect(Array.from(result.data.slice(4, 8))).toEqual([32, 32, 32, 0])
  })

  it('matches the reference 1.5x color boost in the hidden area', () => {
    const composite = imageData(2, 1, (x) => x === 0
      ? [128, 128, 128, 255]
      : [0, 255, 0, 255])
    const background = imageData(2, 1, () => [0, 0, 0, 255])

    const result = applyXTransparencyEffect(composite, background)

    expect(Array.from(result.data.slice(0, 4))).toEqual([192, 192, 192, 255])
    expect(Array.from(result.data.slice(4, 8))).toEqual([0, 255, 0, 0])
  })

  it('keeps visually opaque ONNX foreground pixels whose alpha is 254', () => {
    const composite = imageData(1, 1, () => [214, 136, 53, 255])
    const background = imageData(1, 1, () => [255, 255, 255, 1])
    const foreground = imageData(1, 1, () => [214, 136, 53, 254])

    const result = applyXTransparencyEffect(composite, background, foreground, { exposure: 1 })

    expect(Array.from(result.data)).toEqual([214, 136, 53, 255])
  })

  it('rejects background and foreground masks with mismatched dimensions', () => {
    const composite = imageData(2, 2, () => [0, 0, 0, 255])
    const wrongSize = imageData(1, 1, () => [0, 0, 0, 255])

    expect(() => applyXTransparencyEffect(composite, wrongSize)).toThrow(
      'Composite and mask dimensions must match.',
    )
    expect(() => applyXTransparencyEffect(composite, composite, wrongSize)).toThrow(
      'Composite and foreground dimensions must match.',
    )
  })

  it('matches the reference 2432px long-edge export dimensions', () => {
    expect(computeXExportDimensions(1254, 1254)).toEqual({ width: 2432, height: 2432 })
    expect(computeXExportDimensions(1200, 800)).toEqual({ width: 2432, height: 1621 })
    expect(computeXExportDimensions(800, 1200)).toEqual({ width: 1621, height: 2432 })
    expect(() => computeXExportDimensions(0, 1200)).toThrow(
      'Image dimensions must be positive finite numbers.',
    )
  })

  it('encodes an indexed PNG8 with palette transparency', async () => {
    const source = imageData(16, 16, (x, y) => (x + y) % 2 === 0
      ? [255, 0, 0, 0]
      : [20, 140, 240, 255])

    const blob = await encodePng8(source)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const chunks = readChunks(bytes)
    const header = chunks.find(({ type }) => type === 'IHDR')
    const srgb = chunks.find(({ type }) => type === 'sRGB')
    const palette = chunks.find(({ type }) => type === 'PLTE')
    const transparency = chunks.find(({ type }) => type === 'tRNS')

    expect(blob.type).toBe('image/png')
    expect(Array.from(bytes.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    expect([1, 2, 4, 8]).toContain(header?.data[8])
    expect(header?.data[9]).toBe(3)
    expect(chunks.map(({ type }) => type)).toEqual([
      'IHDR',
      'sRGB',
      'PLTE',
      'tRNS',
      'IDAT',
      'IEND',
    ])
    expect(Array.from(srgb?.data ?? [])).toEqual([1])
    expect((palette?.data.length ?? 0) % 3).toBe(0)
    expect(palette?.data.length).toBeGreaterThanOrEqual(2 * 3)
    expect(palette?.data.length).toBeLessThanOrEqual(256 * 3)
    expect(transparency?.data).toHaveLength((palette?.data.length ?? 0) / 3)
    expect(transparency?.data[0]).toBe(0)
    expect(Array.from(transparency?.data.slice(1) ?? [])).toSatisfy(
      (values: number[]) => values.every((value) => value === 255),
    )
  })

  it('emits a canonical PNG8 that is stable after a UPNG decode/encode round trip', async () => {
    const source = imageData(32, 32, (x, y) => [
      (x * 17 + y * 3) % 256,
      (x * 5 + y * 19) % 256,
      (x * 23 + y * 7) % 256,
      (x + y) % 2 === 0 ? 255 : 0,
    ])

    const blob = await encodePng8(source)
    const first = new Uint8Array(await blob.arrayBuffer())
    const decoded = UPNG.decode(first.buffer)
    const rgba = UPNG.toRGBA8(decoded)[0]
    const second = new Uint8Array(UPNG.encode([rgba], decoded.width, decoded.height, 256))

    expect(second).toEqual(first)
  })
})
