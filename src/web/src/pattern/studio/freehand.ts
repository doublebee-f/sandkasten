// Freihand-Zeichnen im Musterstudio.
//
// Eigenentwicklung (keine Portierung). Eine Pointerbewegung liefert sehr viele
// Zwischenpunkte. Der Sandtisch braucht aber keine Millimeter-genaue
// Mausspur, sondern eine ruhige Linie: Punkte unterhalb eines Mindestabstands
// werden verworfen. Die Funktion ist bewusst rein und dadurch ohne Browser
// testbar; `StudioPreview.tsx` nutzt sie fuer die laufende Geste.

import type { StudioPoint } from './types'

/** Mindestabstand zweier gezeichneter Punkte in Millimetern. */
export const DRAW_MIN_DISTANCE = 1.5

/**
 * Punkt nur anhaengen, wenn er weit genug vom letzten entfernt ist.
 *
 * Bei zu kleinen Abstaenden wird derselbe Array zurueckgegeben, damit die
 * Vorschau nicht bei jeder Bewegung neu gezeichnet werden muss.
 */
export function appendDrawPoint(
  points: StudioPoint[],
  point: StudioPoint,
  minDistance = DRAW_MIN_DISTANCE,
): StudioPoint[] {
  const last = points[points.length - 1]
  if (last && Math.hypot(point.x - last.x, point.y - last.y) < minDistance) return points
  return [...points, point]
}
