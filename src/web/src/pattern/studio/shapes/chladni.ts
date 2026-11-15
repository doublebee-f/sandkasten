// Chladni-Figuren (Vibrationsmuster).
//
// Quelle: original-source/sandify/src/features/shapes/chladni/Chladni.js
//         original-source/sandify/src/features/shapes/chladni/config.js
//         original-source/sandify/src/features/shapes/chladni/helpers.js
//         original-source/sandify/src/features/shapes/chladni/methods.js
//         original-source/sandify/src/features/shapes/chladni/pathBuilder.js
//
// Uebernommen: Saemtliche Berechnungsmethoden (Interferenz, Harmonische,
// Anregung) fuer rechteckige und kreisfoermige Platten, die Bessel-Nullstellen,
// Superpositionsmodi, Schwellenwerte, Marching-Squares-Konturen, Randlinien
// und der Zusammenbau zu einem zusammenhaengenden Weg.
//
// Angepasst:
//  - Victor -> `{x, y}`; die Graph-Helfer kommen aus `../graph`.
//  - `marching-squares` und `bessel` sind echte Abhaengigkeiten (wie in
//    Sandify), damit die Konturen exakt gleich berechnet werden.
//  - Die Datei ist als 1:1-Port mit `@ts-nocheck` markiert; die dynamischen
//    Modus-Tabellen wuerden sonst nur unleserliche Typen erzeugen.

// @ts-nocheck

import BESSEL from 'bessel'
import { isoLines } from 'marching-squares'
import type { Vertex } from '../../geometry'
import { circle, cloneVertices, getEulerianTrail, Graph, proximityNode, toPolar } from '../graph'

// ---------------------------------------------------------------------------
// Konfiguration (Quelle: chladni/config.js)
// ---------------------------------------------------------------------------

export const BESSEL_ZEROS = [
  [2.4048, 5.5201, 8.6537, 11.7915, 14.9309, 18.0711, 21.2116, 24.3525, 27.4935, 30.6346],
  [3.8317, 7.0156, 10.1735, 13.3237, 16.4706, 19.6159, 22.7601, 25.9037, 29.0468, 32.1897],
  [5.1356, 8.4172, 11.6198, 14.796, 17.9598, 21.117, 24.2701, 27.4206, 30.5692, 33.7165],
  [6.3802, 9.761, 13.0152, 16.2235, 19.4094, 22.5827, 25.7482, 28.9084, 32.0649, 35.2187],
  [7.5883, 11.0647, 14.3725, 17.616, 20.8269, 24.019, 27.1991, 30.371, 33.5371, 36.699],
  [8.7715, 12.3386, 15.7002, 18.9801, 22.2178, 25.4303, 28.6266, 31.8117, 34.9888, 38.1599],
  [9.9361, 13.5893, 17.0038, 20.3208, 23.5861, 26.8202, 30.0337, 33.233, 36.422, 39.6032],
  [11.0864, 14.8213, 18.2876, 21.6415, 24.9349, 28.1912, 31.4228, 34.6371, 37.8387, 41.0308],
  [12.2251, 16.0378, 19.5545, 22.9452, 26.2668, 29.5457, 32.7958, 36.0256, 39.2404, 42.4439],
  [13.3543, 17.2412, 20.807, 24.2339, 27.5837, 30.8854, 34.1544, 37.4001, 40.6286, 43.8438],
  [14.4755, 18.4335, 22.047, 25.5095, 28.8874, 32.2119, 35.4999, 38.7618, 42.0042, 45.2316],
]

export const EXCITATION = {
  cell: {
    contours: { rectangular: (value) => value + 2, circular: (value) => value + 2 },
    modes: { rectangular: (value) => value + 1, circular: (value) => value },
  },
  dome: {
    contours: { rectangular: (value) => value + 2, circular: (value) => value + 2 },
  },
  mosaic: {
    modes: { rectangular: (value) => value + 2, circular: (value) => value + 2 },
    contours: { rectangular: (value) => value * 4, circular: (value) => value + 2 },
  },
}

export const SUPERPOSITION = {
  add: { combine: (t1, t2) => t1 + t2 },
  beat: {
    combine: (t1, t2) => (t1 + t2) * (t1 - t2),
    scale: { rectangular: 0.5, circular: (value) => (value + 1) * 10 },
  },
  difference: {
    combine: (t1, t2) => Math.abs(t1 - t2),
    scale: { rectangular: (value) => value + 4, circular: (value) => value + 4 },
    contours: { rectangular: (value) => value + 1, circular: (value) => value + 1 },
  },
  exclusion: { combine: (t1, t2) => t1 + t2 - 2 * t1 * t2 },
  grid: { combine: (t1, t2) => t1 * t2, scale: { rectangular: 2, circular: 24 } },
  hypot: {
    combine: (t1, t2) => Math.hypot(t1, t2),
    scale: { rectangular: (value) => value + 2, circular: (value) => value + 5 },
  },
  max: {
    combine: (t1, t2) => Math.max(t1, t2),
    scale: { rectangular: 1, circular: (value) => value + 6 },
  },
  min: {
    combine: (t1, t2) => Math.min(t1, t2),
    scale: { rectangular: (value) => value + 2, circular: (value) => value + 6 },
  },
  modulate: { combine: (t1, t2) => t1 * (1 + t2) },
  overlay: {
    combine: (t1, t2) => {
      const a = (t1 + 1) / 2
      const b = (t2 + 1) / 2
      return (a <= 0.5 ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b)) * 2 - 1
    },
    scale: { rectangular: (value) => value + 2, circular: (value) => value + 4 },
  },
  rings: {
    terms: (ctx) => {
      if (ctx.shape === 'circular') {
        const alpha1 = BESSEL_ZEROS[ctx.m][0]
        const alpha2 = BESSEL_ZEROS[ctx.m][Math.min(ctx.n, BESSEL_ZEROS[ctx.m].length) - 1]
        return [
          BESSEL.besselj(alpha1 * ctx.r, ctx.m) * ctx.trig(ctx.m * ctx.theta),
          BESSEL.besselj(alpha2 * ctx.r, ctx.m) * ctx.trig(ctx.m * ctx.theta),
        ]
      }
      return [
        ctx.trig(ctx.m * Math.PI * ctx.x) * ctx.trig(ctx.m * Math.PI * ctx.y),
        ctx.trig(ctx.n * Math.PI * ctx.x) * ctx.trig(ctx.n * Math.PI * ctx.y),
      ]
    },
    combine: (t1, t2) => t1 - t2,
    scale: { rectangular: 1, circular: (value) => value + 5 },
  },
  screen: { combine: (t1, t2) => t1 + t2 - t1 * t2 },
  subtract: { combine: (t1, t2) => t1 - t2 },
}

// ---------------------------------------------------------------------------
// Helfer (Quelle: chladni/helpers.js)
// ---------------------------------------------------------------------------

export const getTrig = (boundary) => (boundary === 'free' ? Math.cos : Math.sin)
export const defaultTerms = ({ term1, term2 }) => [term1, term2]
export const defaultScale = { rectangular: 1, circular: 2.5 }
export const defaultContours = { rectangular: 1, circular: 1 }

export function getEffectiveValue(mode, key, shape, value, defaults, divisor = 1) {
  const v = (mode?.[key] || defaults)[shape]
  return typeof v === 'function' ? v(value) / divisor : v * (value / divisor)
}

// ---------------------------------------------------------------------------
// Feldberechnung (Quelle: chladni/methods.js)
// ---------------------------------------------------------------------------

export function interferenceRectangular(x, y, opts) {
  const { m, n, superposition, amplitude, boundary } = opts
  const trig = getTrig(boundary)
  const mode = SUPERPOSITION[superposition]
  const term1 = trig(n * Math.PI * x) * trig(m * Math.PI * y)
  const term2 = trig(m * Math.PI * x) * trig(n * Math.PI * y)
  const ctx = { term1, term2, m, n, x, y, trig, shape: 'rectangular' }
  const [t1, t2] = (mode.terms || defaultTerms)(ctx)
  const scale = getEffectiveValue(mode, 'scale', 'rectangular', amplitude, defaultScale, 4)
  return mode.combine(t1, t2) * scale
}

export function interferenceCircular(x, y, opts) {
  const { m, n, radial, superposition, amplitude, boundary } = opts
  const { r, theta } = toPolar(x, y)
  if (r > 1) return 1000

  const trig = getTrig(boundary)
  const mode = SUPERPOSITION[superposition]
  const alphaM = BESSEL_ZEROS[m][radial - 1]
  const alphaN = BESSEL_ZEROS[n][radial - 1]
  const term1 = BESSEL.besselj(alphaM * r, m) * trig(m * theta)
  const term2 = BESSEL.besselj(alphaN * r, n) * trig(n * theta)
  const ctx = { term1, term2, m, n, r, theta, trig, shape: 'circular' }
  const [t1, t2] = (mode.terms || defaultTerms)(ctx)
  const scale = getEffectiveValue(mode, 'scale', 'circular', amplitude, defaultScale, 4)
  return mode.combine(t1, t2) * scale
}

export function harmonicRectangular(x, y, opts) {
  const { modes, decay, frequency, boundary } = opts
  const trig = getTrig(boundary)
  const scaledFreq = frequency * 1.5 - 1
  const decayExp = (decay + 1) / 8
  const cx = x * 2 - 1
  const cy = y * 2 - 1
  let sum = 0

  for (let j = 1; j <= modes; j++) {
    for (let k = 1; k <= modes; k++) {
      const weight = 1 / Math.pow(j + k, decayExp)
      sum += weight * trig(j * Math.PI * scaledFreq * cx) * trig(k * Math.PI * scaledFreq * cy)
    }
  }
  return sum
}

export function harmonicCircular(x, y, opts) {
  let { modes, radial, decay, frequency } = opts
  const { r, theta } = toPolar(x, y)
  if (r > 1) return 1000

  const scaledFreq = frequency * 1.5
  const decayExp = (decay + 1) / 16
  let sum = 0
  modes += 1

  for (let m = 0; m < modes && m < BESSEL_ZEROS.length; m++) {
    for (let n = 1; n <= radial && n <= BESSEL_ZEROS[m].length; n++) {
      const alpha = BESSEL_ZEROS[m][n - 1]
      const weight = 1 / Math.pow(m + n, decayExp)
      const radialTerm = BESSEL.besselj(alpha * r * scaledFreq, m)
      const angular = Math.cos(m * theta)
      sum += weight * radialTerm * angular
    }
  }
  return sum
}

function excitationRectangularDome(x, y, spread, modes, frequency) {
  const freq = frequency * 1.5 - 0.5
  let sum = 0

  for (let jIdx = 0; jIdx < modes; jIdx++) {
    const j = jIdx * 2 + 1
    for (let kIdx = 0; kIdx < modes; kIdx++) {
      const k = kIdx * 2 + 1
      const modeEnergy = j * j + k * k
      const weight = Math.pow(2 / modeEnergy, 1 / spread)
      sum += weight * Math.sin(j * Math.PI * freq * x) * Math.sin(k * Math.PI * freq * y)
    }
  }
  return sum
}

export function excitationRectangular(x, y, opts) {
  const { excitation, spread, position, frequency } = opts
  let { modes } = opts
  const modesFn = EXCITATION[excitation]?.modes?.rectangular
  modes = modesFn ? modesFn(modes) : modes

  if (excitation === 'dome') return excitationRectangularDome(x, y, spread, modes, frequency)

  const spreadFactor = spread / 5
  const freq = frequency * 1.5 - 0.5
  let sum = 0

  for (let j = 1; j <= modes; j++) {
    for (let k = 1; k <= modes; k++) {
      let weight

      switch (excitation) {
        case 'cell': {
          const x0 = 0.1 + position * 0.08
          const y0 = 0.55
          const posWeight = Math.sin(j * Math.PI * x0) * Math.sin(k * Math.PI * y0)
          const decayFactor = Math.pow(spreadFactor, (j + k) / 8)
          weight = posWeight * decayFactor * 2
          break
        }
        case 'mosaic':
          weight = j === k ? 0 : spreadFactor / (j + k)
          break
        default:
          weight = 1 / (j + k)
      }

      sum += weight * Math.sin(j * Math.PI * freq * x) * Math.sin(k * Math.PI * freq * y)
    }
  }
  return sum
}

export function excitationCircular(x, y, opts) {
  const { excitation, spread, position, modes, radial, frequency } = opts
  const { r, theta } = toPolar(x, y)
  if (r > 1) return 1000

  const spreadFactor = spread / 5
  const freq = frequency * 2 - 1
  let sum = 0
  const loopModes = excitation === 'mosaic' ? modes * 2 + 1 : modes

  for (let m = 0; m < loopModes && m < BESSEL_ZEROS.length; m++) {
    for (let n = 1; n <= radial && n <= BESSEL_ZEROS[m].length; n++) {
      const alpha = BESSEL_ZEROS[m][n - 1]
      let weight

      switch (excitation) {
        case 'cell': {
          const theta0 = (position * Math.PI) / 5
          const r0 = 0.6
          weight = BESSEL.besselj(alpha * r0, m) * Math.cos(m * theta0) * Math.pow(spreadFactor, (m + n) / 16)
          break
        }
        case 'dome':
          weight = m === 0 ? (spreadFactor * 2) / n : 0
          break
        case 'mosaic': {
          const dominantM = modes * 2
          if (m === dominantM) weight = (spreadFactor * 2) / n
          else if (m === 0) weight = (spreadFactor * 0.3) / n
          else weight = 0
          break
        }
        default:
          weight = 1 / (m + n)
      }

      const radialTerm = BESSEL.besselj(alpha * r * freq, m)
      const angular = Math.cos(m * theta)
      sum += weight * radialTerm * angular
    }
  }
  return sum
}

export const METHOD = {
  interference: { circular: interferenceCircular, rectangular: interferenceRectangular },
  harmonic: { circular: harmonicCircular, rectangular: harmonicRectangular },
  excitation: { circular: excitationCircular, rectangular: excitationRectangular },
}

// ---------------------------------------------------------------------------
// Pfadaufbau (Quelle: chladni/pathBuilder.js)
// ---------------------------------------------------------------------------

const BASE_RESOLUTION = 200

export function gridToDomain(i, resolution, domain) {
  const t = i / resolution
  return domain === 'centered' ? t : t * 2 - 1
}

export function getThresholds(levels) {
  if (levels === 1) return [0]
  const thresholds = []
  const step = 1.5 / levels
  for (let i = -levels + 1; i < levels; i++) thresholds.push(i * step)
  return thresholds
}

export function drawContours(opts) {
  const { method, shape, modes, m, n, contourLevels, domain } = opts
  const computeField = METHOD[method][shape]
  const complexity = method === 'harmonic' ? modes : method === 'excitation' ? 5 : Math.max(m, n)
  const resolution = BASE_RESOLUTION + complexity * 20
  const data = []
  const effectiveDomain = shape === 'circular' ? 'tiled' : domain

  for (let j = 0; j <= resolution; j++) {
    const row = []
    const y = gridToDomain(j, resolution, effectiveDomain)
    for (let i = 0; i <= resolution; i++) {
      const x = gridToDomain(i, resolution, effectiveDomain)
      row.push(computeField(x, y, opts))
    }
    data.push(row)
  }

  const mode = method === 'excitation' ? EXCITATION[opts.excitation] : SUPERPOSITION[opts.superposition]
  const effectiveLevels = getEffectiveValue(mode, 'contours', shape, contourLevels, defaultContours)
  const thresholds = getThresholds(effectiveLevels)
  const allContours = isoLines(data, thresholds)

  return allContours.flatMap((contours) =>
    contours.map((path) =>
      path.map(([col, row]) => ({
        x: (col / resolution) * 2 - 1,
        y: (row / resolution) * 2 - 1,
      })),
    ),
  )
}

export function drawBorder(type) {
  if (type === 'circular') return circle(1)
  return [
    { x: -1, y: -1 },
    { x: 1, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: -1, y: -1 },
  ]
}

export function buildPathGraph(paths, tolerance = 0.01, precision = 4) {
  const graph = new Graph()
  const closedTolerance = tolerance * 2

  for (const path of paths) {
    if (path.length < 2) continue

    for (const point of path) graph.addNode(proximityNode(point.x, point.y, tolerance, precision))

    for (let i = 0; i < path.length - 1; i++) {
      const pt1 = path[i]
      const pt2 = path[i + 1]
      const node1 = proximityNode(pt1.x, pt1.y, tolerance, precision)
      const node2 = proximityNode(pt2.x, pt2.y, tolerance, precision)
      if (node1.toString() !== node2.toString()) graph.addEdge(node1, node2)
    }

    const startPt = path[0]
    const endPt = path[path.length - 1]
    const dist = Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y)
    if (dist < closedTolerance) {
      const node1 = proximityNode(endPt.x, endPt.y, tolerance, precision)
      const node2 = proximityNode(startPt.x, startPt.y, tolerance, precision)
      if (node1.toString() !== node2.toString()) graph.addEdge(node1, node2)
    }
  }

  return graph
}

export function buildPath(paths) {
  if (paths.length === 0) return [{ x: 0, y: 0 }]

  const clonedPaths = paths.map((path) => cloneVertices(path))
  if (clonedPaths.length === 1) return clonedPaths[0]

  const graph = buildPathGraph(clonedPaths, 0.01)
  graph.connectComponents()

  const trail = getEulerianTrail(graph)
  const vertices = []
  for (const nodeKey of trail) {
    const node = graph.nodeMap[nodeKey]
    if (node) vertices.push({ x: node.x, y: node.y })
  }

  return vertices.length > 0 ? vertices : [{ x: 0, y: 0 }]
}

// ---------------------------------------------------------------------------
// Formzustand (Quelle: chladni/Chladni.js)
// ---------------------------------------------------------------------------

const BLANK_WHEN_EQUAL = ['subtract', 'beat', 'difference']
const wouldBeBlank = (superposition) => BLANK_WHEN_EQUAL.includes(superposition)

export function chladniInitialState() {
  return {
    chladniMethod: 'interference',
    chladniShape: 'rectangular',
    chladniM: 2,
    chladniN: 4,
    chladniModes: 3,
    chladniRadial: 3,
    chladniDecay: 3,
    chladniFrequency: 1,
    chladniExcitation: 'dome',
    chladniSpread: 3,
    chladniPosition: 5,
    chladniSuperposition: 'subtract',
    chladniAmplitude: 4,
    chladniBoundary: 'fixed',
    chladniDomain: 'centered',
    chladniContours: 3,
  }
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export function normalizeChladniState(shape) {
  const method = ['interference', 'harmonic', 'excitation'].includes(shape.chladniMethod)
    ? shape.chladniMethod
    : 'interference'
  const chladniShape = shape.chladniShape === 'circular' ? 'circular' : 'rectangular'
  const minM = chladniShape === 'circular' ? 0 : 1

  const superposition = Object.keys(SUPERPOSITION).includes(shape.chladniSuperposition)
    ? shape.chladniSuperposition
    : 'subtract'

  let chladniM = clamp(Math.round(Number(shape.chladniM) || minM), minM, 10)
  const chladniN = clamp(Math.round(Number(shape.chladniN) || 1), 1, 10)

  // M = N liefert bei manchen Superpositionen ein leeres Muster. Sandify
  // verhindert das bereits beim Aendern des einen Wertes (`skipEqualMN`);
  // wir ziehen die Korrektur hier in die Normalisierung, damit auch
  // gespeicherte Zustaende kein leeres Muster erzeugen.
  if (method === 'interference' && chladniM === chladniN && wouldBeBlank(superposition)) {
    chladniM = chladniM < 10 ? chladniM + 1 : chladniM - 1
  }

  return {
    chladniMethod: method,
    chladniShape,
    chladniM,
    chladniN,
    chladniModes: clamp(Math.round(Number(shape.chladniModes) || 3), 1, 10),
    chladniRadial: clamp(Math.round(Number(shape.chladniRadial) || 3), 1, 10),
    chladniDecay: clamp(Number(shape.chladniDecay) || 0, 0, 12),
    chladniFrequency: clamp(Number(shape.chladniFrequency) || 1, 1, 5),
    chladniExcitation: ['dome', 'mosaic', 'cell'].includes(shape.chladniExcitation)
      ? shape.chladniExcitation
      : 'dome',
    chladniSpread: clamp(Number(shape.chladniSpread) || 3, 1, 9),
    chladniPosition: clamp(Number(shape.chladniPosition) || 5, 0, 10),
    chladniSuperposition: superposition,
    chladniAmplitude: clamp(Math.round(Number(shape.chladniAmplitude) || 4), 1, 16),
    chladniBoundary: shape.chladniBoundary === 'free' ? 'free' : 'fixed',
    chladniDomain: shape.chladniDomain === 'tiled' ? 'tiled' : 'centered',
    chladniContours: clamp(Math.round(Number(shape.chladniContours) || 1), 1, 5),
  }
}

/**
 * Chladni-Muster in Formkoordinaten.
 *
 * Quelle: Chladni.js, `getVertices` (Skalierung mit 50).
 */
export function makeChladniVertices(shape) {
  const method = shape.chladniMethod
  const plateShape = shape.chladniShape
  const m = parseInt(shape.chladniM)
  const n = parseInt(shape.chladniN)
  const modes = parseInt(shape.chladniModes)
  const radial = parseInt(shape.chladniRadial)
  const decay = parseFloat(shape.chladniDecay)
  const frequency = parseFloat(shape.chladniFrequency)
  const excitation = plateShape === 'circular' ? 'mosaic' : shape.chladniExcitation
  const spread = parseFloat(shape.chladniSpread)
  const position = parseFloat(shape.chladniPosition)
  const superposition = shape.chladniSuperposition
  const amplitude = parseFloat(shape.chladniAmplitude)
  const boundary = shape.chladniBoundary
  const domain = shape.chladniDomain
  const contourLevels = parseInt(shape.chladniContours)
  const scale = 50

  if (method === 'interference' && m === n && wouldBeBlank(superposition)) {
    return [
      { x: -scale, y: -scale },
      { x: scale, y: scale },
      { x: 0, y: 0 },
      { x: -scale, y: scale },
      { x: scale, y: -scale },
    ]
  }

  const paths = drawContours({
    method,
    shape: plateShape,
    m,
    n,
    modes,
    radial,
    decay,
    frequency,
    excitation,
    spread,
    position,
    superposition,
    amplitude,
    boundary,
    domain,
    contourLevels,
  })

  const allPaths = [...paths, drawBorder(plateShape)]
  return buildPath(allPaths).map((point) => ({ x: point.x * scale, y: point.y * scale }))
}
