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
//
// Erweitert (Eigenentwicklung):
//   - `parseThrIndexed()` merkt sich die Byte-Position jeder Punktzeile. Die
//     Firmware meldet `/sand_status.progress` naemlich als byte-basierten
//     Dateifortschritt, nicht als Punktindex.
//     Quelle: original-source/dune-weaver-firmware/FluidNC/src/SandStatus.cpp
//             (`executed_percent()`: position / size der SD-Datei)
//   - `interpolateThrRange()` ist die gemeinsame Polarkurve fuer Mini-Vorschau
//     UND Live-Sandbett. Der Abstand zwischen zwei `.thr`-Punkten wird dabei in
//     kleine Winkelschritte zerlegt, sonst entstehen im Livebett Sehnen statt
//     der echten Armboegen.
//   - `thrIndexForStatus()` sucht die zur gemeldeten Kugelposition passende
//     Stelle in der Datei - auch zwischen zwei Samples. Das Livebett nutzt
//     theta/rho dadurch als weiche Korrektur des Fortschritts, nicht als
//     zweite, von der Furche getrennte Position.

import type { Vertex } from './geometry'

export interface ThrPolarPoint {
  /** Winkel in Radiant (kumuliert, so wie in der Datei). */
  theta: number
  /** Radius normiert (0..1). */
  rho: number
}

/**
 * Punktliste samt Position in der Originaldatei.
 *
 * `offsets[i]` ist die Byte-Position **nach** der Zeile von `points[i]`.
 * Die Firmware rechnet den Fortschritt ueber gelesene Bytes, nicht ueber
 * Zeilen - bei langen Theta-Werten oder Preamble-Zeilen sonst waere der
 * angezeigte Punkt nicht der, den der Tisch gerade faehrt.
 */
export interface ThrIndexedPoints {
  points: ThrPolarPoint[]
  offsets: number[]
  totalBytes: number
}

/** TextEncoder once; in alten Laufzeitumgebungen reicht die Zeichenzahl. */
const textEncoder = typeof TextEncoder === 'undefined' ? null : new TextEncoder()

/** Byte-Laenge eines Textstuecks (SD-Karte zaehlt Bytes, nicht Zeichen). */
function byteLength(value: string): number {
  return textEncoder ? textEncoder.encode(value).length : value.length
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
 * Punktliste und Byte-Offsets gemeinsam ausduennen.
 *
 * Wichtig: Die Offsets bleiben die Positionen in der **Originaldatei**. Der
 * Firmware-Fortschritt bezieht sich naemlich auf die SD-Datei, nicht auf unsere
 * ausgeduennten Array-Indizes. Start- und Endpunkt bleiben erhalten.
 */
export function sampleThrIndexed(index: ThrIndexedPoints, maxPoints = 20000): ThrIndexedPoints {
  const { points, offsets, totalBytes } = index
  if (points.length <= maxPoints) return index

  const stride = points.length / maxPoints
  const sampledPoints: ThrPolarPoint[] = []
  const sampledOffsets: number[] = []
  for (let slot = 0; slot < maxPoints; slot++) {
    const sourceIndex = Math.floor(slot * stride)
    sampledPoints.push(points[sourceIndex])
    sampledOffsets.push(offsets[sourceIndex])
  }
  const last = points.length - 1
  sampledPoints.push(points[last])
  sampledOffsets.push(offsets[last])
  return { points: sampledPoints, offsets: sampledOffsets, totalBytes }
}

/**
 * Byte-Fortschritt der Firmware in einen (gebrochenen) Punktindex umrechnen.
 *
 * Die Firmware meldet `progress` als 0..1 der **Datei-Bytes**. Wir suchen die
 * erste Punktzeile, deren Byte-Offset dahinter liegt, und interpolieren den
 * Rest zur naechsten Zeile. So bleibt die angezeigte Kugel auch bei
 * unterschiedlich langen Theta-Zahlen mit dem Tisch synchron.
 */
export function pointIndexForProgress(index: ThrIndexedPoints, progress: number): number {
  const { points, offsets, totalBytes } = index
  if (points.length === 0) return 0
  if (points.length === 1 || totalBytes <= 0) return points.length - 1

  const target = Math.max(0, Math.min(1, progress)) * totalBytes
  if (target <= offsets[0]) return 0
  if (target >= offsets[offsets.length - 1]) return points.length - 1

  // Binary search: erste Zeile, deren Ende hinter dem Ziel liegt.
  let low = 0
  let high = offsets.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (offsets[middle] < target) low = middle + 1
    else high = middle
  }
  if (low === 0) return 0

  const before = offsets[low - 1]
  const after = offsets[low]
  const span = after - before
  const fraction = span > 0 ? (target - before) / span : 0
  return low - 1 + Math.max(0, Math.min(1, fraction))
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
  return parseThrIndexed(text).points
}

/**
 * `.thr`-Text mit Byte-Offsets lesen.
 *
 * Gegenueber `parseThr()` merken wir pro Punkt, wie viele Bytes die Firmware
 * bis zum Ende dieser Zeile gelesen hat. Kommentare und leere Zeilen zaehlen
 * natuerlich mit - sie stehen ja auch in der Datei und verschieben den
 * Fortschritt.
 */
export function parseThrIndexed(text: string): ThrIndexedPoints {
  const points: ThrPolarPoint[] = []
  const offsets: number[] = []
  const lines = text.split('\n')
  let byteOffset = 0

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const raw = lines[lineIndex]
    const last = lineIndex === lines.length - 1
    const hasCr = raw.endsWith('\r')
    const line = hasCr ? raw.slice(0, -1) : raw
    // Zeilenende (LF/CRLF) gehoert zur gelesenen Datei dazu.
    byteOffset += byteLength(line) + (hasCr ? 2 : last ? 0 : 1)

    const content = line.split('#')[0].trim()
    if (!content) continue
    const parts = content.split(/[\s,]+/)
    if (parts.length < 2) continue
    const theta = Number(parts[0])
    const rho = Number(parts[1])
    if (!Number.isFinite(theta) || !Number.isFinite(rho)) continue

    points.push({ theta, rho })
    offsets.push(byteOffset)
  }

  return { points, offsets, totalBytes: byteOffset }
}

/** Punkt an einer gebrochenen Indexposition (0..last) interpolieren. */
export function thrPointAt(points: ThrPolarPoint[], value: number): ThrPolarPoint {
  const last = points.length - 1
  if (last < 0) return { theta: 0, rho: 0 }
  if (last === 0) return points[0]
  const clamped = Math.max(0, Math.min(last, value))
  const index = Math.min(last - 1, Math.floor(clamped))
  const fraction = clamped - index
  const a = points[index]
  const b = points[index + 1]
  return {
    theta: a.theta + (b.theta - a.theta) * fraction,
    rho: a.rho + (b.rho - a.rho) * fraction,
  }
}

/**
 * Polarkurve zwischen zwei (auch gebrochenen) Indizes in kleine Winkelschritte
 * zerlegen.
 *
 * Der Arm dreht sich zwischen zwei `.thr`-Punkten weiter, waehrend der Radius
 * wandert. Eine gerade Linie in Cartesian schneidet diese Boegen ab - gerade
 * in der Naehe der Mitte sieht das Live-Sandbett dadurch falsch aus. Der
 * Grenzwinkel π/64 stammt aus dem Sandify-Importer und hat sich dort bewaehrt.
 *
 * Quelle: original-source/sandify/src/features/import/ThetaRhoImporter.js
 *         (`convertToXY()`, max_angle = π/64)
 */
export function interpolateThrRange(
  points: ThrPolarPoint[],
  from: number,
  to: number,
  options: { maxAngle?: number; maxSteps?: number } = {},
): ThrPolarPoint[] {
  if (points.length === 0) return []
  const maxAngle = options.maxAngle ?? Math.PI / 64
  const maxSteps = options.maxSteps ?? 512
  const last = points.length - 1
  const start = Math.max(0, Math.min(last, from))
  const end = Math.max(start, Math.min(last, to))

  const result: ThrPolarPoint[] = [thrPointAt(points, start)]
  if (end <= start) return result

  /** Ein Segment in Winkelschritte zerlegen und anhaengen. */
  const appendSegment = (a: ThrPolarPoint, b: ThrPolarPoint) => {
    const deltaTheta = b.theta - a.theta
    const steps = Math.max(1, Math.min(maxSteps, Math.ceil(Math.abs(deltaTheta) / maxAngle)))
    for (let step = 1; step <= steps; step++) {
      const t = step / steps
      result.push({
        theta: a.theta + deltaTheta * t,
        rho: a.rho + (b.rho - a.rho) * t,
      })
    }
  }

  let previous = result[0]
  for (let index = Math.floor(start) + 1; index <= Math.floor(end); index++) {
    const current = points[index]
    appendSegment(previous, current)
    previous = current
  }
  if (end > Math.floor(end)) {
    appendSegment(previous, thrPointAt(points, end))
  }
  return result
}

/**
 * Gebrochener Index in der Punktliste, der am dichtesten an der gemeldeten
 * Kugelposition liegt.
 *
 * Die Suche bleibt um einen Fortschritts-Hint herum, damit aehnliche Positionen
 * in verschiedenen Umlaeufen nicht verwechselt werden. `theta` aus
 * `/sand_status` liegt in [0, 2pi), die Datei zaehlt kumuliert. Verglichen wird
 * deshalb ueber `sin/cos`, also modulo 2pi.
 *
 * Eigenentwicklung: Die grobe Suche liefert nur einen gespeicherten Punkt.
 * Frueher sprang die Live-Kugel zu diesem Sample, waehrend die Furche auf dem
 * geglaetteten Fortschritt weiterlief. Jetzt wird das Ergebnis auf demselben
 * Polarkurve-Abschnitt verfeinert, den auch `plowFraction()` zeichnet. Die
 * Kugel sitzt damit auch zwischen zwei Samples exakt auf der Spur.
 */
export function thrIndexForStatus(
  points: ThrPolarPoint[],
  theta: number,
  rho: number,
  hint: number,
  window = 1000,
): number | null {
  if (points.length === 0) return null
  const last = points.length - 1
  const center = Math.max(0, Math.min(last, Math.round(hint)))
  const from = Math.max(0, center - window)
  const to = Math.min(last, center + window)
  const ballRho = Math.max(0, Math.min(1, rho))
  const ballX = Math.sin(theta) * ballRho
  const ballY = -Math.cos(theta) * ballRho

  /** Abstand eines Polarpunkts zur gemeldeten Kugelposition. */
  const distanceOf = (point: ThrPolarPoint): number =>
    Math.hypot(Math.sin(point.theta) * point.rho - ballX, -Math.cos(point.theta) * point.rho - ballY)

  // Grob suchen: bei dichten Mustern gewinnt bei gleichem Abstand der Punkt
  // nahe am Fortschritt, nicht eine identische Stelle aus einem frueheren Lauf.
  let bestIndex: number | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  let bestHintDistance = Number.POSITIVE_INFINITY
  for (let index = from; index <= to; index++) {
    const distance = distanceOf(points[index])
    const hintDistance = Math.abs(index - center)
    if (
      distance < bestDistance - 1e-6 ||
      (Math.abs(distance - bestDistance) <= 1e-6 && hintDistance < bestHintDistance)
    ) {
      bestDistance = distance
      bestHintDistance = hintDistance
      bestIndex = index
    }
  }
  if (bestIndex === null) return null

  // Fein suchen: zwei Samples zu beiden Seiten reichen, denn der naechste
  // gespeicherte Punkt kann hoechstens einen Sample daneben liegen.
  const refineFrom = Math.max(from, bestIndex - 1)
  const refineTo = Math.min(to, bestIndex + 1)
  let bestFraction = bestIndex
  for (let value = refineFrom; value <= refineTo + 1e-9; value += 0.02) {
    const index = Math.min(value, refineTo)
    const distance = distanceOf(thrPointAt(points, index))
    if (distance < bestDistance - 1e-6) {
      bestDistance = distance
      bestFraction = index
    }
  }

  // Ein zu grosser Abstand bedeutet: Status und Datei passen nicht zusammen
  // (z. B. Clear-Lauf oder falsche Datei). Dann lieber dem Fortschritt trauen.
  return bestDistance <= 0.08 ? bestFraction : null
}

/**
 * Korrekturversatz zwischen byte-basiertem Fortschritt und der gemeldeten
 * Kugelposition. Der Versatz wird weich ubernommen, damit eine einzelne
 * quantisierte Statusmeldung die Kugel nicht verschiebt. Passt die Meldung
 * nicht zur Datei, klingt ein bisheriger Versatz ab.
 */
export function statusIndexOffset(
  points: ThrPolarPoint[],
  theta: number,
  rho: number,
  hint: number,
  previousOffset = 0,
  window = 1000,
): number {
  const match = thrIndexForStatus(points, theta, rho, hint, window)
  if (match === null) return previousOffset * 0.5
  // Ein Sprung ueber mehrere Umlaeufe ist kein Messfehler, sondern eine falsch
  // zugeordnete Position. Die Korrektur bleibt deshalb klein.
  const limit = Math.max(20, points.length * 0.02)
  const offset = Math.max(-limit, Math.min(limit, match - hint))
  return previousOffset * 0.4 + offset * 0.6
}

/** Ganzzahliger Index wie bisher (z. B. fuer Debug-Anzeigen und alte Aufrufer). */
export function nearestThrIndex(
  points: ThrPolarPoint[],
  theta: number,
  rho: number,
  hint: number,
  window = 1000,
): number | null {
  const index = thrIndexForStatus(points, theta, rho, hint, window)
  return index === null ? null : Math.round(index)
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

  // Dieselbe Polarkurve wie im Live-Sandbett: erst in Winkelschritte zerlegen,
  // dann auf das Punktbudget der Mini-Vorschau ausduennen. So koennen Vorschau
  // und Livebild nicht mehr unterschiedliche Formen zeigen.
  let curve = interpolateThrRange(source, 0, source.length - 1, { maxAngle: Math.PI / 64 })
  if (curve.length > budget) {
    const stride = curve.length / budget
    const reduced: ThrPolarPoint[] = []
    for (let slot = 0; slot < budget; slot++) {
      reduced.push(curve[Math.floor(slot * stride)])
    }
    reduced.push(curve[curve.length - 1])
    curve = reduced
  }
  for (const point of curve) push(point.theta, point.rho)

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
