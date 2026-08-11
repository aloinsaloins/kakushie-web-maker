import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@imgly/background-removal', () => ({
  removeBackground: vi.fn(),
}))

import { removeBackground } from '@imgly/background-removal'
import {
  isUsableCutout,
  progressPercent,
  removeBackgroundOnDevice,
  summariseAlpha,
} from '../src/backgroundRemoval'

const removeBackgroundMock = vi.mocked(removeBackground)

describe('background removal', () => {
  beforeEach(() => {
    removeBackgroundMock.mockReset()
  })

  it('normalises download progress', () => {
    expect(progressPercent(20, 40)).toBe(50)
    expect(progressPercent(80, 40)).toBe(100)
    expect(progressPercent(-1, 40)).toBe(0)
    expect(progressPercent(1, 0)).toBe(0)
  })

  it('runs the lightweight quantized ONNX model on-device and reports progress', async () => {
    const result = new Blob(['foreground'], { type: 'image/png' })
    removeBackgroundMock.mockImplementation(async (_image, config) => {
      config?.progress?.('models/isnet_quint8', 20, 40)
      return result
    })
    const progress = vi.fn()
    const input = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })

    await expect(removeBackgroundOnDevice(input, progress)).resolves.toBe(result)
    expect(removeBackgroundMock).toHaveBeenCalledWith(input, expect.objectContaining({
      device: 'cpu',
      model: 'isnet_quint8',
      output: { format: 'image/png', quality: 1 },
    }))
    expect(progress).toHaveBeenCalledWith({
      asset: 'models/isnet_quint8',
      current: 20,
      total: 40,
      percent: 50,
    })
  })

  it('rejects non-image input before loading the model', async () => {
    const input = new File(['text'], 'notes.txt', { type: 'text/plain' })

    await expect(removeBackgroundOnDevice(input)).rejects.toThrow('画像ファイルを選択してください。')
    expect(removeBackgroundMock).not.toHaveBeenCalled()
  })

  it('rejects empty and fully opaque AI cutouts while accepting useful transparency', () => {
    const empty = summariseAlpha(new Uint8ClampedArray([10, 20, 30, 0, 10, 20, 30, 0]))
    const opaque = summariseAlpha(new Uint8ClampedArray([10, 20, 30, 255, 10, 20, 30, 255]))
    const useful = summariseAlpha(new Uint8ClampedArray([10, 20, 30, 0, 10, 20, 30, 255]))

    expect(isUsableCutout(empty)).toBe(false)
    expect(isUsableCutout(opaque)).toBe(false)
    expect(isUsableCutout(useful)).toBe(true)
    expect(useful).toEqual({ pixels: 2, transparentRatio: 0.5, visibleRatio: 0.5 })
  })

  it('rejects malformed RGBA data', () => {
    expect(() => summariseAlpha(new Uint8Array([0, 0, 0]))).toThrow(RangeError)
  })
})
