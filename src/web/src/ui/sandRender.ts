// Sand-Relief fuer das Sandbett: Hohenfeld, Kugelfurche und Sandfarbenbild.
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
//   - die warme Sandpalette des Originals (etwas dunkler wirkend durch die
//     abgeschwaechte Vignette und den dunklen Rahmen),
//   - Hohenfeld in normierten Bettkoordinaten statt Pixelkoordinaten,
//   - deterministisches Korn (gleiche Optik in allen Vorschauen),
//   - keine globale Rueckfederung: eine Furche bleibt bis zum Clear-Muster,
//   - Aufloesung richtet sich nach der Canvas-Groesse,
//   - die Spur wird aus dem echten `/sand_status`-Fortschritt gezogen statt
//     aus einer erfundenen Uhr,
//   - die Formwerte sind ueber `ui/sandStyle.ts` einstellbar (Eigenentwicklung).
//     Der Wall wird dabei auf einen Zielwert statt additiv aufgebaut, damit
//     langsame Musterstellen keine grauen Kleckse erzeugen,
//   - die Farbrampe, Lichtrichtung, Kornstaerke und die optionale Rueckfederung
//     stammen aus derselben Quelle wie das Relief und sind jetzt Regler
//     (siehe auch `docs/quellen.md`, Eintrag ST-025),
//   - statische Vorschauen werden ueberabtastet und weich heruntergerechnet
//     (Quelle: `original-source/dune-weaver/modules/core/preview.py` aus dem
//     Repo `dune-weaver`: RENDER_SIZE 2048, DISPLAY_SIZE 512, LANCZOS),
//     damit auch sehr feine Linien erhalten bleiben.
//
// Die reinen Rechenfunktionen sind absichtlich ohne DOM, damit sie in
// `vitest` ohne Browser geprueft werden koennen.

import type { ThrPolarPoint } from '../pattern/thrPreview'
import { interpolateThrRange } from '../pattern/thrPreview'
import { getSandStyle } from './sandStyle'
import type { SandPalette, SandRimProfile } from './sandStyle'

// Die Interpolation liegt zentral in `thrPreview.ts`, damit Mini-Vorschau und
// Live-Sandbett exakt dieselbe Polarkurve zeichnen. Hier nur re-exportiert,
// weil die bestehenden Aufrufer und Tests sie aus dem Renderer kennen.
export { thrPointAt } from '../pattern/thrPreview'

/** Radius der Sandflaeche im Verhaeltnis zur halben Canvas-Breite. */
export const SAND_BED_SCALE = 0.9
/** Dunkler, leicht warmer Rand ausserhalb der Sandflaeche (wie sand.html). */
export const SAND_OUTER = '#141417'

/** Hoehe der ebenen Sandflaeche (0 = tiefe Furche, 1 = hoher Wall). */
export const BASE_HEIGHT = 0.5

/**
 * Skalierung der Richtungsableitung. Der Standardwinkel 315° (Licht oben
 * links) muss exakt die bisherige Formel `(h - links) * 0.7 + (h - oben) * 0.7`
 * ergeben; dafür wird die trigonometrische Komponente um sqrt(2) skaliert.
 */
const LIGHT_SCALE = 0.7 * Math.SQRT2

interface SandPaletteColors {
  /** RGB der tiefsten Furche. */
  r0: number
  g0: number
  b0: number
  /** RGB-Zuwachs bis zum hellen Wall. */
  rSpan: number
  gSpan: number
  bSpan: number
}

/** `warm` ist die unveraenderte Rampe aus sand.html, die anderen sind Stilvarianten. */
const SAND_PALETTES: Record<SandPalette, SandPaletteColors> = {
  warm: { r0: 135, g0: 100, b0: 62, rSpan: 105, gSpan: 108, bSpan: 105 },
  neutral: { r0: 118, g0: 116, b0: 112, rSpan: 118, gSpan: 120, bSpan: 124 },
  hell: { r0: 168, g0: 156, b0: 138, rSpan: 82, gSpan: 86, bSpan: 84 },
  dunkel: { r0: 92, g0: 74, b0: 54, rSpan: 132, gSpan: 128, bSpan: 118 },
}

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

/**
 * Querprofil des Walls. `sinus` ist der unveraenderte Standard aus sand.html;
 * `flach` bildet ein Plateau, `spitz` eine schmale Dreieckskante.
 */
function rimShape(t: number, profile: SandRimProfile): number {
  const position = clamp01(t)
  if (profile === 'flach') return Math.min(1, position / 0.35, (1 - position) / 0.35)
  if (profile === 'spitz') return 1 - Math.abs(2 * position - 1)
  return Math.sin(position * Math.PI)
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
  // Die Kornstaerke kommt aus dem gemeinsamen Stil; 0.14 ist der unveraenderte Standard.
  const grainStrength = getSandStyle().grainStrength
  for (let index = 0; index < grain.length; index++) {
    grain[index] = (random() - 0.5) * grainStrength
  }
  return { n: size, height, grain }
}

/** Hohenfeld wieder einebnen (z. B. bei Musterwechsel), Korn bleibt. */
export function resetSandField(field: SandField): void {
  field.height.fill(BASE_HEIGHT)
}

/**
 * Optionale Rueckfederung des Live-Sandbetts: alte Furchen hellen sich langsam
 * auf. Quelle: original-source/sand.html, Klasse `SisyphusBallLoader`
 * (Rueckfederung im Hohenfeld, ca. Zeile 1013/1081). Standardmaessig 0, also
 * bleibt eine Furche wie bisher bis zum Clear-Muster stehen. Der Wert wird als
 * Anteil pro 60-Hz-Frame verstanden und auf die echte Framezeit umgerechnet.
 *
 * Rueckgabe: ob sich etwas geaendert hat (dann muss das Bild neu gezeichnet
 * werden).
 */
export function relaxSandField(field: SandField, seconds: number): boolean {
  const rate = getSandStyle().relaxation
  if (rate <= 0 || seconds <= 0) return false
  const amount = Math.min(0.5, 1 - Math.pow(1 - Math.min(1, rate), seconds * 60))
  let changed = false
  for (let index = 0; index < field.height.length; index++) {
    const height = field.height[index]
    if (height === BASE_HEIGHT) continue
    const next = height + (BASE_HEIGHT - height) * amount
    // Nahe der Ebene exakt einrasten, sonst liefe die Animation unendlich.
    field.height[index] = Math.abs(BASE_HEIGHT - next) < 0.0001 ? BASE_HEIGHT : next
    changed = true
  }
  return changed
}

/**
 * Aufloesung des Hohenfelds fuer das **live** Sandbett (Canvas-Kante in
 * Geraetepixeln).
 *
 * Standardmaessig etwa zwei Geraetepixel pro Zelle: fein genug fuer weiche
 * Furchen, grob genug fuer flüssige Frames auf dem Handy. Mit `highQuality`
 * wird dieselbe Ueberabtastung wie in der statischen Vorschau verwendet - der
 * Nutzer nimmt dann bewusst den hoeheren Frame-Aufwand in Kauf.
 */
export function fieldResolution(pixelSize: number, highQuality = false): number {
  return highQuality
    ? previewFieldResolution(pixelSize)
    : Math.max(40, Math.min(220, Math.round(pixelSize / 2)))
}

/**
 * Kugelradius fuer das live laufende Sandbett (normiert).
 *
 * Im hohen Modus gilt derselbe duenne Radius wie in der statischen Vorschau;
 * sonst bleibt der groessere Standardwert, damit die Spur auch auf dem
 * groben Feld lückenlos ist.
 */
export function livePlowRadius(n: number, highQuality = false): number {
  const style = getSandStyle()
  return highQuality
    ? previewPlowRadius(n)
    : Math.max(0.012, 2 / n) * style.ballRadius * style.liveLineFactor
}

/**
 * Ueberabtastung statischer Vorschauen.
 *
 * Das Hohenfeld wird mit doppelter Zielkante gerechnet und danach weich
 * verkleinert. Bei feinen Mustern bleiben die Linien so getrennt, statt in
 * einer groben Zelle zu verschmelzen. Der Deckel begrenzt Speicher und
 * Rechenzeit bei sehr grossen Canvases.
 *
 * Quelle des Prinzips: original-source/dune-weaver/modules/core/preview.py
 * (`RENDER_SIZE = 2048`, `DISPLAY_SIZE = 512`, LANCZOS-Reduktion).
 * Die Konstanten sind die Werkseinstellung; die Regler liegen in `sandStyle.ts`.
 */
export const PREVIEW_SUPERSAMPLE = 2
export const PREVIEW_FIELD_MAX = 1024

export function previewFieldResolution(pixelSize: number): number {
  const style = getSandStyle()
  return Math.max(64, Math.min(style.previewFieldMax, Math.round(pixelSize * style.previewSupersample)))
}

/**
 * Linienbreite statischer Vorschauen (normiert).
 *
 * Die alten Werte (`max(0.028, 2.4/n)`) waren bei hohen Aufloesungen von der
 * festen Untergrenze beherrscht: 0.028 entsprachen im 512er-Bild rund 14 px,
 * weshalb benachbarte Linien zu einem Block zusammenliefen. Jetzt ist die
 * Breite nur so gross wie noetig, damit die Spur lückenlos ist
 * (mindestens 1,6 Zellen), und kann ueber die Sand-Optik verstellt werden.
 */
export function previewPlowRadius(n: number): number {
  const style = getSandStyle()
  return Math.max(0.006, 1.6 / n) * style.ballRadius * style.previewLineFactor
}

/**
 * Ueberabtastetes Hohenfeld weich auf die Zielgroesse verkleinern.
 *
 * Es wird schrittweise halbiert (jeweils mit `imageSmoothingQuality = high`).
 * Das entspricht praktisch einer Mipmap-Kette und kommt dem LANCZOS-Ergebnis
 * aus `dune-weaver` nahe, ohne eine Bibliothek oder einen eigenen Kernel zu
 * brauchen.
 */
export function downscaleFieldImage(source: HTMLCanvasElement, targetSize: number): HTMLCanvasElement {
  let current = source
  while (current.width > targetSize) {
    const nextSize = Math.max(targetSize, Math.ceil(current.width / 2))
    const next = document.createElement('canvas')
    next.width = nextSize
    next.height = nextSize
    const ctx = next.getContext('2d')
    if (!ctx) return current
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = getSandStyle().smoothingQuality
    ctx.drawImage(current, 0, 0, nextSize, nextSize)
    current = next
  }
  return current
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

/** Bewegungsrichtung eines Kugelstempels (normierte Bettkoordinaten). */
export interface StampDirection {
  x: number
  y: number
}

/**
 * Kugel an einer Stelle in den Sand druecken.
 *
 * Innen: Furche. Direkt daneben: Wall aus verdraengtem Sand. Die Werte
 * folgen dem Original, nur ohne dessen globale Rueckfederung.
 *
 * Wird eine Bewegungsrichtung übergeben, liegt der Wall **seitlich der Spur**
 * statt rund um die Kugel. Das entspricht eher dem realen Tisch: Die Kugel
 * schiebt Sand nach links und rechts, nicht nach vorn und hinten. Ohne
 * Richtung bleibt das runde Stampfen erhalten (Statische Vorschau und Tests).
 */
export function stampBall(
  field: SandField,
  x: number,
  y: number,
  radius: number,
  direction?: StampDirection,
): void {
  const { n, height } = field
  const style = getSandStyle()
  const rBall = Math.max(1 / n, radius)
  const rRim = rBall * style.rimWidth
  const grooveTarget = Math.max(0, BASE_HEIGHT - style.grooveDepth)
  // Der Wall strebt einem Zielwert entgegen statt bei jedem Stempel weiter
  // addiert zu werden. Bei sehr langsamen Stellen wurde sonst dieselbe Zelle
  // hunderte Male getroffen und der Rand lief gegen 1 (hellgraue Kleckse).
  const rimTarget = Math.min(1, BASE_HEIGHT + style.rimHeight)

  // Richtung normalisieren; ein ungueltiger Vektor bedeutet „stehende Kugel“.
  let dir: StampDirection | undefined
  if (direction) {
    const length = Math.hypot(direction.x, direction.y)
    if (length > 0) dir = { x: direction.x / length, y: direction.y / length }
  }
  const perp = dir ? { x: -dir.y, y: dir.x } : null

  const minX = Math.max(0, Math.floor((x - rRim) * n))
  const maxX = Math.min(n - 1, Math.ceil((x + rRim) * n))
  const minY = Math.max(0, Math.floor((y - rRim) * n))
  const maxY = Math.min(n - 1, Math.ceil((y + rRim) * n))

  for (let gy = minY; gy <= maxY; gy++) {
    const py = (gy + 0.5) / n
    for (let gx = minX; gx <= maxX; gx++) {
      const px = (gx + 0.5) / n
      const index = gy * n + gx
      const dx = px - x
      const dy = py - y

      // Querabstand zur Bewegungsrichtung bestimmt die Furche. Ohne Richtung
      // ist er einfach der Abstand zur Kugelmitte.
      let across = Math.hypot(dx, dy)
      let along = 0
      if (dir && perp) {
        across = Math.abs(dx * perp.x + dy * perp.y)
        along = Math.abs(dx * dir.x + dy * dir.y)
      }
      // Etwas Laenge entlang der Spur zulassen, damit aufeinanderfolgende
      // Stempel keine Luecken im Wall hinterlassen.
      if (along > rBall * 1.1) continue

      if (across < rBall) {
        // Furche eindruecken: je weiter aussen, desto flacher. Der Randanstieg
        // ist ein eigener Stilwert (Standard 0.15 wie bisher).
        const target = grooveTarget + (across / rBall) * style.grooveEdge
        height[index] += (target - height[index]) * style.grooveStrength
      } else if (across < rRim) {
        // Wall: ansteigend und wieder abfallend, mit waehlbarem Querprofil.
        // Wichtig: eine bereits vorhandene Furche wird nicht wieder aufgefuellt.
        // Sonst legt der Wall der naechsten Kugelposition Sand in die Furche
        // davor - bei langsamen Stellen wurde die Delle dadurch grau.
        if (height[index] >= BASE_HEIGHT - 0.01) {
          const rimFactor = rimShape((across - rBall) / (rRim - rBall), style.rimProfile)
          const target = BASE_HEIGHT + (rimTarget - BASE_HEIGHT) * rimFactor
          // Die Wall-Geschwindigkeit ist unabhaengig von der Furchenstaerke.
          height[index] += (target - height[index]) * style.rimStrength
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
  const direction: StampDirection | undefined =
    distance > 0 ? { x: (bx - ax) / distance, y: (by - ay) / distance } : undefined

  for (let index = 0; index <= count; index++) {
    const t = index / count
    stampBall(field, ax + (bx - ax) * t, ay + (by - ay) * t, radius, direction)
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

  // Dieselbe Polarkurve wie in der Mini-Vorschau: Zwischenpunkte liegen auf
  // dem Arm-Bogen, nicht auf einer Sehne durch die Cartesian-Punkte.
  const curve = interpolateThrRange(points, from, to, { maxAngle: Math.PI / 64 })
  if (curve.length === 0) return

  const first = sandPoint(curve[0].theta, curve[0].rho)
  // Startpunkt immer stempeln: so entsteht auch bei Fortschritt 0 ein
  // kleiner Abdruck und die Kugel hat eine sichtbare Spur.
  stampBall(field, first.x, first.y, radius)
  let previous = first

  for (let index = 1; index < curve.length; index++) {
    const current = sandPoint(curve[index].theta, curve[index].rho)
    plowSegment(field, previous.x, previous.y, current.x, current.y, radius)
    previous = current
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
 * Hohenfeld als RGBA-Bild rendern (Sandfarben mit gerichteter Beleuchtung).
 *
 * `target` kann ein vorhandener Puffer sein, damit im Livebetrieb nicht bei
 * jedem Fortschritt ein neues Array entsteht.
 */
export function renderSandField(field: SandField, target?: Uint8ClampedArray): Uint8ClampedArray {
  const { n, height, grain } = field
  const style = getSandStyle()
  const palette = SAND_PALETTES[style.palette]
  // 0° = Licht von oben, 90° = rechts, 315° = der bisherige Standard oben links.
  const angle = (style.lightAngle * Math.PI) / 180
  const lightX = -Math.sin(angle) * LIGHT_SCALE
  const lightY = Math.cos(angle) * LIGHT_SCALE
  const out = target && target.length === n * n * 4 ? target : new Uint8ClampedArray(n * n * 4)

  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      const index = gy * n + gx
      const h = height[index]
      // Richtungsableitung in die gewaehlte Lichtrichtung.
      const left = gx > 0 ? height[index - 1] : h
      const up = gy > 0 ? height[index - n] : h
      const slope = (h - left) * lightX + (h - up) * lightY
      const lit = clamp01(h + slope * style.contrast + grain[index])
      const shade = clamp01(Math.pow(lit, style.toneGamma))

      // Furchen dunkel, Waelle hell. Die Sättigung wird um den Grauwert
      // herum skaliert, damit `colorGain = 1` exakt die Altpalette ergibt.
      const r = palette.r0 + shade * palette.rSpan
      const g = palette.g0 + shade * palette.gSpan
      const b = palette.b0 + shade * palette.bSpan
      const gray = (r + g + b) / 3
      const offset = index * 4
      out[offset] = Math.round(255 * clamp01((gray + (r - gray) * style.colorGain) / 255))
      out[offset + 1] = Math.round(255 * clamp01((gray + (g - gray) * style.colorGain) / 255))
      out[offset + 2] = Math.round(255 * clamp01((gray + (b - gray) * style.colorGain) / 255))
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
  ctx.imageSmoothingQuality = getSandStyle().smoothingQuality
  ctx.drawImage(grid, 0, 0, size, size)

  // Abdunklung zum Rand hin gibt der Flaeche Tiefe; 0 macht sie flach.
  const vignetteStrength = getSandStyle().vignetteStrength
  const vignette = ctx.createRadialGradient(center, center, radius * 0.72, center, center, radius)
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vignette.addColorStop(1, `rgba(0, 0, 0, ${vignetteStrength})`)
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
  // Statische Bilder werden ueberabtastet: feine Muster brauchen mehr Zellen,
  // als die Animation sie sich leisten kann (siehe `previewFieldResolution`).
  const n = previewFieldResolution(pixel)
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

  // Erst schrittweise verkleinern, dann in den runden Bett-Rahmen zeichnen.
  paintSandBed(ctx, downscaleFieldImage(grid, pixel), pixel)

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
  const style = getSandStyle()
  if (style.ballStyle === 'aus') return
  const r = Math.max(2, radius)

  // Kontaktschatten leicht nach unten rechts; 0 schaltet ihn komplett aus.
  if (style.ballShadow > 0) {
    ctx.beginPath()
    ctx.ellipse(x + r * 0.22, y + r * 0.32, r * 1.12, r * 0.9, 0, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(0, 0, 0, ${style.ballShadow})`
    ctx.fill()
  }

  if (style.ballStyle === 'flach') {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = '#d4d4d8'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(39, 39, 42, 0.7)'
    ctx.lineWidth = Math.max(1, r * 0.12)
    ctx.stroke()
    return
  }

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

/**
 * Kalibrierungs-Marker: gemeldete θ/ρ-Position gegen aus der Datei abgeleitete
 * Position zeichnen (Eigenentwicklung, keine Portierung).
 *
 * Beide Marker liegen in normierten Bettkoordinaten (0..1) und werden erst hier
 * in Bildpunkte umgerechnet. Weichen sie ab, ist entweder der Fortschritt der
 * Firmware nicht synchron zur Datei oder die Nullstellung des Tisches
 * (ThetaOffset) muss nachgezogen werden. Die Verbindungslinie macht die
 * Abweichung auch auf einem kleinen Handy-Display sichtbar.
 */
export function drawPositionDebug(
  ctx: CanvasRenderingContext2D,
  pixel: number,
  reported: { x: number; y: number } | null,
  derived: { x: number; y: number } | null,
): void {
  if (!reported && !derived) return

  const toPixel = (point: { x: number; y: number }) => ({ x: point.x * pixel, y: point.y * pixel })
  const status = reported ? toPixel(reported) : null
  const file = derived ? toPixel(derived) : null
  const marker = Math.max(6, pixel * 0.016)
  const fontSize = Math.max(10, Math.round(pixel * 0.028))

  ctx.save()

  if (status && file) {
    ctx.beginPath()
    ctx.moveTo(status.x, status.y)
    ctx.lineTo(file.x, file.y)
    ctx.strokeStyle = 'rgba(255, 215, 73, 0.9)'
    ctx.lineWidth = Math.max(1, pixel * 0.003)
    ctx.setLineDash?.([marker * 0.5, marker * 0.4])
    ctx.stroke()
    ctx.setLineDash?.([])
  }

  const markerAt = (point: { x: number; y: number }, color: string, label: string) => {
    ctx.beginPath()
    ctx.arc(point.x, point.y, marker, 0, Math.PI * 2)
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(1.5, pixel * 0.004)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(point.x - marker * 1.5, point.y)
    ctx.lineTo(point.x + marker * 1.5, point.y)
    ctx.moveTo(point.x, point.y - marker * 1.5)
    ctx.lineTo(point.x, point.y + marker * 1.5)
    ctx.stroke()

    ctx.font = `${fontSize}px system-ui, sans-serif`
    const text = ctx.measureText(label).width
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
    ctx.fillRect(point.x + marker, point.y - marker * 2.6, text + 8, fontSize + 6)
    ctx.fillStyle = color
    ctx.fillText(label, point.x + marker + 4, point.y - marker * 1.3)
  }

  if (status) markerAt(status, '#4dd0e1', 'Status θ/ρ')
  if (file) markerAt(file, '#ffd749', 'Datei')

  ctx.restore()
}
