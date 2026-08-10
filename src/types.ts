export type Backdrop = 'light' | 'dark' | 'checker'

export interface EditorSnapshot {
  revealStrength: number
  backdrop: Backdrop
  revealing: boolean
  hasBaseImage: boolean
  hasForegroundImage: boolean
}
