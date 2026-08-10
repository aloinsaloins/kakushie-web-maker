import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CanvasEditor } from '../src/editor'
import { DEFAULT_TRANSFORM } from '../src/types'

interface ContextRecorder {
  clearRect: ReturnType<typeof vi.fn>
  drawImage: ReturnType<typeof vi.fn>
  fillRect: ReturnType<typeof vi.fn>
  globalAlpha: number
  fillStyle: string
  restore: ReturnType<typeof vi.fn>
  rotate: ReturnType<typeof vi.fn>
  save: ReturnType<typeof vi.fn>
  translate: ReturnType<typeof vi.fn>
}

interface CanvasRecorder {
  canvas: HTMLCanvasElement
  context: ContextRecorder
  toBlob: ReturnType<typeof vi.fn>
}

const makeCanvas = (): CanvasRecorder => {
  const context: ContextRecorder = {
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    globalAlpha: 1,
    fillStyle: '',
    restore: vi.fn(),
    rotate: vi.fn(),
    save: vi.fn(),
    translate: vi.fn(),
  }
  const listeners = new Map<string, EventListenerOrEventListenerObject>()
  const toBlob = vi.fn(
    (callback: BlobCallback, type?: string) => callback(new Blob(['png'], { type })),
  )
  const canvas = {
    width: 0,
    height: 0,
    style: {} as CSSStyleDeclaration,
    addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
      listeners.set(type, listener)
    }),
    removeEventListener: vi.fn(),
    getContext: vi.fn(() => context),
    getBoundingClientRect: vi.fn(() => ({
      bottom: 1200,
      height: 1200,
      left: 0,
      right: 1200,
      top: 0,
      width: 1200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })),
    hasPointerCapture: vi.fn(() => false),
    releasePointerCapture: vi.fn(),
    setPointerCapture: vi.fn(),
    toBlob,
  } as unknown as HTMLCanvasElement

  return { canvas, context, toBlob }
}

describe('CanvasEditor', () => {
  beforeEach(() => {
    const createImageBitmap = vi.fn(async () => ({ width: 640, height: 480 }))
    vi.stubGlobal('createImageBitmap', createImageBitmap)
    vi.stubGlobal('window', { createImageBitmap })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('initialises an empty canvas and exposes an isolated snapshot', () => {
    const { canvas } = makeCanvas()
    const editor = new CanvasEditor(canvas)

    expect(canvas.width).toBe(1200)
    expect(canvas.height).toBe(1200)
    expect(canvas.style.touchAction).toBe('none')
    expect(editor.getSnapshot()).toEqual({
      transform: DEFAULT_TRANSFORM,
      revealStrength: 1,
      backdrop: 'light',
      revealing: false,
      hasBaseImage: false,
      hasOverlayImage: false,
      hasForegroundImage: false,
    })

    const snapshot = editor.getSnapshot()
    snapshot.transform.x = 0
    expect(editor.getSnapshot().transform.x).toBe(DEFAULT_TRANSFORM.x)
  })

  it('clamps transform values and normalises rotation', () => {
    const { canvas } = makeCanvas()
    const editor = new CanvasEditor(canvas)

    editor.setTransform({ x: -10, y: 10, scale: 0, rotation: 540, opacity: 2 })

    expect(editor.getSnapshot().transform).toEqual({
      x: -1,
      y: 2,
      scale: 0.02,
      rotation: -180,
      opacity: 1,
    })

    editor.setTransform({ rotation: -181, opacity: -1, scale: 8 })
    expect(editor.getSnapshot().transform).toMatchObject({
      rotation: 179,
      opacity: 0,
      scale: 5,
    })
  })

  it('clamps reveal strength and changes backdrop state', () => {
    const { canvas, context } = makeCanvas()
    const editor = new CanvasEditor(canvas)

    editor.setRevealStrength(4)
    editor.setBackdrop('dark')
    expect(editor.getSnapshot()).toMatchObject({ revealStrength: 1, backdrop: 'dark' })
    expect(context.fillStyle).toBe('#141519')

    editor.setRevealStrength(-2)
    editor.setBackdrop('checker')
    expect(editor.getSnapshot()).toMatchObject({ revealStrength: 0, backdrop: 'checker' })
    expect(context.fillRect.mock.calls.length).toBeGreaterThan(2)
  })

  it('uses reveal mode to switch the overlay from hidden to visible', async () => {
    const { canvas, context } = makeCanvas()
    const editor = new CanvasEditor(canvas)
    await editor.loadOverlayFile(new File(['overlay'], 'overlay.png', { type: 'image/png' }))

    editor.setRevealStrength(0.75)
    editor.setTransform({ opacity: 0.8 })
    expect(context.globalAlpha).toBeCloseTo(0.2)

    editor.setRevealing(true)
    expect(editor.getSnapshot().revealing).toBe(true)
    expect(context.globalAlpha).toBeCloseTo(0.8)
  })

  it('resets all editable state to defaults and emits the new snapshot', () => {
    const { canvas } = makeCanvas()
    const onChange = vi.fn()
    const editor = new CanvasEditor(canvas, { onChange })
    editor.setTransform({ x: 1.5, rotation: 72, opacity: 0.1 })
    editor.setRevealStrength(0.25)
    editor.setBackdrop('checker')
    editor.setRevealing(true)

    editor.reset()

    expect(editor.getSnapshot()).toMatchObject({
      transform: DEFAULT_TRANSFORM,
      revealStrength: 1,
      backdrop: 'light',
      revealing: false,
    })
    expect(onChange).toHaveBeenLastCalledWith(editor.getSnapshot())
  })

  it('rejects non-image files before attempting to decode them', async () => {
    const { canvas } = makeCanvas()
    const editor = new CanvasEditor(canvas)

    await expect(
      editor.loadBaseFile(new File(['text'], 'notes.txt', { type: 'text/plain' })),
    ).rejects.toThrowError(new TypeError('Please select an image file.'))
    expect(createImageBitmap).not.toHaveBeenCalled()
    expect(editor.getSnapshot().hasBaseImage).toBe(false)
  })

  it('loads image files, resizes the canvas, and exports a PNG Blob', async () => {
    const { canvas, toBlob } = makeCanvas()
    const editor = new CanvasEditor(canvas, { maxDimension: 320 })

    await editor.loadBaseFile(new File(['image'], 'photo.jpeg', { type: 'image/jpeg' }))
    const blob = await editor.toPngBlob()

    expect(editor.getSnapshot().hasBaseImage).toBe(true)
    expect(canvas.width).toBe(320)
    expect(canvas.height).toBe(240)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png')
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toBe('image/png')
  })

  it('draws the AI cutout in front of the reveal layer', async () => {
    const { canvas, context } = makeCanvas()
    vi.stubGlobal('createImageBitmap', vi.fn(async (blob: Blob) => ({
      width: 640,
      height: 480,
      label: blob instanceof File ? blob.name : 'foreground.png',
    })))
    const editor = new CanvasEditor(canvas)

    await editor.loadBaseFile(new File(['base'], 'base.png', { type: 'image/png' }))
    await editor.loadOverlayFile(new File(['wing'], 'wing.png', { type: 'image/png' }))
    await editor.loadForegroundBlob(new Blob(['cutout'], { type: 'image/png' }))
    editor.setRevealing(true)
    context.drawImage.mockClear()
    editor.render()

    expect(editor.getSnapshot().hasForegroundImage).toBe(true)
    expect(context.drawImage.mock.calls.map(([image]) => (image as { label: string }).label)).toEqual([
      'base.png',
      'wing.png',
      'foreground.png',
    ])
  })

  it('draws the hidden layer above the cutout only during front inspection', async () => {
    const { canvas, context } = makeCanvas()
    vi.stubGlobal('createImageBitmap', vi.fn(async (blob: Blob) => ({
      width: 640,
      height: 480,
      label: blob instanceof File ? blob.name : 'foreground.png',
    })))
    const editor = new CanvasEditor(canvas)

    await editor.loadBaseFile(new File(['base'], 'base.png', { type: 'image/png' }))
    await editor.loadOverlayFile(new File(['wing'], 'wing.png', { type: 'image/png' }))
    await editor.loadForegroundBlob(new Blob(['cutout'], { type: 'image/png' }))
    editor.setRevealing(true, true)
    context.drawImage.mockClear()
    editor.render()

    expect(context.drawImage.mock.calls.map(([image]) => (image as { label: string }).label)).toEqual([
      'base.png',
      'foreground.png',
      'wing.png',
    ])
  })

  it('accepts a processed transparent Blob as the hidden layer', async () => {
    const { canvas } = makeCanvas()
    const editor = new CanvasEditor(canvas)

    await editor.loadOverlayBlob(new Blob(['transparent overlay'], { type: 'image/png' }))

    expect(editor.getSnapshot().hasOverlayImage).toBe(true)
  })

  it('draws the processed hidden layer with reveal alpha after both images are cut out', async () => {
    const { canvas, context } = makeCanvas()
    vi.stubGlobal('createImageBitmap', vi.fn(async (blob: Blob) => ({
      width: 640,
      height: 480,
      label: blob instanceof File ? blob.name : 'blob.png',
    })))
    const editor = new CanvasEditor(canvas)

    await editor.loadBaseFile(new File(['base'], 'base-original.png', { type: 'image/png' }))
    await editor.loadOverlayFile(new File(['overlay'], 'overlay-original.png', { type: 'image/png' }))
    await editor.loadForegroundBlob(new File(['cutout'], 'base-cutout.png', { type: 'image/png' }))
    await editor.loadOverlayBlob(new File(['cutout'], 'overlay-cutout.png', { type: 'image/png' }))

    const draws: Array<{ alpha: number; label: string }> = []
    context.drawImage.mockImplementation((image: { label: string }) => {
      draws.push({ alpha: context.globalAlpha, label: image.label })
    })
    editor.setRevealing(true)
    draws.length = 0
    editor.render()

    expect(editor.getSnapshot()).toMatchObject({
      hasBaseImage: true,
      hasOverlayImage: true,
      hasForegroundImage: true,
      revealing: true,
    })
    expect(draws.map(({ label }) => label)).toEqual([
      'base-original.png',
      'overlay-cutout.png',
      'base-cutout.png',
    ])
    expect(draws.find(({ label }) => label === 'overlay-cutout.png')?.alpha).toBeCloseTo(0.72)

    editor.setRevealing(false)
    draws.length = 0
    editor.render()
    expect(draws.find(({ label }) => label === 'overlay-cutout.png')?.alpha).toBe(0)
  })

  it('rejects PNG export when the browser returns no Blob', async () => {
    const { canvas, toBlob } = makeCanvas()
    toBlob.mockImplementation((callback: BlobCallback) => callback(null))
    const editor = new CanvasEditor(canvas)

    await expect(editor.toPngBlob()).rejects.toThrow('PNG export failed.')
  })
})
