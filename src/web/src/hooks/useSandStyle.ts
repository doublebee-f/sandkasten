// React-Zugriff auf die einstellbare Sand-Optik.
//
// Eigenentwicklung (keine Portierung). Der Hook verbindet React mit dem
// kleinen Store in `ui/sandStyle.ts`. `useSyncExternalStore` ist der dafür
// vorgesehene React-Hook: Er liest beim Rendern den aktuellen Wert und abonniert
// Änderungen zuverlässig, auch wenn mehrere Canvas-Ansichten gleichzeitig
// neu zeichnen müssen. Die Werte selbst liegen im Store, damit auch der reine
// Renderer ohne React darauf zugreifen kann.

import { useSyncExternalStore } from 'react'
import { getSandStyle, subscribeSandStyle } from '../ui/sandStyle'
import type { SandStyle } from '../ui/sandStyle'

export function useSandStyle(): SandStyle {
  // Der dritte Parameter ist der Server-Snapshot: Die App wird in Tests und
  // beim Prerendern auch ohne Browser gerendert, dort gibt es keine Abo-Callbacks.
  return useSyncExternalStore(subscribeSandStyle, getSandStyle, getSandStyle)
}
