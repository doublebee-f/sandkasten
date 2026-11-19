// Vorschau einer `.thr`-Musterdatei als SVG-Pfad.
//
// Quelle: docs/PROJEKT.md, Teil A, Abschnitt 4.1 (Format der `.thr`-Datei)
//         original-source/dune-weaver-firmware/API.md, Abschnitt "Fetch a file"
//         (`GET /sd/patterns/<name>.thr` - "The app fetches the `.thr` and
//         renders the polar preview locally")
//
// Uebernommen: die Polar-zu-SVG-Rechnung folgt exakt der Firmware-Konvention
// der App (siehe `ui/SandBed.tsx`):
//     x = 50 + rho * R * sin(theta)
//     y = 50 - rho * R * cos(theta)
// theta = 0 zeigt also nach oben und waechst im Uhrzeigersinn.
//
// Angepasst: Das Original zeichnet die Spur live aus `/sand_status`; hier
// wird die fertige Datei gelesen. Die Punkte liegen in der Datei als
// kumulierter Winkel vor - fuer die *Form* zaehlt aber nur die Differenz
// zwischen zwei aufeinanderfolgenden Punkten, weil der Arm sich um diese
// Differenz dreht. Deshalb wird zwischen zwei Punkten interpoliert, statt
// eine gerade Linie in Cartesian zu ziehen.

import type { Vertex } from './geometry'

export interface ThrPolarPoint {
  /** Winkel in Radiant (kumuliert, so wie in der Datei). */
  theta: number
  /** Radius normiert (0..1). */
  rho: number
}

/** Radius der Sandflaeche im 100x100-viewBox. */
export const THUMB_RADIUS = 44
/** Mittelpunkt im 100x100-viewBox. */
export const THUMB_CENTER = 50

/**
 * Sehr grosse Punktlisten gleichmaessig ausduennen.
 *
 * Eine `.thr` kann deutlich mehr Punkte enthalten, als eine Vorschau oder
 * ein Handy-Canvas in 60 fps braucht. Start- und Endpunkt bleiben erhalten,
 * damit die Form nicht abgeschnitten wirkt.
 */
export function sampleThrPoints(points: ThrPolarPoint[], maxPoints = 20000): ThrPolarPoint[] {
  if (points.length <= maxPoints) return points
  const stride = points.length / maxPoints
  const sampled: ThrPolarPoint[] = []
  for (let index = 0; index < maxPoints; index++) {
    sampled.push(points[Math.floor(index * stride)])
  }
  sampled.push(points[points.length - 1])
  return sampled
}

/**
 * Kartesische Tischpunkte in Polarpunkte umrechnen.
 *
 * Wird gebraucht, wenn das Musterstudio ein frisch hochgeladenes Muster
 * bereits kennt und die Vorschau ohne erneuten SD-Abruf gefuellt werden soll.
 *
 * Wichtig: theta muss **kumuliert** sein (wie in der `.thr`-Datei und in
 * `toThetaRho`). Ein reines `atan2` liefert Werte in [-pi, pi]; beim Uebergang
 * von +pi nach -pi wuerde die interpolation eine ganze Umdrehung rueckwaerts
 * laufen und das Live-Sandbett eine Linie quer durch das Muster ziehen.
 * Deshalb wird wie beim Export die kuerzeste Winkeldifferenz aufaddiert.
 *
 * Quelle der Winkelkonvention: `src/pattern/geometry.ts`, `toThetaRho`
 * (portiert aus `original-source/sandify/src/common/geometry.js`).
 */
export function cartesianToPolarPoints(vertices: Vertex[], maxRadius: number): ThrPolarPoint[] {
  if (!(maxRadius > 0)) return []
  const twoPi = 2 * Math.PI
  let theta = 0
  let previousRaw = 0

  return vertices.map((vertex) => {
    let raw = Math.atan2(vertex.x, vertex.y)
    raw = (raw + twoPi) % twoPi
    let delta = raw - previousRaw
    if (delta < -Math.PI) delta += twoPi
    if (delta > Math.PI) delta -= twoPi
    theta += delta
    previousRaw = raw

    return {
      theta,
      rho: Math.min(1, Math.hypot(vertex.x, vertex.y) / maxRadius),
    }
  })
}

/**
 * `.thr`-Text in Polarpunkte lesen.
 *
 * Kommentarzeilen (`#`) und Leerzeilen werden uebersprungen; unbrauchbare
 * Zeilen ebenfalls. Das entspricht der Firmware: `PlaylistParse.cpp` bzw.
 * der ThetaRho-Uebersetzer ignorieren alles ausser `theta rho`-Paaren.
 */
export function parseThr(text: string): ThrPolarPoint[] {
  const points: ThrPolarPoint[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim()
    if (!line) continue
    const parts = line.split(/[\s,]+/)
    if (parts.length < 2) continue
    const theta = Number(parts[0])
    const rho = Number(parts[1])
    if (!Number.isFinite(theta) || !Number.isFinite(rho)) continue
    points.push({ theta, rho })
  }
  return points
}

/** Polarwinkel auf [0, 2pi) normieren. */
function normalizeAngle(theta: number): number {
  const value = theta % (2 * Math.PI)
  return value < 0 ? value + 2 * Math.PI : value
}

/**
 * Polarpunkte in einen SVG-Pfad (100x100) umrechnen.
 *
 * `maxPoints` begrenzt die Punktzahl: eine `.thr` kann mehrere zehntausend
 * Punkte haben, fuer eine Mini-Vorschau reichen wenige hundert.
 */
export function thrToSvgPath(
  points: ThrPolarPoint[],
  options: { radius?: number; center?: number; maxPoints?: number } = {},
): string {
  const radius = options.radius ?? THUMB_RADIUS
  const center = options.center ?? THUMB_CENTER

  if (points.length === 0) return ''

  // `maxPoints` ist das Budget fuer den fertigen Pfad. Die Haelfte davon
  // nehmen wir fuer die Originalpunkte, der Rest fuer die Zwischenpunkte.
  const budget = Math.max(2, options.maxPoints ?? 400)
  const sampleCount = Math.min(points.length, Math.max(2, Math.ceil(budget / 2)))

  let source = points
  if (points.length > sampleCount) {
    const stride = Math.ceil(points.length / sampleCount)
    source = points.filter((_, index) => index % stride === 0)
    if (source[source.length - 1] !== points[points.length - 1]) {
      source = [...source, points[points.length - 1]]
    }
  }

  const parts: string[] = []
  const push = (theta: number, rho: number) => {
    const angle = normalizeAngle(theta)
    const px = center + rho * radius * Math.sin(angle)
    const py = center - rho * radius * Math.cos(angle)
    parts.push(`${px.toFixed(1)} ${py.toFixed(1)}`)
  }

  // Zwischen den Punkten interpolieren: der Arm dreht sich um die
  // Winkeldifferenz, der Radius wandert linear.
  const steps = new Array(Math.max(0, source.length - 1)).fill(1)
  let used = source.length
  let improved = true
  while (used < budget && improved) {
    improved = false
    let best = -1
    let bestDelta = 0
    for (let index = 0; index < steps.length; index++) {
      if (steps[index] >= 3) continue
      const delta = Math.abs(source[index + 1].theta - source[index].theta)
      if (delta > bestDelta) {
        bestDelta = delta
        best = index
      }
    }
    if (best >= 0 && bestDelta > 0.05) {
      steps[best] += 1
      used += 1
      improved = true
    }
  }

  push(source[0].theta, source[0].rho)
  for (let index = 1; index < source.length; index++) {
    const previous = source[index - 1]
    const current = source[index]
    const delta = current.theta - previous.theta
    const count = steps[index - 1] ?? 1
    for (let step = 1; step <= count; step++) {
      const t = step / count
      push(previous.theta + delta * t, previous.rho + (current.rho - previous.rho) * t)
    }
  }

  return `M${parts.join(' L')}`
}

/**
 * Kartesische Tischpunkte (in mm) in einen SVG-Pfad (100x100) umrechnen.
 *
 * Wird fuer die Vorschau benutzt, die wir direkt aus dem Musterstudio kennen
 * - ohne Datei auf der SD-Karte.
 */
export function cartesianToSvgPath(
  vertices: Vertex[],
  maxRadius: number,
  options: { maxPoints?: number } = {},
): string {
  if (vertices.length === 0 || !(maxRadius > 0)) return ''
  const maxPoints = options.maxPoints ?? 400

  // Gleichmaessig ausduennen, wenn es zu viele Punkte sind.
  let source = vertices
  if (source.length > maxPoints) {
    const stride = Math.ceil(source.length / maxPoints)
    source = source.filter((_, index) => index % stride === 0)
    if (source[source.length - 1] !== vertices[vertices.length - 1]) {
      source = [...source, vertices[vertices.length - 1]]
    }
  }

  const scale = THUMB_RADIUS / maxRadius
  const parts: string[] = []
  for (const vertex of source) {
    const px = THUMB_CENTER + vertex.x * scale
    const py = THUMB_CENTER - vertex.y * scale
    parts.push(`${px.toFixed(1)} ${py.toFixed(1)}`)
  }
  return `M${parts.join(' L')}`
}
