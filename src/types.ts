export type Backdrop = 'light' | 'dark' | 'checker'

export interface LayerTransform {
  x: number
  y: number
  scale: number
  rotation: number
  opacity: number
}

export interface EditorSnapshot {
  transform: LayerTransform
  revealStrength: number
  backdrop: Backdrop
  revealing: boolean
  hasBaseImage: boolean
  hasOverlayImage: boolean
  hasForegroundImage: boolean
}

export const DEFAULT_TRANSFORM: LayerTransform = {
  x: 0.5,
  y: 0.5,
  scale: 0.7,
  rotation: 0,
  opacity: 0.72,
}
