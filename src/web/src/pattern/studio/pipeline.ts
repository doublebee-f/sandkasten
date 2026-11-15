// Werkzeugweg-Pipeline des Musterstudios.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/app.js
// Uebernommen: Layer-Transformation (Skalieren/Drehen/Verschieben), Clip gegen
// den Tischradius, Verbindungen zwischen Layern (direkt oder am Rand),
// optionale Start-/Endpunkte, Zusammenbau des Werkzeugwegs und der
// `.thr`-Export inklusive 2-mm-Downsampling.
//
// Angepasst fuer die Web-App:
//  - Reine Funktionen ohne DOM/localStorage; der Zustand kommt als Parameter.
//  - `subsample` und `toThetaRho` werden aus dem Sandify-Port
//    (`src/pattern/geometry.ts`) wiederverwendet - dieselbe Rechnung wie im
//    Studio, aber nur einmal im Projekt.
//  - Der SVG-Zeichencode des Studios bleibt in der UI (`StudioPreview`).

import { subsample, toThetaRho } from '../geometry'
import type { Vertex } from '../geometry'
import { shapeModels } from './registry'
import type {
  EndpointTarget,
  MachineSettings,
  ShapeType,
  StudioLayer,
  StudioPoint,
  StudioState,
  Toolpath,
  ToolpathSegment,
} from './types'

/** Standardmaschine des Studios (Sandtisch-Radius in Millimetern). */
export const DEFAULT_MACHINE: MachineSettings = {
  maxRadius: 250,
  polarRhoMax: 1,
  startPoint: 'none',
  endPoint: 'none',
}

/** Maximale Segmentlaenge beim Export (Studio-Standard). */
const MAX_SEGMENT_LENGTH = 2

const numberOr = (value: unknown, fallback: number): number => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** Rohzustand eines Layers pruefen und auf den aktuellen Stand bringen. */
export function normalizeLayer(input: unknown): StudioLayer | null {
  if (!input || typeof input !== 'object') return null
  const layer = input as Partial<StudioLayer> & { points?: unknown }
  if (typeof layer.id !== 'string') return null

  const type = (layer.type && shapeModels[layer.type as ShapeType] ? layer.type : 'polyline') as ShapeType
  const savedShape =
    layer.shape && typeof layer.shape === 'object'
      ? layer.shape
      : type === 'polyline' && Array.isArray(layer.points)
        ? { points: layer.points }
        : {}

  return {
    id: layer.id,
    name: typeof layer.name === 'string' && layer.name.trim() ? layer.name : 'Layer',
    type,
    shape: shapeModels[type].normalizeState(savedShape),
    visible: layer.visible !== false,
    x: numberOr(layer.x, 0),
    y: numberOr(layer.y, 0),
    width: numberOr(layer.width, 100) > 0 ? numberOr(layer.width, 100) : 100,
    height: numberOr(layer.height, 100) > 0 ? numberOr(layer.height, 100) : 100,
    rotation: numberOr(layer.rotation, 0),
    aspectRatio: numberOr(layer.aspectRatio, 1) || 1,
    maintainAspectRatio: layer.maintainAspectRatio !== false,
    connectionMethod: layer.connectionMethod === 'perimeter' ? 'perimeter' : 'line',
  }
}

// Teure Generatoren (Labyrinth, Kreispacker, ...) nur einmal je Formzustand
// berechnen. Der Schluessel enthaelt alles, was die Rohgeometrie beeinflusst.
const shapeGeometryCache = new Map<string, Vertex[]>()

/** Rohgeometrie eines Layers in Formkoordinaten (vor Skalierung/Drehung). */
export function shapeVertices(layer: StudioLayer, machine: MachineSettings): Vertex[] {
  const model = shapeModels[layer.type]
  if (!model.cacheGeometry) return model.getVertices(layer, machine)

  const key = `${layer.type}:${machine.maxRadius}:${JSON.stringify(layer.shape)}`
  const cached = shapeGeometryCache.get(key)
  if (cached) return cached

  const vertices = model.getVertices(layer, machine)
  if (shapeGeometryCache.size >= 8) {
    const oldest = shapeGeometryCache.keys().next().value
    if (oldest !== undefined) shapeGeometryCache.delete(oldest)
  }
  shapeGeometryCache.set(key, vertices)
  return vertices
}

/**
 * Formgeometrie in Tischkoordinaten umrechnen.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * `transformedPoints`.
 */
export function transformedPoints(layer: StudioLayer, machine: MachineSettings): StudioPoint[] {
  const model = shapeModels[layer.type]
  const vertices = shapeVertices(layer, machine)
  if (vertices.length < 1) return []
  if (model.fixedMachineGeometry) return vertices
  if (model.fixedSize) {
    return vertices.map((point) => ({ x: point.x + Number(layer.x || 0), y: point.y + Number(layer.y || 0) }))
  }

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const point of vertices) {
    minX = Math.min(minX, point.x)
    maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y)
    maxY = Math.max(maxY, point.y)
  }

  const sourceWidth = maxX - minX || 1
  const sourceHeight = maxY - minY || 1
  const scaleX = Number(layer.width) / sourceWidth
  const scaleY = Number(layer.height) / sourceHeight
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  const rotation = (-Number(layer.rotation || 0) * Math.PI) / 180

  return vertices.map((point) => {
    const localX = (point.x - centerX) * scaleX
    const localY = (point.y - centerY) * scaleY
    return {
      x: localX * Math.cos(rotation) - localY * Math.sin(rotation) + Number(layer.x || 0),
      y: localX * Math.sin(rotation) + localY * Math.cos(rotation) + Number(layer.y || 0),
    }
  })
}

const distance = (a: StudioPoint, b: StudioPoint): number => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Seitenverhaeltnis aus der Rohgeometrie uebernehmen.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * `updateLayerAspect`.
 */
export function updateLayerAspect(layer: StudioLayer, machine: MachineSettings): StudioLayer {
  const vertices = shapeVertices(layer, machine)
  if (vertices.length < 2) return layer
  const xs = vertices.map((point) => point.x)
  const ys = vertices.map((point) => point.y)
  const width = Math.max(...xs) - Math.min(...xs)
  const height = Math.max(...ys) - Math.min(...ys)
  if (width <= 0 || height <= 0) return layer
  const aspectRatio = width / height
  return {
    ...layer,
    aspectRatio,
    height: layer.maintainAspectRatio ? layer.width / aspectRatio : layer.height,
  }
}

function nearestPerimeterPoint(point: StudioPoint, maxRadius: number): StudioPoint {
  const length = Math.hypot(point.x, point.y)
  if (!length) return { x: maxRadius, y: 0 }
  return { x: (point.x * maxRadius) / length, y: (point.y * maxRadius) / length }
}

function nearestMachinePoint(point: StudioPoint, maxRadius: number): StudioPoint {
  const length = Math.hypot(point.x, point.y)
  if (length > maxRadius) {
    const scale = (maxRadius - 0.0001) / length
    return { x: point.x * scale, y: point.y * scale }
  }
  return point
}

/**
 * Verbindung zwischen zwei Layern.
 *
 * `perimeter` laeuft am Tischrand entlang, damit die Kugel nicht kreuz und
 * quer durch das fertige Muster faehrt.
 */
export function connectorPoints(
  start: StudioPoint,
  end: StudioPoint,
  method: StudioLayer['connectionMethod'],
  maxRadius: number,
): StudioPoint[] {
  if (method !== 'perimeter' || !maxRadius) return [start, end]
  const endAngle = Math.atan2(end.y, end.x)
  const from = Math.atan2(start.y, start.x)
  let delta = endAngle - from
  if (delta > Math.PI) delta -= 2 * Math.PI
  if (delta < -Math.PI) delta += 2 * Math.PI
  const steps = Math.max(2, Math.ceil((Math.abs(delta) * maxRadius) / 2))
  const result: StudioPoint[] = [start]
  for (let i = 0; i <= steps; i++) {
    const angle = from + (delta * i) / steps
    result.push({ x: Math.cos(angle) * maxRadius, y: Math.sin(angle) * maxRadius })
  }
  result.push(end)
  return result
}

function tracePerimeter(start: StudioPoint, end: StudioPoint, maxRadius: number): StudioPoint[] {
  const startAngle = Math.atan2(start.y, start.x)
  const endAngle = Math.atan2(end.y, end.x)
  let resolution = (2 * Math.PI) / 128
  let delta = (endAngle - startAngle + 2 * Math.PI) % (2 * Math.PI)
  if (delta > Math.PI) delta -= 2 * Math.PI
  if (delta < 0) resolution *= -1
  const trace: StudioPoint[] = []
  for (let step = 0; step < delta / resolution; step++) {
    const angle = resolution * step + startAngle
    trace.push({ x: Math.cos(angle) * maxRadius, y: Math.sin(angle) * maxRadius })
  }
  return trace
}

function segmentIntersections(
  start: StudioPoint,
  end: StudioPoint,
  maxRadius: number,
): { intersection: boolean; points: Array<{ point: StudioPoint; on: boolean }> } {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  if (!length) return { intersection: false, points: [] }
  const direction = { x: dx / length, y: dy / length }
  const t = -direction.x * start.x - direction.y * start.y
  const closest = { x: direction.x * t + start.x, y: direction.y * t + start.y }
  const distanceToLine = Math.hypot(closest.x, closest.y)
  if (distanceToLine >= maxRadius) return { intersection: false, points: [] }
  const dt = Math.sqrt(maxRadius * maxRadius - distanceToLine * distanceToLine)
  const candidates = [t - dt, t + dt].map((offset) => ({
    x: direction.x * offset + start.x,
    y: direction.y * offset + start.y,
  }))
  const onSegment = (point: StudioPoint) =>
    Math.abs(distance(start, point) + distance(end, point) - length) < 0.001
  const points = candidates.map((point) => ({ point, on: onSegment(point) }))
  return points.some((point) => point.on) ? { intersection: true, points } : { intersection: false, points: [] }
}

function clipSegment(start: StudioPoint, end: StudioPoint, maxRadius: number): StudioPoint[] {
  const startRadius = Math.hypot(start.x, start.y)
  const endRadius = Math.hypot(end.x, end.y)
  if (startRadius <= maxRadius && endRadius <= maxRadius) return [start, end]
  if (distance(start, end) < 0.00001) return [nearestMachinePoint(start, maxRadius)]

  const intersections = segmentIntersections(start, end, maxRadius)
  if (!intersections.intersection) return tracePerimeter(start, end, maxRadius)
  if (!intersections.points[0].on && !intersections.points[1].on) return tracePerimeter(start, end, maxRadius)

  if (startRadius > maxRadius + 1e-9 && endRadius > maxRadius + 1e-9) {
    const first = intersections.points[0].point
    const second = intersections.points[1].point
    return [...tracePerimeter(start, first, maxRadius), first, second, ...tracePerimeter(second, end, maxRadius)]
  }

  if (startRadius <= maxRadius) {
    const first =
      intersections.points[0].on && distance(intersections.points[0].point, start) > 0.0001
        ? intersections.points[0].point
        : intersections.points[1].point
    return [start, ...tracePerimeter(first, end, maxRadius), nearestPerimeterPoint(end, maxRadius)]
  }

  const first = intersections.points[0].on ? intersections.points[0].point : intersections.points[1].point
  return [...tracePerimeter(start, first, maxRadius), first, end]
}

/**
 * Polylinie am Tischrand abschneiden.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * `clipPolyline`/`clipSegment`.
 */
export function clipPolyline(points: StudioPoint[], maxRadius: number): StudioPoint[] {
  if (!points.length) return []
  const clipped: StudioPoint[] = [nearestMachinePoint(points[0], maxRadius)]
  for (let index = 1; index < points.length; index++) {
    const segment = clipSegment(points[index - 1], points[index], maxRadius)
    segment.forEach((point) => {
      if (point !== points[index - 1]) clipped.push(nearestMachinePoint(point, maxRadius))
    })
  }

  // Identische Punkte entfernen (Rundung auf 0,001 mm).
  const clean: StudioPoint[] = []
  for (const point of clipped) {
    const rounded = { x: Math.round(point.x * 1000) / 1000, y: Math.round(point.y * 1000) / 1000 }
    if (!clean.length || distance(clean[clean.length - 1], rounded) > 0.001) clean.push(rounded)
  }
  return clean
}

/**
 * Gesamten Werkzeugweg bauen: sichtbare Layer in Reihenfolge, Verbindungen,
 * Clipping und optionale Start-/Endpunkte.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * `buildToolpath`.
 */
export function buildToolpath(state: StudioState): Toolpath {
  const maxRadius = Number(state.machine.maxRadius)
  const layers = state.layers
    .filter((layer) => layer.visible)
    .map((layer) => ({ layer, points: transformedPoints(layer, state.machine) }))
    .filter((item) => item.points.length)
  if (!layers.length) return { points: [], segments: [] }

  const segments: ToolpathSegment[] = []
  layers.forEach(({ layer, points }, index) => {
    if (index > 0) {
      const previous = layers[index - 1]
      const rawConnector = connectorPoints(
        previous.points[previous.points.length - 1],
        points[0],
        previous.layer.connectionMethod,
        maxRadius,
      )
      segments.push({
        kind: 'connector',
        layerId: previous.layer.id,
        points: clipPolyline(rawConnector, maxRadius),
      })
    }
    segments.push({ kind: 'layer', layerId: layer.id, points: clipPolyline(points, maxRadius) })
  })

  const points: StudioPoint[] = []
  for (const segment of segments) {
    for (const point of segment.points) {
      if (!points.length || distance(points[points.length - 1], point) > 0.001) points.push(point)
    }
  }
  if (!points.length) return { points: [], segments: [] }

  const endpoint = (target: EndpointTarget, point: StudioPoint): StudioPoint | null => {
    if (target === 'center') return { x: 0, y: 0 }
    if (target === 'perimeter') return nearestPerimeterPoint(point, maxRadius)
    return null
  }
  const start = endpoint(state.machine.startPoint, points[0])
  const end = endpoint(state.machine.endPoint, points[points.length - 1])
  if (start) {
    segments.unshift({ kind: 'connector', layerId: layers[0].layer.id, points: [start, points[0]] })
    points.unshift(start)
  }
  if (end) {
    segments.push({ kind: 'connector', layerId: layers[layers.length - 1].layer.id, points: [points[points.length - 1], end] })
    points.push(end)
  }

  return { points: points.map((point) => nearestMachinePoint(point, maxRadius)), segments }
}

export interface ThrExportResult {
  text: string
  lineCount: number
  maxRho: number
  revolutions: number
}

/**
 * Werkzeugweg als `.thr`-Text exportieren.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * `exportThr` (Kommentarkopf, 2-mm-Subsampling, 5 Nachkommastellen).
 * Wiederverwendet: `subsample`/`toThetaRho` aus `src/pattern/geometry.ts`.
 */
export function buildThrExport(
  state: StudioState,
  notes: string[] = [],
  path: Toolpath = buildToolpath(state),
): ThrExportResult {
  const points = state.export.reverse ? [...path.points].reverse() : path.points
  if (!points.length) return { text: '', lineCount: 0, maxRho: 0, revolutions: 0 }

  const resampled = subsample(points, MAX_SEGMENT_LENGTH)
  const thr = toThetaRho(resampled, Number(state.machine.maxRadius), Number(state.machine.polarRhoMax))

  const lines = [
    '# Sandtisch-Musterstudio - Theta/Rho',
    `# Max radius (mm): ${state.machine.maxRadius}`,
    `# Rho max: ${state.machine.polarRhoMax}`,
    '# Format: theta (rad) rho (0..1) - eine Koordinate pro Zeile',
    `# Punkte: ${thr.length} (${path.points.length} Wegpunkte vor dem Downsampling)`,
    ...notes.map((note) => `# ${note}`),
    '',
  ]
  for (const point of thr) lines.push(`${point.theta.toFixed(5)} ${point.rho.toFixed(5)}`)
  lines.push('')

  const maxRho = thr.reduce((max, point) => Math.max(max, point.rho), 0)
  const lastTheta = thr.length ? Math.abs(thr[thr.length - 1].theta) : 0

  return {
    text: lines.join('\n'),
    lineCount: thr.length,
    maxRho,
    revolutions: lastTheta / (2 * Math.PI),
  }
}

/** Dateinamen fuer die SD-Karte normalisieren (`/patterns/<name>.thr`). */
export function thrFileName(raw: string): string {
  const withoutExtension = raw.trim().replace(/\.thr$/i, '')
  const slug = withoutExtension
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'muster'}.thr`
}
