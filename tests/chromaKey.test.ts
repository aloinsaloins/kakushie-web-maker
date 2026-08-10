import { describe, expect, it } from 'vitest'

import { chromaKeyGreen } from '../src/chromaKey'

describe('green-screen removal', () => {
  it('removes a green border while preserving a non-green subject', () => {
    const pixels = new Uint8ClampedArray([
      0, 180, 40, 255, 0, 180, 40, 255, 0, 180, 40, 255,
      0, 180, 40, 255, 125, 53, 216, 255, 0, 180, 40, 255,
      0, 180, 40, 255, 0, 180, 40, 255, 0, 180, 40, 255,
    ])

    const result = chromaKeyGreen(pixels, 3, 3)

    expect(result.applied).toBe(true)
    expect(result.borderGreenRatio).toBe(1)
    expect(result.data[3]).toBe(0)
    expect(result.data[19]).toBe(255)
  })

  it('does not alter ordinary images without a green border', () => {
    const pixels = new Uint8ClampedArray([
      220, 180, 140, 255, 220, 180, 140, 255,
      220, 180, 140, 255, 220, 180, 140, 255,
    ])

    const result = chromaKeyGreen(pixels, 2, 2)

    expect(result.applied).toBe(false)
    expect(result.data).toEqual(pixels)
  })
})
