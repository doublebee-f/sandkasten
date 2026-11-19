// React-Zugriff auf die einstellbare Sand-Optik.
//
// Eigenentwicklung (keine Portierung). Der Hook sorgt nur dafuer, dass alle
// Canvas-Ansichten neu zeichnen, wenn ein Regler bewegt wurde. Die Werte selbst
// liegen in `ui/sandStyle.ts`, damit auch der reine Renderer ohne React
// darauf zugreifen kann.

import { useEffect, useState } from 'react'
import { getSandStyle, subscribeSandStyle } from '../ui/sandStyle'
import type { SandStyle } from '../ui/sandStyle'

export function useSandStyle(): SandStyle {
  const [style, setStyle] = useState(getSandStyle)

  useEffect(() => subscribeSandStyle(() => setStyle(getSandStyle())), [])

  return style
}
