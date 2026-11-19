// Sand-Relief fuer das Sandbett: Hohenfeld, Kugelfurche und Graustufenbild.
//
// Quelle: original-source/sand.html, Klasse `SisyphusBallLoader`
//         (Abschnitt "5. MAGNETKUGEL-FURCHE", ca. Zeile 1000-1147)
// Uebernommen:
//   - das 2D-Hohenfeld (dort 56x56) als Grundlage fuer echte Furchen,
//   - die Kugel drueckt in ihrer Mitte Sand weg (Furche) und wirft den
//     verdraengten Sand als Wall neben der Spur auf,
//   - die Relief-Schattierung ueber die Richtungsableitung des Hohenfelds
//     (Licht von oben links) samt feinem Korn,
//   - die metallische Kugel mit Glanzpunkt und Kontaktschatten.
// Angepasst:
//   - neutrales Grau statt beiger Sandpalette (unser dunkles UI),
//   - Hohenfeld in normierten Bettkoordinaten statt Pixelkoordinaten,
//   - deterministisches Korn (gleiche Optik in allen Vorschauen),
//   - keine globale Rueckfederung: eine Furche bleibt bis zum Clear-Muster,
//   - Aufloesung richtet sich nach der Canvas-Groesse,
//   - die Spur wird aus dem echten `/sand_status`-Fortschritt gezogen statt
//     aus einer erfundenen Uhr,
//   - die Formwerte sind ueber `ui/sandStyle.ts` einstellbar (Eigenentwicklung).
//     Der Wall wird dabei auf einen Zielwert statt additiv aufgebaut, damit
//     langsame Musterstellen keine grauen Kleckse erzeugen.
//
// Die reinen Rechenfunktionen sind absichtlich ohne DOM, damit sie in
// `vitest` ohne Browser geprueft werden koennen.

import type { ThrPolarPoint } from '../pattern/thrPreview'
import { getSandStyle } from './sandStyle'

/** Radius der Sandflaeche im Verhaeltnis zur halben Canvas-Breite. */
export const SAND_BED_SCALE = 0.9
/** Dunkler Rand ausserhalb der Sandflaeche. */
export const SAND_OUTER = '#1a1a1a'

/** Hoehe der ebenen Sandflaeche (0 = tiefe Furche, 1 = hoher Wall). */
const BASE_HEIGHT = 0.5

export interface SandField {
  /** Kantenlaenge des Hohenfelds in Zellen. */
  n: number
  /** Hoehe je Zelle (0..1, 0.5 = Ebene). */
  height: Float32Array
  /** Statisches Korn je Zelle (feine Helligkeitsvariation). */
  grain: Float32Array
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

/** Kleiner deterministischer Zufallsgenerator (Mulberry32). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Neues, ebenes Hohenfeld mit feinem Sandkorn. */
export function createSandField(n: number, seed = 0x5eed): SandField {
  const size = Math.max(8, Math.round(n))
  const height = new Float32Array(size * size)
  const grain = new Float32Array(size * size)
  const random = mulberry32(seed)

  height.fill(BASE_HEIGHT)
  for (let index = 0; index < grain.length; index++) {
    grain[index] = (random() - 0.5) * 0.14
  }
  return { n: size, height, grain }
}

/** Hohenfeld wieder einebnen (z. B. bei Musterwechsel), Korn bleibt. */
export function resetSandField(field: SandField): void {
  field.height.fill(BASE_HEIGHT)
}

/**
 * Aufloesung des Hohenfelds fuer eine Canvas-Kante in Geraetepixeln.
 *
 * Etwa zwei Geraetepixel pro Zelle: fein genug fuer weiche Furchen, grob
 * genug fuer 60 fps auf dem Handy.
 */
export function fieldResolution(pixelSize: number): number {
  return Math.max(40, Math.min(220, Math.round(pixelSize / 2)))
}

/** Kugelradius fuer das grosse, live laufende Sandbett (normiert). */
export function livePlowRadius(n: number): number {
  return Math.max(0.012, 2 / n) * getSandStyle().ballRadius
}

/** Etwas kraeftigere Spur fuer Mini-Vorschauen (normiert). */
export function previewPlowRadius(n: number): number {
  return Math.max(0.028, 2.4 / n) * getSandStyle().ballRadius
}

/** Kugelradius in Bildpunkten (live und statische Vorschau). */
export function ballPixelRadius(pixel: number): number {
  return Math.max(2.5, pixel * 0.014 * getSandStyle().ballRadius)
}

/**
 * Polarpunkt (Firmware-Konvention) in normierte Bettkoordinaten (0..1).
 *
 * theta = 0 zeigt nach oben, die Drehung laeuft im Uhrzeigersinn.
 */
export function sandPoint(theta: number, rho: number): { x: number; y: number } {
  const radius = (SAND_BED_SCALE / 2) * clamp01(rho)
  return {
    x: 0.5 + radius * Math.sin(theta),
    y: 0.5 - radius * Math.cos(theta),
  }
}

/**
 * Kugel an einer Stelle in den Sand druecken.
 *
 * Innen: Furche. Direkt daneben: Wall aus verdraengtem Sand. Die Werte
 * folgen dem Original, nur ohne dessen globale Rueckfederung.
 */
export function stampBall(field: SandField, x: number, y: number, radius: number): void {
  const { n, height } = field
  const style = getSandStyle()
  const rBall = Math.max(1 / n, radius)
  const rRim = rBall * style.rimWidth
  const grooveTarget = Math.max(0, BASE_HEIGHT - style.grooveDepth)
  // Der Wall strebt einem Zielwert entgegen statt bei jedem Stempel weiter
  // addiert zu werden. Bei sehr langsamen Stellen wurde sonst dieselbe Zelle
  // hunderte Male getroffen und der Rand lief gegen 1 (hellgraue Kleckse).
  const rimTarget = Math.min(1, BASE_HEIGHT + style.rimHeight)
  const minX = Math.max(0, Math.floor((x - rRim) * n))
  const maxX = Math.min(n - 1, Math.ceil((x + rRim) * n))
  const minY = Math.max(0, Math.floor((y - rRim) * n))
  const maxY = Math.min(n - 1, Math.ceil((y + rRim) * n))

  for (let gy = minY; gy <= maxY; gy++) {
    const py = (gy + 0.5) / n
    for (let gx = minX; gx <= maxX; gx++) {
      const px = (gx + 0.5) / n
      const index = gy * n + gx
      const distance = Math.hypot(px - x, py - y)

      if (distance < rBall) {
        // Furche eindruecken: je weiter aussen, desto flacher.
        const target = grooveTarget + (distance / rBall) * 0.15
        height[index] += (target - height[index]) * style.grooveStrength
      } else if (distance < rRim) {
        // Wall: sinusfoermig ansteigend und wieder abfallend.
        // Wichtig: eine bereits vorhandene Furche wird nicht wieder aufgefuellt.
        // Sonst legt der Wall der naechsten Kugelposition Sand in die Furche
        // davor - bei langsamen Stellen wurde die Delle dadurch grau.
        if (height[index] >= BASE_HEIGHT - 0.01) {
          const rimFactor = Math.sin(((distance - rBall) / (rRim - rBall)) * Math.PI)
          const target = BASE_HEIGHT + (rimTarget - BASE_HEIGHT) * rimFactor
          height[index] += (target - height[index]) * style.grooveStrength
        }
      }
    }
  }
}

/**
 * Gerade Strecke zwischen zwei normierten Punkten pfluegen.
 *
 * Die Zwischenschritte sind so dicht, dass keine Luecken entstehen - auch
 * wenn zwei Statusabfragen weit auseinanderliegen.
 */
export function plowSegment(
  field: SandField,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
): void {
  const distance = Math.hypot(bx - ax, by - ay)
  const step = Math.max(1 / field.n, radius * 0.55)
  const count = Math.max(1, Math.ceil(distance / step))

  for (let index = 0; index <= count; index++) {
    const t = index / count
    stampBall(field, ax + (bx - ax) * t, ay + (by - ay) * t, radius)
  }
}

/** Punkt an einer gebrochenen Indexposition (0..last) interpolieren. */
export function thrPointAt(points: ThrPolarPoint[], value: number): ThrPolarPoint {
  const last = points.length - 1
  if (last <= 0) return points[0]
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
 * Polarkurve zwischen zwei gebrochenen Indizes pfluegen.
 *
 * `from` und `to` sind Punktindizes (nicht 0..1). So kann die Spur in
 * kleinen Schritten wachsen, ohne die ganze Datei neu zu zeichnen.
 */
export function plowFraction(
  field: SandField,
  points: ThrPolarPoint[],
  from: number,
  to: number,
  radius: number,
): void {
  if (points.length === 0) return
  const last = points.length - 1
  const start = Math.max(0, Math.min(last, from))
  const end = Math.max(start, Math.min(last, to))
  const first = thrPointAt(points, start)
  let previous = sandPoint(first.theta, first.rho)

  // Startpunkt immer stempeln: so entsteht auch bei Fortschritt 0 ein
  // kleiner Abdruck und die Kugel hat eine sichtbare Spur.
  stampBall(field, previous.x, previous.y, radius)

  for (let index = Math.floor(start) + 1; index <= end; index++) {
    const current = thrPointAt(points, index)
    const next = sandPoint(current.theta, current.rho)
    plowSegment(field, previous.x, previous.y, next.x, next.y, radius)
    previous = next
  }

  // Gebrochenes Ende (z. B. 42,7 % der Datei) exakt nachziehen.
  if (end > Math.floor(end) && end < last) {
    const current = thrPointAt(points, end)
    const next = sandPoint(current.theta, current.rho)
    plowSegment(field, previous.x, previous.y, next.x, next.y, radius)
  }
}

/**
 * Kartesische Tischpunkte (Millimeter, Ursprung = Mitte) pfluegen.
 *
 * Wird fuer die Vorschau des Musterstudios benutzt, das seine Punkte nicht
 * als `.thr`-Polarpunkte vorliegen hat.
 */
export function plowCartesian(
  field: SandField,
  points: ReadonlyArray<{ x: number; y: number }>,
  maxRadius: number,
  radius: number,
): void {
  if (points.length === 0 || !(maxRadius > 0)) return
  const scale = SAND_BED_SCALE / 2 / maxRadius
  const norm = (point: { x: number; y: number }) => ({
    x: 0.5 + point.x * scale,
    y: 0.5 - point.y * scale,
  })

  let previous = norm(points[0])
  stampBall(field, previous.x, previous.y, radius)

  for (let index = 1; index < points.length; index++) {
    const current = norm(points[index])
    plowSegment(field, previous.x, previous.y, current.x, current.y, radius)
    previous = current
  }
}

/**
 * Hohenfeld als RGBA-Bild rendern (Graustufen mit gerichteter Beleuchtung).
 *
 * `target` kann ein vorhandener Puffer sein, damit im Livebetrieb nicht bei
 * jedem Fortschritt ein neues Array entsteht.
 */
export function renderSandField(field: SandField, target?: Uint8ClampedArray): Uint8ClampedArray {
  const { n, height, grain } = field
  const contrast = getSandStyle().contrast
  const out = target && target.length === n * n * 4 ? target : new Uint8ClampedArray(n * n * 4)

  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      const index = gy * n + gx
      const h = height[index]
      // Richtungsableitung: Licht von oben links.
      const left = gx > 0 ? height[index - 1] : h
      const up = gy > 0 ? height[index - n] : h
      const slope = (h - left) * 0.7 + (h - up) * 0.7
      const shade = clamp01(h + slope * contrast + grain[index])

      // Dunkles Neutralgrau: Furchen fast schwarz, Waelle heller.
      const value = Math.round(24 + shade * 62)
      const offset = index * 4
      out[offset] = value + 2
      out[offset + 1] = value
      out[offset + 2] = value - 2
      out[offset + 3] = 255
    }
  }
  return out
}

/**
 * Fertiges Sandbett auf eine Canvas malen (Rand, Relief, Kante).
 *
 * `grid` ist die kleine Canvas mit dem Hohenfeld-Bild; sie wird weich auf
 * die Zielgroesse skaliert. So bleibt das Relief guenstig und trotzdem weich.
 */
export function paintSandBed(
  ctx: CanvasRenderingContext2D,
  grid: HTMLCanvasElement,
  size: number,
): void {
  const center = size / 2
  const radius = center * SAND_BED_SCALE
  ctx.clearRect(0, 0, size, size)

  // Ausserhalb der Sandflaeche bleibt der dunkle Rahmen stehen.
  ctx.fillStyle = SAND_OUTER
  ctx.fillRect(0, 0, size, size)

  ctx.save()
  ctx.beginPath()
  ctx.arc(center, center, radius, 0, Math.PI * 2)
  ctx.clip()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(grid, 0, 0, size, size)

  // Leichte Abdunklung zum Rand hin gibt der Flaeche Tiefe.
  const vignette = ctx.createRadialGradient(center, center, radius * 0.72, center, center, radius)
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.42)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, size, size)
  ctx.restore()

  // Dunkle Kante direkt am Sand und eine feine helle Linie darueber.
  ctx.beginPath()
  ctx.arc(center, center, radius, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)'
  ctx.lineWidth = Math.max(1, size * 0.008)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(center, center, radius - Math.max(1, size * 0.004), 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.lineWidth = Math.max(1, size * 0.002)
  ctx.stroke()
}

/** Inhalt einer statischen Sandbett-Vorschau. */
export interface SandPreviewSource {
  /** Polarpunkte aus einer `.thr`-Datei (Firmware-Konvention). */
  points?: ThrPolarPoint[]
  /** Kartesische Tischpunkte (Millimeter, Ursprung = Mitte). */
  vertices?: ReadonlyArray<{ x: number; y: number }>
  /** Tischradius fuer `vertices` (Millimeter). */
  maxRadius?: number
  /** Optionale Kugelposition aus `/sand_status` (theta/rho). */
  ball?: { theta: number; rho: number } | null
}

/**
 * Komplette statische Vorschau auf eine Canvas malen.
 *
 * Dieselbe Optik benutzen die Mini-Vorschauen im UI und das PNG, das beim
 * Hochladen auf der SD-Karte abgelegt wird. Deshalb liegt der Ablauf hier
 * zentral und nicht doppelt in den Komponenten.
 */
export function paintSandPreview(
  ctx: CanvasRenderingContext2D,
  pixel: number,
  source: SandPreviewSource,
): void {
  const { points, vertices, maxRadius = 1, ball = null } = source
  const n = fieldResolution(pixel)
  const field = createSandField(n)

  if (points && points.length > 0) {
    plowFraction(field, points, 0, points.length - 1, previewPlowRadius(n))
  } else if (vertices && vertices.length > 1) {
    plowCartesian(field, vertices, maxRadius, previewPlowRadius(n))
  }

  // Hohenfeld einmal in eine kleine Canvas schreiben und weich hochskalieren.
  const grid = document.createElement('canvas')
  grid.width = n
  grid.height = n
  const gridCtx = grid.getContext('2d')
  if (!gridCtx) return
  const image = new ImageData(n, n)
  image.data.set(renderSandField(field))
  gridCtx.putImageData(image, 0, 0)

  paintSandBed(ctx, grid, pixel)

  if (ball) {
    const position = sandPoint(ball.theta, ball.rho)
    drawSteelBall(ctx, position.x * pixel, position.y * pixel, ballPixelRadius(pixel))
  }
}

/** Metallische Stahlkugel mit Glanzpunkt und Kontaktschatten. */
export function drawSteelBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  const r = Math.max(2, radius)

  // Kontaktschatten leicht nach unten rechts.
  ctx.beginPath()
  ctx.ellipse(x + r * 0.22, y + r * 0.32, r * 1.12, r * 0.9, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'
  ctx.fill()

  const gradient = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.08, x, y, r)
  gradient.addColorStop(0, '#ffffff')
  gradient.addColorStop(0.35, '#e4e4e7')
  gradient.addColorStop(0.8, '#71717a')
  gradient.addColorStop(1, '#18181b')

  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // Kleiner harter Glanzpunkt wie bei poliertem Stahl.
  ctx.beginPath()
  ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.2, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
  ctx.fill()
}
