export type Backdrop = 'light' | 'dark'

export interface EditorSnapshot {
  revealStrength: number
  backdrop: Backdrop
  revealing: boolean
  hasBaseImage: boolean
  hasForegroundImage: boolean
}
