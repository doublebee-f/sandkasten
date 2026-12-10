// Single-Stroke-Vektorschrift fuer das Musterstudio.
//
// Eigenentwicklung (keine Portierung). Der Sandify-Ansatz mit `opentype.js`
// und TTF-Dateien (`original-source/sandify/src/features/fonts/fontsSlice.js`)
// wurde bewusst nicht uebernommen: Die Web-App bleibt ohne zusaetzliche
// Abhaengigkeit und ohne Font-Assets, und der Werkzeugweg braucht keine
// Fuellflaechen, sondern nur Linien.
//
// Jeder Buchstabe ist eine Folge von Linienzuegen. Da der Sandtisch keine
// Stift anodebung kennt, werden Zuege ueber bereits gezeichnete Wege
// zurueckgefuehrt ("Retrace"). Vor allen Buchstaben liegt eine gemeinsame
// Grundlinie; damit bleibt der Weg zwischen zwei Zeichen unsichtbar, weil er
// auf dieser Linie zuruecklauft.

import type { Vertex } from '../../geometry'

/** Maximale Textlaenge - schuetz vor versehentlich riesigen Werkzeugwegen. */
export const MAX_TEXT_LENGTH = 60

interface Glyph {
  /** Breite in Schrifthoehen (0..1 = eine Schriftheoehe). */
  width: number
  /** Linienzuege in lokalen Koordinaten: x nach rechts, y nach oben, Basis y=0. */
  strokes: Vertex[][]
}

const glyph = (width: number, strokes: Vertex[][]): Glyph => ({ width, strokes })

/** Grundbuchstaben: Schrifthoehe 1, Basis bei y=0. */
const UPPERCASE: Record<string, Glyph> = {
  A: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.35, y: 1 },
      { x: 0.7, y: 0 },
    ],
    [
      { x: 0.16, y: 0.45 },
      { x: 0.54, y: 0.45 },
    ],
  ]),
  B: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.6, y: 0.85 },
      { x: 0.5, y: 0.55 },
      { x: 0, y: 0.55 },
    ],
    [
      { x: 0, y: 0.55 },
      { x: 0.55, y: 0.5 },
      { x: 0.65, y: 0.15 },
      { x: 0.5, y: 0 },
      { x: 0, y: 0 },
    ],
  ]),
  C: glyph(0.7, [
    [
      { x: 0.7, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.15, y: 0 },
      { x: 0, y: 0.2 },
      { x: 0, y: 0.8 },
      { x: 0.15, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.9 },
    ],
  ]),
  D: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.4, y: 1 },
      { x: 0.7, y: 0.75 },
      { x: 0.7, y: 0.25 },
      { x: 0.4, y: 0 },
      { x: 0, y: 0 },
    ],
  ]),
  E: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.7, y: 1 },
    ],
    [
      { x: 0, y: 0.5 },
      { x: 0.6, y: 0.5 },
    ],
    [
      { x: 0, y: 0 },
      { x: 0.7, y: 0 },
    ],
  ]),
  F: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.7, y: 1 },
    ],
    [
      { x: 0, y: 0.5 },
      { x: 0.6, y: 0.5 },
    ],
  ]),
  G: glyph(0.7, [
    [
      { x: 0.7, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.15, y: 0 },
      { x: 0, y: 0.2 },
      { x: 0, y: 0.8 },
      { x: 0.15, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.9 },
      { x: 0.7, y: 0.5 },
      { x: 0.4, y: 0.5 },
    ],
  ]),
  H: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
    ],
    [
      { x: 0, y: 0.5 },
      { x: 0.7, y: 0.5 },
    ],
    [
      { x: 0.7, y: 0 },
      { x: 0.7, y: 1 },
    ],
  ]),
  I: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.7, y: 0 },
    ],
    [
      { x: 0.35, y: 0 },
      { x: 0.35, y: 1 },
    ],
    [
      { x: 0.35, y: 1 },
      { x: 0, y: 1 },
      { x: 0.35, y: 1 },
      { x: 0.7, y: 1 },
    ],
  ]),
  J: glyph(0.7, [
    [
      { x: 0.7, y: 0 },
      { x: 0.7, y: 1 },
    ],
    [
      { x: 0.7, y: 0.2 },
      { x: 0.5, y: 0 },
      { x: 0.15, y: 0 },
      { x: 0, y: 0.2 },
    ],
  ]),
  K: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
    ],
    [
      { x: 0, y: 0.35 },
      { x: 0.7, y: 1 },
      { x: 0, y: 0.5 },
      { x: 0.7, y: 0 },
    ],
  ]),
  L: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 0 },
      { x: 0.7, y: 0 },
    ],
  ]),
  M: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.35, y: 0.45 },
      { x: 0.7, y: 1 },
      { x: 0.7, y: 0 },
    ],
  ]),
  N: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.7, y: 0 },
      { x: 0.7, y: 1 },
    ],
  ]),
  O: glyph(0.7, [
    [
      { x: 0.2, y: 0 },
      { x: 0, y: 0.2 },
      { x: 0, y: 0.8 },
      { x: 0.2, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.8 },
      { x: 0.7, y: 0.2 },
      { x: 0.5, y: 0 },
      { x: 0.2, y: 0 },
    ],
  ]),
  P: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.85 },
      { x: 0.5, y: 0.55 },
      { x: 0, y: 0.55 },
    ],
  ]),
  Q: glyph(0.75, [
    [
      { x: 0.2, y: 0 },
      { x: 0, y: 0.2 },
      { x: 0, y: 0.8 },
      { x: 0.2, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.8 },
      { x: 0.7, y: 0.2 },
      { x: 0.5, y: 0 },
      { x: 0.2, y: 0 },
    ],
    [
      { x: 0.7, y: 0.4 },
      { x: 0.75, y: 0 },
    ],
  ]),
  R: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.85 },
      { x: 0.5, y: 0.55 },
      { x: 0, y: 0.55 },
    ],
    [
      { x: 0, y: 0.55 },
      { x: 0.7, y: 0 },
    ],
  ]),
  S: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.15, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.7, y: 0.15 },
      { x: 0.5, y: 0.5 },
      { x: 0.15, y: 0.55 },
      { x: 0, y: 0.75 },
      { x: 0.15, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.9 },
    ],
  ]),
  T: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.35, y: 0 },
      { x: 0.35, y: 1 },
      { x: 0.7, y: 1 },
      { x: 0.35, y: 1 },
      { x: 0.35, y: 0 },
      { x: 0.7, y: 0 },
    ],
  ]),
  U: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 0.2 },
      { x: 0.15, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.7, y: 0.2 },
      { x: 0.7, y: 1 },
    ],
  ]),
  V: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.35, y: 0 },
      { x: 0.7, y: 1 },
      { x: 0.7, y: 0 },
    ],
  ]),
  W: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.2, y: 0 },
      { x: 0.35, y: 0.55 },
      { x: 0.5, y: 0 },
      { x: 0.7, y: 1 },
      { x: 0.7, y: 0 },
    ],
  ]),
  X: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.7, y: 1 },
      { x: 0.35, y: 0.5 },
      { x: 0, y: 1 },
      { x: 0.7, y: 0 },
    ],
  ]),
  Y: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.35, y: 0.5 },
      { x: 0.7, y: 1 },
      { x: 0.7, y: 0 },
    ],
  ]),
  Z: glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0.7, y: 1 },
      { x: 0, y: 0 },
      { x: 0.7, y: 0 },
    ],
  ]),
}

/** Ziffern und haeufige Sonderzeichen. */
const EXTRA: Record<string, Glyph> = {
  '0': UPPERCASE.O,
  '1': glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.35, y: 0 },
      { x: 0.35, y: 1 },
      { x: 0.7, y: 1 },
    ],
  ]),
  '2': glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.7, y: 0 },
      { x: 0.7, y: 0.5 },
      { x: 0, y: 1 },
      { x: 0.7, y: 1 },
    ],
  ]),
  '3': glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.7, y: 0.15 },
      { x: 0.5, y: 0.5 },
      { x: 0.2, y: 0.5 },
      { x: 0.6, y: 0.5 },
      { x: 0.7, y: 0.8 },
      { x: 0.5, y: 1 },
      { x: 0, y: 0.9 },
    ],
  ]),
  '4': glyph(0.7, [
    [
      { x: 0.5, y: 0 },
      { x: 0.5, y: 1 },
      { x: 0, y: 0.35 },
      { x: 0.7, y: 0.35 },
    ],
  ]),
  '5': glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.7, y: 0.2 },
      { x: 0.5, y: 0.5 },
      { x: 0, y: 0.5 },
      { x: 0, y: 1 },
      { x: 0.7, y: 1 },
    ],
  ]),
  '6': glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.7, y: 0.2 },
      { x: 0.5, y: 0.5 },
      { x: 0, y: 0.5 },
      { x: 0, y: 0.8 },
      { x: 0.15, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.9 },
    ],
  ]),
  '7': glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0.7, y: 1 },
      { x: 0, y: 1 },
    ],
  ]),
  '8': glyph(0.7, [
    [
      { x: 0, y: 0 },
      { x: 0.2, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.7, y: 0.2 },
      { x: 0.7, y: 0.5 },
      { x: 0.2, y: 0.5 },
      { x: 0, y: 0.8 },
      { x: 0.2, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.7, y: 0.8 },
      { x: 0.7, y: 0.5 },
      { x: 0, y: 0.5 },
    ],
  ]),
  '9': glyph(0.7, [
    [
      { x: 0.7, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.2, y: 0 },
      { x: 0, y: 0.2 },
      { x: 0, y: 0.5 },
      { x: 0.5, y: 0.5 },
      { x: 0.7, y: 0.8 },
      { x: 0.5, y: 1 },
      { x: 0.2, y: 1 },
      { x: 0, y: 0.8 },
    ],
  ]),
  ' ': glyph(0.35, []),
  '.': glyph(0.2, [
    [
      { x: 0, y: 0 },
      { x: 0.06, y: 0.08 },
      { x: 0, y: 0 },
    ],
  ]),
  ',': glyph(0.2, [
    [
      { x: 0.06, y: 0 },
      { x: 0, y: -0.08 },
      { x: 0.06, y: 0 },
    ],
  ]),
  '-': glyph(0.35, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 0.45 },
      { x: 0.35, y: 0.45 },
    ],
  ]),
  ':': glyph(0.2, [
    [
      { x: 0, y: 0 },
      { x: 0.06, y: 0.1 },
      { x: 0, y: 0 },
      { x: 0.06, y: 0.55 },
      { x: 0, y: 0 },
    ],
  ]),
  '!': glyph(0.2, [
    [
      { x: 0, y: 0 },
      { x: 0, y: 0.75 },
      { x: 0, y: 0 },
    ],
  ]),
  '?': glyph(0.5, [
    [
      { x: 0, y: 0 },
      { x: 0.15, y: 0 },
      { x: 0.25, y: 0.15 },
      { x: 0.25, y: 0.55 },
      { x: 0.15, y: 0.75 },
      { x: 0, y: 0.8 },
    ],
  ]),
}

const EPSILON = 1e-6

function samePoint(a: Vertex, b: Vertex): boolean {
  return Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON
}

function appendPoint(points: Vertex[], point: Vertex): void {
  if (!points.length || !samePoint(points[points.length - 1], point)) points.push(point)
}

function distanceSquared(a: Vertex, b: Vertex): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
}

/** Liegt ein Punkt auf einer bereits gezeichneten Strecke? */
function pointOnSegment(point: Vertex, start: Vertex, end: Vertex): boolean {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (!lengthSquared) return samePoint(point, start)
  const cross = (point.x - start.x) * dy - (point.y - start.y) * dx
  if (Math.abs(cross) > 1e-6 * Math.sqrt(lengthSquared)) return false
  const projection = (point.x - start.x) * dx + (point.y - start.y) * dy
  return projection >= -1e-6 && projection <= lengthSquared + 1e-6
}

/** Naechsten Punkt auf dem bereits gezeichneten Weg finden (auch zwischen Punkten). */
function closestOnPath(
  points: Vertex[],
  target: Vertex,
): { distance: number; index: number; position: number; point: Vertex } {
  let best = { distance: Infinity, index: 0, position: 0, point: points[0] }
  for (let index = 0; index < points.length; index++) {
    const distance = distanceSquared(points[index], target)
    // Bei mehreren Treffern den spaeteren nehmen: Dann wird nur der junge Teil
    // der Spur zurueckgelaufen, nicht der ganze Text.
    if (distance < best.distance || (distance === best.distance && index > best.position)) {
      best = { distance, index, position: index, point: points[index] }
    }
  }
  for (let index = 0; index < points.length - 1; index++) {
    const start = points[index]
    const end = points[index + 1]
    const dx = end.x - start.x
    const dy = end.y - start.y
    const lengthSquared = dx * dx + dy * dy
    if (!lengthSquared) continue
    const ratio = Math.max(
      0,
      Math.min(1, ((target.x - start.x) * dx + (target.y - start.y) * dy) / lengthSquared),
    )
    const point = { x: start.x + dx * ratio, y: start.y + dy * ratio }
    const distance = distanceSquared(point, target)
    const position = index + ratio
    if (distance < best.distance || (distance === best.distance && position > best.position)) {
      best = { distance, index, position, point }
    }
  }
  return best
}

/**
 * Auf einen Punkt des bereits gezeichneten Weges zurueckfahren.
 *
 * Dadurch entstehen keine neuen Linien: Der Ball laeuft ueber eine bereits
 * gezogene Spur. Das ist beim Sandtisch die einzige Moeglichkeit, zwischen
 * getrennten Linienzuegen ohne sichtbare Verbindung zu wechseln.
 */
function retraceTo(points: Vertex[], target: Vertex): void {
  if (!points.length) return
  const current = points[points.length - 1]
  if (samePoint(current, target)) return

  // Schnellfall: Start und Ziel liegen auf derselben gezeichneten Strecke
  // (z. B. beide auf der Grundlinie). Dann genuegt ein Schritt vorwaerts.
  for (let index = 0; index < points.length - 1; index++) {
    if (
      pointOnSegment(current, points[index], points[index + 1]) &&
      pointOnSegment(target, points[index], points[index + 1])
    ) {
      appendPoint(points, target)
      return
    }
  }

  const closest = closestOnPath(points, target)
  const snapshot = points.slice()
  for (let index = snapshot.length - 1; index > closest.index; index--) {
    appendPoint(points, snapshot[index])
  }
  appendPoint(points, closest.point)
  appendPoint(points, target)
}

/** Glyph zu einem Zeichen: Kleinbuchstaben sind skalierte Grossbuchstaben. */
function glyphFor(character: string): Glyph {
  const upper = character.toUpperCase()
  const source = UPPERCASE[upper] ?? EXTRA[upper] ?? EXTRA['?']
  if (character === upper || !UPPERCASE[upper]) return source
  // Kleinbuchstaben bleiben lesbar, stehen aber niedriger als Versalien.
  return {
    width: source.width,
    strokes: source.strokes.map((stroke) => stroke.map((point) => ({ x: point.x, y: point.y * 0.72 }))),
  }
}

/**
 * Text als zusammenhängende Polylinie in Millimetern.
 *
 * `size` ist die Schrifthoehe, `spacing` der extra Abstand zwischen zwei
 * Zeichen (beides in mm). Das Ergebnis wird um den Tischmittelpunkt zentriert;
 * der Layer laesst sich danach in der Vorschau verschieben.
 */
export function textVertices(text: string, size: number, spacing: number): Vertex[] {
  const characters = Array.from(String(text ?? '').slice(0, MAX_TEXT_LENGTH))
  if (!characters.length) return []

  const glyphs = characters.map(glyphFor)
  const placements: Array<{ glyph: Glyph; offset: number }> = []
  let cursor = 0
  for (const item of glyphs) {
    placements.push({ glyph: item, offset: cursor })
    cursor += item.width * size + spacing
  }
  if (!placements.some(({ glyph: item }) => item.strokes.length)) return []

  const points: Vertex[] = []
  const endX = placements.reduce((end, { glyph: item, offset }) => Math.max(end, offset + item.width * size), 0)

  // Gemeinsame Grundlinie: Alle spaeteren Wechsel laufen auf dieser Spur zurueck.
  appendPoint(points, { x: 0, y: 0 })
  appendPoint(points, { x: endX, y: 0 })

  for (const { glyph: item, offset } of placements) {
    if (!item.strokes.length) continue
    const entry = { x: offset, y: 0 }
    retraceTo(points, entry)
    for (const stroke of item.strokes) {
      const scaled = stroke.map((point) => ({ x: offset + point.x * size, y: point.y * size }))
      retraceTo(points, scaled[0])
      for (const point of scaled) appendPoint(points, point)
    }
    retraceTo(points, entry)
  }

  // Weg schliessen: Die Rueckfahrt auf der Grundlinie ist bereits gezeichnet.
  retraceTo(points, { x: 0, y: 0 })

  // Text mittig auf dem Tisch platzieren, damit er ohne Nachjustieren sichtbar ist.
  const minX = Math.min(...points.map((point) => point.x))
  const maxX = Math.max(...points.map((point) => point.x))
  const minY = Math.min(...points.map((point) => point.y))
  const maxY = Math.max(...points.map((point) => point.y))
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  return points.map((point) => ({ x: point.x - centerX, y: point.y - centerY }))
}
