export type Backdrop = 'light' | 'dark' | 'checker'

export interface EditorSnapshot {
  revealStrength: number
  backdrop: Backdrop
  revealing: boolean
  hasBaseImage: boolean
  hasHiddenImage: boolean
  hasForegroundImage: boolean
  hasHiddenForegroundImage: boolean
}
