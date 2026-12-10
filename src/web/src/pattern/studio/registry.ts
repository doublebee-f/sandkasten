// Formverzeichnis des Musterstudios.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/shapes/registry.js
// Uebernommen: alle Formmodelle mit Startzustand, Normalisierung, Parametern
// und der jeweiligen Geometrie-Erzeugung.
//
// Angepasst fuer die Web-App:
//  - Deutsche Bezeichnungen und Parametertexte (die Werte selbst bleiben
//    unveraendert, weil die Generatoren sie vergleichen).
//  - Typisierte Schnittstelle (`ShapeModel`) statt dynamischer Objekte.
//  - Die Normalisierung von Flusskacheln und fraktalen Linien liegt in
//    `generators.ts`, damit Generator und Verzeichnis dieselbe Logik nutzen.
//  - `window.mazeAlgorithmChoices` wurde durch den Modul-Export aus
//    `maze.ts` ersetzt.

import type { Vertex } from '../geometry'
import {
  clamp,
  fractalLineSubtypes,
  hasFractalBranches,
  makeCirclePackerVertices,
  makeFlowTileVertices,
  makeFractalLineWriterVertices,
  makeSpaceFillerVertices,
  makeWiperVertices,
  normalizeFlowTileState,
  normalizeFractalLineState,
  spaceFillerSubtypes,
} from './generators'
import { generateMazeVertices, mazeAlgorithmChoices } from './maze'
import {
  chladniInitialState,
  makeChladniVertices,
  normalizeChladniState,
  SUPERPOSITION as chladniSuperpositions,
} from './shapes/chladni'
import {
  fractalSpirographInitialState,
  makeFractalSpirographVertices,
  normalizeFractalSpirographState,
} from './shapes/fractalSpirograph'
import { makeNoiseWaveVertices, noiseWaveInitialState, normalizeNoiseWaveState } from './shapes/noiseWave'
import {
  makeTessellationTwistVertices,
  normalizeTessellationTwistState,
  tessellationTwistInitialState,
} from './shapes/tessellationTwist'
import { makeV1EngineeringVertices, normalizeV1EngineeringState, v1EngineeringInitialState } from './shapes/v1Engineering'
import {
  makeVoronoiVertices,
  normalizeVoronoiState,
  voronoiInitialState,
  voronoiWeightFunctionNames,
} from './shapes/voronoi'
import { MAX_TEXT_LENGTH, textVertices } from './shapes/vectorFont'
import type { MachineSettings, ShapeState, ShapeType, StudioLayer } from './types'

export interface ShapeControl {
  key: string
  label: string
  min?: number
  max?: number
  step?: number
  checkbox?: boolean
  /** Freies Textfeld (z. B. der Text der Schriftform). */
  text?: boolean
  /** Maximale Zeichenzahl eines Textfeldes. */
  maxLength?: number
  choices?: string[]
  choicesFor?: (shape: ShapeState) => string[]
  minimumFor?: (shape: ShapeState) => number
  maximumFor?: (shape: ShapeState) => number
  visibleWhen?: (shape: ShapeState) => boolean
  visibleFor?: Record<string, string>
  visibleAlso?: string
  /** Einheit fuer die Anzeige hinter dem Wert. */
  unit?: string
}

export interface ShapeModel {
  label: string
  controls?: ShapeControl[]
  /** Form hat eine feste Groesse; nur Verschiebung ist sinnvoll. */
  fixedSize?: boolean
  /** Form belegt den Tisch bereits selbst; Verschieben/Skalieren entfaellt. */
  fixedMachineGeometry?: boolean
  /** Geometrie nur einmal je Formzustand berechnen (teure Generatoren). */
  cacheGeometry?: boolean
  initialState: () => ShapeState
  normalizeState: (shape: ShapeState) => ShapeState
  getVertices: (layer: StudioLayer, machine: MachineSettings) => Vertex[]
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

// Die Tabellen kommen aus den portierten Modulen (`@ts-nocheck`) und sind
// daher `any`. Hier bekommen sie eine feste Signatur, damit die Zugriffe in
// diesem typisierten Modul sauber pruefbar bleiben.
interface FillerTableEntry {
  minIterations?: number
  maxIterations?: number
}
const fillerTable = spaceFillerSubtypes as Record<string, FillerTableEntry>
const fractalTable = fractalLineSubtypes as Record<string, FillerTableEntry>
const mazeTable = mazeAlgorithmChoices as Record<string, string[]>

export const shapeModels: Record<ShapeType, ShapeModel> = {
  polyline: {
    label: 'Manueller Linienzug',
    initialState: () => ({ points: [] }),
    getVertices: (layer) => layer.shape.points,
    normalizeState: (shape) => ({
      points: Array.isArray(shape.points)
        ? shape.points
            .filter(
              (point: unknown) =>
                point &&
                Number.isFinite(Number((point as Vertex).x)) &&
                Number.isFinite(Number((point as Vertex).y)),
            )
            .map((point: Vertex) => ({ x: Number(point.x), y: Number(point.y) }))
        : [],
    }),
  },

  // Eigenentwicklung (keine Portierung): gleiche Punktliste wie der manuelle
  // Linienzug, aber die Punkte liegen bereits in Tischkoordinaten. So landet
  // eine mit Maus/Finger gezogene Linie exakt dort, wo sie gezeichnet wurde.
  freehand: {
    label: 'Freihand zeichnen',
    fixedMachineGeometry: true,
    initialState: () => ({ points: [] }),
    getVertices: (layer) => layer.shape.points,
    normalizeState: (shape) => ({
      points: Array.isArray(shape.points)
        ? shape.points
            .filter(
              (point: unknown) =>
                point &&
                Number.isFinite(Number((point as Vertex).x)) &&
                Number.isFinite(Number((point as Vertex).y)),
            )
            .map((point: Vertex) => ({ x: Number(point.x), y: Number(point.y) }))
        : [],
    }),
  },

  // Eigenentwicklung (keine Portierung): Text wird aus einer kleinen
  // Single-Stroke-Vektorschrift erzeugt. Die Groesse ist bereits in mm, deshalb
  // gilt `fixedSize` - der Layer laesst sich verschieben, aber nicht verzerren.
  text: {
    label: 'Text schreiben',
    fixedSize: true,
    controls: [
      { key: 'text', label: 'Text', text: true, maxLength: MAX_TEXT_LENGTH },
      { key: 'textSize', label: 'Schrifthoehe', min: 10, max: 200, step: 1, unit: ' mm' },
      { key: 'textSpacing', label: 'Zeichenabstand', min: 0, max: 50, step: 0.5, unit: ' mm' },
    ],
    initialState: () => ({ text: 'Test', textSize: 60, textSpacing: 5 }),
    normalizeState: (shape) => ({
      text: typeof shape.text === 'string' ? shape.text.slice(0, MAX_TEXT_LENGTH) : 'Test',
      textSize: clamp(Math.round(Number(shape.textSize) || 60), 10, 200),
      textSpacing: clamp(Number(shape.textSpacing) || 0, 0, 50),
    }),
    getVertices: (layer) =>
      textVertices(layer.shape.text, Number(layer.shape.textSize) || 60, Number(layer.shape.textSpacing) || 0),
  },

  polygon: {
    label: 'Polygon',
    controls: [
      { key: 'polygonSides', label: 'Anzahl Seiten', min: 3, max: 100, step: 1 },
      { key: 'roundCorners', label: 'Ecken abrunden', checkbox: true },
      {
        key: 'roundFraction',
        label: 'Abrundungsanteil',
        min: 0.05,
        max: 0.5,
        step: 0.025,
        visibleWhen: (shape) => shape.roundCorners === true,
      },
    ],
    initialState: () => ({ polygonSides: 4, roundCorners: false, roundFraction: 0.25 }),
    normalizeState: (shape) => ({
      polygonSides: clamp(Math.round(Number(shape.polygonSides) || 4), 3, 100),
      roundCorners: shape.roundCorners === true,
      roundFraction: clamp(Number(shape.roundFraction) || 0.25, 0.05, 0.5),
    }),
    getVertices: (layer) => {
      const { polygonSides: sides, roundCorners, roundFraction } = layer.shape
      const points: Vertex[] = []
      const appendLine = (start: Vertex, end: Vertex, count: number) => {
        const resolution = 1 / count
        for (let distance = resolution; distance <= 1; distance += resolution) {
          points.push({
            x: start.x + (end.x - start.x) * distance,
            y: start.y + (end.y - start.y) * distance,
          })
        }
      }
      for (let index = 0; index <= sides; index++) {
        const angle = ((2 * Math.PI) / sides) * (0.5 + index)
        if (roundCorners && roundFraction !== 0) {
          const alpha = 1 - roundFraction
          const angleStart = ((2 * Math.PI) / sides) * index
          const angleEnd = ((2 * Math.PI) / sides) * (index + 1)
          if (points.length) {
            const start = points[points.length - 1]
            const end = {
              x: alpha * Math.cos(angle) + roundFraction * Math.cos(angleStart),
              y: alpha * Math.sin(angle) + roundFraction * Math.sin(angleStart),
            }
            appendLine(start, end, (angleEnd - angleStart) / 0.1 / roundFraction)
          }
          if (index !== sides) {
            for (let arcAngle = angleStart + 0.1; arcAngle <= angleEnd; arcAngle += 0.1) {
              points.push({
                x: alpha * Math.cos(angle) + roundFraction * Math.cos(arcAngle),
                y: alpha * Math.sin(angle) + roundFraction * Math.sin(arcAngle),
              })
            }
          } else {
            points.push({ ...points[0] })
          }
        } else {
          points.push({ x: Math.cos(angle), y: Math.sin(angle) })
        }
      }
      return points
    },
  },

  star: {
    label: 'Stern',
    controls: [
      { key: 'points', label: 'Zacken', min: 2, max: 100, step: 1 },
      { key: 'starRatio', label: 'Groesse der Innenpunkte', min: 0.05, max: 0.8, step: 0.05 },
    ],
    initialState: () => ({ points: 5, starRatio: 0.5 }),
    normalizeState: (shape) => ({
      points: clamp(Math.round(Number(shape.points) || 5), 2, 100),
      starRatio: clamp(Number(shape.starRatio) || 0.5, 0.05, 0.8),
    }),
    getVertices: (layer) => {
      const { points: count, starRatio } = layer.shape
      const vertices: Vertex[] = []
      for (let index = 0; index <= count * 2; index++) {
        const angle = ((2 * Math.PI) / (2 * count)) * index
        const scale = index % 2 === 0 ? starRatio : 1
        vertices.push({ x: scale * Math.cos(angle), y: scale * Math.sin(angle) })
      }
      return vertices
    },
  },

  point: {
    label: 'Punkt',
    fixedSize: true,
    initialState: () => ({}),
    normalizeState: () => ({}),
    getVertices: () => [{ x: 0, y: 0 }],
  },

  circle: {
    label: 'Kreis',
    controls: [
      { key: 'circleLobes', label: 'Anzahl Wellen', min: 1, max: 100, step: 1 },
      { key: 'circleDirection', label: 'Richtung', choices: ['clockwise', 'counterclockwise'] },
    ],
    initialState: () => ({ circleLobes: 1, circleDirection: 'clockwise' }),
    normalizeState: (shape) => ({
      circleLobes: clamp(Math.round(Number(shape.circleLobes) || 1), 1, 100),
      circleDirection: shape.circleDirection === 'counterclockwise' ? 'counterclockwise' : 'clockwise',
    }),
    getVertices: (layer) => {
      const { circleLobes, circleDirection } = layer.shape
      const points: Vertex[] = []
      for (let step = 0; step <= 128; step++) {
        const index = circleDirection === 'counterclockwise' ? 128 - step : step
        const angle = ((2 * Math.PI) / 128) * index
        points.push({ x: Math.cos(angle), y: Math.sin(circleLobes * angle) / circleLobes })
      }
      return points
    },
  },

  heart: {
    label: 'Herz',
    initialState: () => ({}),
    normalizeState: () => ({}),
    getVertices: () =>
      Array.from({ length: 129 }, (_, index) => {
        const angle = ((2 * Math.PI) / 128) * index
        return {
          x: 0.9 * Math.pow(Math.sin(angle), 3),
          y:
            0.9 *
            ((13 / 16) * Math.cos(angle) -
              (5 / 16) * Math.cos(2 * angle) -
              (2 / 16) * Math.cos(3 * angle) -
              (1 / 16) * Math.cos(4 * angle)),
        }
      }),
  },

  reuleaux: {
    label: 'Reuleaux',
    controls: [{ key: 'reuleauxSides', label: 'Anzahl Seiten', min: 2, max: 100, step: 1 }],
    initialState: () => ({ reuleauxSides: 3 }),
    normalizeState: (shape) => ({ reuleauxSides: clamp(Math.round(Number(shape.reuleauxSides) || 3), 2, 100) }),
    getVertices: (layer) => {
      const sides = layer.shape.reuleauxSides
      const coverageAngle = Math.PI / sides
      const halfCoverageAngle = coverageAngle / 2
      const corners: Array<Vertex & { startAngle: number }> = []
      let angle = Math.PI / 2
      for (let corner = 0; corner < sides; corner++) {
        corners.push({
          x: Math.cos(angle),
          y: Math.sin(angle),
          startAngle: angle + Math.PI - halfCoverageAngle,
        })
        angle += (2 * Math.PI) / sides
      }
      const length = 0.5 / Math.cos(Math.PI / 2 / sides)
      const vertices: Vertex[] = []
      for (const corner of corners) {
        for (let index = 0; index < 128; index++) {
          const pointAngle = (coverageAngle * index) / 128 + corner.startAngle
          vertices.push({
            x: 1.7 * (length * corner.x + Math.cos(pointAngle)),
            y: 1.7 * (length * corner.y + Math.sin(pointAngle)),
          })
        }
      }
      if (vertices.length) vertices.push({ ...vertices[0] })
      return vertices
    },
  },

  rose: {
    label: 'Rose',
    controls: [
      { key: 'roseN', label: 'Zaehler', min: 1, max: 16, step: 1 },
      { key: 'roseD', label: 'Nenner', min: 1, max: 16, step: 1 },
    ],
    initialState: () => ({ roseN: 3, roseD: 2 }),
    normalizeState: (shape) => ({
      roseN: clamp(Math.round(Number(shape.roseN) || 3), 1, 16),
      roseD: clamp(Math.round(Number(shape.roseD) || 2), 1, 16),
    }),
    getVertices: (layer) => {
      const { roseN: n, roseD: d } = layer.shape
      const period = (n * d) % 2 === 0 ? 2 : 1
      const end = d * period * 32 * n
      const resolution = 64 * n
      const vertices: Vertex[] = []
      for (let index = 0; index <= end; index++) {
        const angle = ((2 * Math.PI) / resolution) * index
        const radius = Math.sin((n / d) * angle)
        vertices.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) })
      }
      return vertices
    },
  },

  epicycloid: {
    label: 'Kleeblatt',
    controls: [
      { key: 'epicycloidA', label: 'Grosser Kreisradius', min: 1, max: 16, step: 1 },
      { key: 'epicycloidB', label: 'Kleiner Kreisradius', min: 1, max: 16, step: 1 },
    ],
    initialState: () => ({ epicycloidA: 4, epicycloidB: 1 }),
    normalizeState: (shape) => ({
      epicycloidA: clamp(Math.round(Number(shape.epicycloidA) || 4), 1, 16),
      epicycloidB: clamp(Math.round(Number(shape.epicycloidB) || 1), 1, 16),
    }),
    getVertices: (layer) => {
      let a = layer.shape.epicycloidA
      let b = layer.shape.epicycloidB
      const divisor = gcd(a, b)
      a /= divisor
      b /= divisor
      const rotations = Number.isInteger(a / b) ? 1 : b
      const scale = 1 / (a + 2 * b)
      return Array.from({ length: 128 * rotations + 1 }, (_, index) => {
        const angle = ((2 * Math.PI) / 128) * index
        return {
          x: scale * ((a + b) * Math.cos(angle) - b * Math.cos(((a + b) / b) * angle)),
          y: scale * ((a + b) * Math.sin(angle) - b * Math.sin(((a + b) / b) * angle)),
        }
      })
    },
  },

  hypocycloid: {
    label: 'Netz',
    controls: [
      { key: 'hypocycloidA', label: 'Grosser Kreisradius', min: 1, max: 16, step: 1 },
      { key: 'hypocycloidB', label: 'Kleiner Kreisradius', min: 1, max: 16, step: 1 },
    ],
    initialState: () => ({ hypocycloidA: 6, hypocycloidB: 1 }),
    normalizeState: (shape) => {
      let a = clamp(Math.round(Number(shape.hypocycloidA) || 6), 1, 16)
      const b = clamp(Math.round(Number(shape.hypocycloidB) || 1), 1, 16)
      if (a === 2 * b) a = a < 16 ? a + 1 : a - 1
      return { hypocycloidA: a, hypocycloidB: b }
    },
    getVertices: (layer) => {
      let a = layer.shape.hypocycloidA
      let b = layer.shape.hypocycloidB
      const divisor = gcd(a, b)
      a /= divisor
      b /= divisor
      const rotations = Number.isInteger(a / b) ? 1 : b
      const scale = b < a ? 1 / a : 1 / (2 * (b - a / 2))
      return Array.from({ length: 128 * rotations + 1 }, (_, index) => {
        const angle = ((2 * Math.PI) / 128) * index
        return {
          x: scale * ((a - b) * Math.cos(angle) + b * Math.cos(((a - b) / b) * angle)),
          y: scale * ((a - b) * Math.sin(angle) - b * Math.sin(((a - b) / b) * angle)),
        }
      })
    },
  },

  wiper: {
    label: 'Wischer',
    fixedSize: true,
    fixedMachineGeometry: true,
    controls: [
      { key: 'wiperType', label: 'Wischer-Typ', choices: ['Lines', 'Spiral'] },
      { key: 'wiperSize', label: 'Wischergroesse', min: 1, max: 1000, step: 0.1, unit: 'mm' },
      {
        key: 'wiperAngleDeg',
        label: 'Wischerwinkel',
        min: 0,
        max: 360,
        step: 1,
        unit: '°',
        visibleFor: { wiperType: 'Lines' },
      },
    ],
    initialState: () => ({ wiperType: 'Lines', wiperSize: 4, wiperAngleDeg: 15 }),
    normalizeState: (shape) => ({
      wiperType: shape.wiperType === 'Spiral' ? 'Spiral' : 'Lines',
      wiperSize: clamp(Number(shape.wiperSize) || 4, 1, 1000),
      wiperAngleDeg: clamp(Number.isFinite(Number(shape.wiperAngleDeg)) ? Number(shape.wiperAngleDeg) : 15, 0, 360),
    }),
    getVertices: (layer, machine) => makeWiperVertices(layer.shape, machine.maxRadius),
  },

  circlePacker: {
    label: 'Kreispacker',
    fixedSize: true,
    fixedMachineGeometry: true,
    cacheGeometry: true,
    controls: [
      { key: 'seed', label: 'Zufalls-Seed', min: 1, max: 1000, step: 1 },
      { key: 'startingRadius', label: 'Minimaler Radius', min: 3, max: 40, step: 1, unit: 'mm' },
      { key: 'attempts', label: 'Gleichmaessigkeit', min: 1, max: 100, step: 4 },
      { key: 'inBounds', label: 'Im Rand bleiben', checkbox: true },
    ],
    initialState: () => ({ seed: 1, startingRadius: 4, attempts: 20, inBounds: false }),
    normalizeState: (shape) => ({
      seed: clamp(Math.round(Number(shape.seed) || 1), 1, 1000),
      startingRadius: clamp(Number(shape.startingRadius) || 4, 3, 40),
      attempts: clamp(Math.round(Number(shape.attempts) || 20), 1, 100),
      inBounds: shape.inBounds === true,
    }),
    getVertices: (layer, machine) => makeCirclePackerVertices(layer.shape, machine.maxRadius),
  },

  spaceFiller: {
    label: 'Flaechenfueller',
    fixedSize: true,
    fixedMachineGeometry: true,
    cacheGeometry: true,
    controls: [
      { key: 'fillerSubtype', label: 'Typ', choices: Object.keys(spaceFillerSubtypes) },
      { key: 'iterations', label: 'Iterationen', min: 1, max: 14, step: 1 },
    ],
    initialState: () => ({ iterations: 6, fillerSubtype: 'Hilbert' }),
    normalizeState: (shape) => {
      const fillerSubtype = fillerTable[shape.fillerSubtype] ? shape.fillerSubtype : 'Hilbert'
      const config = fillerTable[fillerSubtype]
      const min = config.minIterations || 1
      const max = config.maxIterations || 7
      return {
        fillerSubtype,
        iterations: clamp(Math.round(Number(shape.iterations) || 1), min, max),
      }
    },
    getVertices: (layer, machine) => makeSpaceFillerVertices(layer.shape, machine.maxRadius),
  },

  flowTile: {
    label: 'Flusskacheln',
    cacheGeometry: true,
    controls: [
      {
        key: 'tileWidth',
        label: 'Kachelbreite',
        min: 1,
        max: 50,
        step: 1,
        maximumFor: (shape) => (shape.tileStrokeWidth > 0 ? 18 : 50),
      },
      {
        key: 'tileHeight',
        label: 'Kachelhoehe',
        min: 1,
        max: 50,
        step: 1,
        maximumFor: (shape) => (shape.tileStrokeWidth > 0 ? 18 : 50),
      },
      { key: 'tileStyle', label: 'Stil', choices: ['Arc', 'Diagonal'] },
      { key: 'tileNoise', label: 'Rauschen', choices: ['Random', 'Perlin', 'Simplex'] },
      {
        key: 'tileNoiseScale',
        label: 'Rausch-Skala',
        min: 0.05,
        max: 1,
        step: 0.05,
        visibleFor: { tileNoise: 'Perlin' },
        visibleAlso: 'Simplex',
      },
      { key: 'tileStrokeWidth', label: 'Strichbreite', min: 0, max: 5, step: 1 },
      { key: 'tileBorder', label: 'Kachelraender zeigen', checkbox: true },
      { key: 'seed', label: 'Zufalls-Seed', min: 1, max: 1000, step: 1 },
    ],
    initialState: () => ({
      tileWidth: 8,
      tileHeight: 8,
      tileStyle: 'Arc',
      tileNoise: 'Random',
      tileNoiseScale: 0.2,
      tileStrokeWidth: 0,
      tileBorder: true,
      seed: 1,
    }),
    normalizeState: (shape) => normalizeFlowTileState(shape),
    getVertices: (layer) => makeFlowTileVertices(layer.shape),
  },

  fractalLineWriter: {
    label: 'Fraktaler Linienzeichner',
    cacheGeometry: true,
    controls: [
      { key: 'subtype', label: 'Typ', choices: Object.keys(fractalLineSubtypes) },
      {
        key: 'iterations',
        label: 'Iterationen',
        min: 1,
        max: 15,
        step: 1,
        minimumFor: (shape) => fractalTable[shape.subtype].minIterations || 1,
        maximumFor: (shape) => fractalTable[shape.subtype].maxIterations || 7,
      },
      { key: 'angleOffset', label: 'Winkelversatz', min: -15, max: 15, step: 0.5, unit: '°' },
      {
        key: 'branchProbability',
        label: 'Verzweigungswahrscheinlichkeit',
        min: 0,
        max: 100,
        step: 5,
        unit: '%',
        visibleWhen: (shape) => hasFractalBranches(shape.subtype),
      },
      {
        key: 'seed',
        label: 'Seed',
        min: 1,
        max: 999,
        step: 1,
        visibleWhen: (shape) => hasFractalBranches(shape.subtype) && shape.branchProbability < 100,
      },
    ],
    initialState: () => ({
      subtype: "McWorter's Pentadendrite",
      iterations: 3,
      angleOffset: 0,
      branchProbability: 100,
      seed: 1,
    }),
    normalizeState: (shape) => normalizeFractalLineState(shape),
    getVertices: (layer) => makeFractalLineWriterVertices(layer.shape),
  },

  maze: {
    label: 'Labyrinth',
    cacheGeometry: true,
    controls: [
      { key: 'mazeShape', label: 'Grundform', choices: ['Rectangle', 'Circle', 'Hexagon', 'Triangle'] },
      {
        key: 'algorithm',
        label: 'Algorithmus',
        choicesFor: (shape) => mazeTable[shape.mazeShape],
      },
      {
        key: 'mazeWidth',
        label: 'Breite',
        min: 2,
        max: 30,
        step: 1,
        visibleWhen: (shape) => shape.mazeShape !== 'Circle',
      },
      {
        key: 'mazeHeight',
        label: 'Hoehe',
        min: 2,
        max: 30,
        step: 1,
        visibleWhen: (shape) => shape.mazeShape !== 'Circle',
      },
      {
        key: 'mazeRingCount',
        label: 'Ringe',
        min: 2,
        max: 15,
        step: 1,
        visibleWhen: (shape) => shape.mazeShape === 'Circle',
      },
      {
        key: 'mazeWedgeCount',
        label: 'Segmente',
        min: 4,
        max: 16,
        step: 1,
        visibleWhen: (shape) => shape.mazeShape === 'Circle',
      },
      {
        key: 'mazeWedgeDoubling',
        label: 'Verdopplungsintervall',
        min: 1,
        max: 10,
        step: 1,
        minimumFor: (shape) => Math.ceil((shape.mazeRingCount - 1) / 5),
        visibleWhen: (shape) => shape.mazeShape === 'Circle',
      },
      {
        key: 'mazeWallType',
        label: 'Wandtyp',
        choices: ['Segment', 'Arc'],
        visibleWhen: (shape) => shape.mazeShape === 'Circle',
      },
      {
        key: 'mazeStraightness',
        label: 'Geradlinigkeit',
        min: 0,
        max: 10,
        step: 1,
        visibleWhen: (shape) =>
          shape.mazeShape !== 'Circle' && ['Backtracker', 'Sidewinder'].includes(shape.algorithm),
      },
      {
        key: 'mazeHorizontalBias',
        label: 'Horizontale Neigung',
        min: 0,
        max: 10,
        step: 1,
        visibleWhen: (shape) =>
          shape.mazeShape === 'Rectangle' && ['Division', 'Eller'].includes(shape.algorithm),
      },
      {
        key: 'mazeBranchLevel',
        label: 'Verzweigungsgrad',
        min: 0,
        max: 10,
        step: 1,
        visibleWhen: (shape) => shape.algorithm === 'Prim',
      },
      { key: 'mazeShowExits', label: 'Ein-/Ausgang zeigen', checkbox: true },
      {
        key: 'mazeShowSolution',
        label: 'Loesung zeigen',
        checkbox: true,
        visibleWhen: (shape) => shape.mazeShowExits,
      },
      { key: 'seed', label: 'Zufalls-Seed', min: 1, max: 1000, step: 1 },
    ],
    initialState: () => ({
      mazeShape: 'Rectangle',
      algorithm: 'Backtracker',
      mazeWidth: 20,
      mazeHeight: 20,
      mazeRingCount: 10,
      mazeWedgeCount: 10,
      mazeWedgeDoubling: 3,
      mazeWallType: 'Arc',
      mazeStraightness: 0,
      mazeHorizontalBias: 5,
      mazeBranchLevel: 5,
      mazeShowExits: true,
      mazeShowSolution: false,
      seed: 1,
    }),
    normalizeState: (shape) => {
      const mazeShape = ['Rectangle', 'Circle', 'Hexagon', 'Triangle'].includes(shape.mazeShape)
        ? shape.mazeShape
        : 'Rectangle'
      const choices = mazeTable[mazeShape]
      const mazeRingCount = clamp(Math.round(Number(shape.mazeRingCount) || 10), 2, 15)
      return {
        mazeShape,
        algorithm: choices.includes(shape.algorithm) ? shape.algorithm : 'Backtracker',
        mazeWidth: clamp(Math.round(Number(shape.mazeWidth) || 20), 2, 30),
        mazeHeight: clamp(Math.round(Number(shape.mazeHeight) || 20), 2, 30),
        mazeRingCount,
        mazeWedgeCount: clamp(Math.round(Number(shape.mazeWedgeCount) || 10), 4, 16),
        mazeWedgeDoubling: clamp(
          Math.round(Number(shape.mazeWedgeDoubling) || 1),
          Math.ceil((mazeRingCount - 1) / 5),
          10,
        ),
        mazeWallType: shape.mazeWallType === 'Segment' ? 'Segment' : 'Arc',
        mazeStraightness: clamp(Number(shape.mazeStraightness) || 0, 0, 10),
        mazeHorizontalBias: clamp(Number(shape.mazeHorizontalBias) || 0, 0, 10),
        mazeBranchLevel: clamp(Number(shape.mazeBranchLevel) || 0, 0, 10),
        mazeShowExits: shape.mazeShowExits !== false,
        mazeShowSolution: shape.mazeShowSolution === true,
        seed: clamp(Math.round(Number(shape.seed) || 1), 1, 1000),
      }
    },
    getVertices: (layer) => generateMazeVertices(layer.shape),
  },

  voronoi: {
    label: 'Voronoi',
    cacheGeometry: true,
    controls: [
      { key: 'voronoiPlacement', label: 'Platzierung', choices: ['weighted', 'poisson disk sampling'] },
      { key: 'voronoiPolygon', label: 'Polygon', choices: ['voronoi', 'delaunay'] },
      {
        key: 'voronoiWeightFunction',
        label: 'Gewichtung',
        choices: voronoiWeightFunctionNames,
        visibleWhen: (shape) => shape.voronoiPlacement === 'weighted',
      },
      {
        key: 'voronoiZoom',
        label: 'Zoom',
        min: 1,
        max: 200,
        step: 1,
        visibleWhen: (shape) =>
          !(shape.voronoiPlacement === 'weighted' && shape.voronoiWeightFunction === 'equal'),
      },
      {
        key: 'voronoiNumPoints',
        label: 'Anzahl Punkte',
        min: 1,
        max: 2000,
        step: 1,
        visibleWhen: (shape) => shape.voronoiPlacement === 'weighted',
      },
      {
        key: 'voronoiMinDistance',
        label: 'Min. Abstand',
        min: 20,
        max: 50,
        step: 1,
        visibleWhen: (shape) => shape.voronoiPlacement === 'poisson disk sampling',
      },
      {
        key: 'voronoiMaxDistance',
        label: 'Max. Abstand',
        min: 20,
        max: 50,
        step: 1,
        visibleWhen: (shape) => shape.voronoiPlacement === 'poisson disk sampling',
      },
      {
        key: 'voronoiFrequency',
        label: 'Wellenfrequenz',
        min: 1,
        max: 100,
        step: 1,
        visibleWhen: (shape) => shape.voronoiPlacement === 'weighted' && shape.voronoiWeightFunction === 'wave',
      },
      { key: 'voronoiUniformity', label: 'Gleichmaessigkeit', min: 0, max: 20, step: 1 },
      { key: 'seed', label: 'Zufalls-Seed', min: 1, max: 1000, step: 1 },
    ],
    initialState: voronoiInitialState,
    normalizeState: (shape) => normalizeVoronoiState(shape),
    getVertices: (layer) => makeVoronoiVertices(normalizeVoronoiState(layer.shape)),
  },

  noiseWave: {
    label: 'Rauschwellen',
    fixedSize: true,
    fixedMachineGeometry: true,
    cacheGeometry: true,
    controls: [
      { key: 'numParticles', label: 'Anzahl Wellen', min: 1, max: 500, step: 1 },
      { key: 'seed', label: 'Zufalls-Seed', min: 1, max: 1000, step: 1 },
      { key: 'noiseLevel', label: 'Rauschstaerke', min: 0, max: 600, step: 10 },
      { key: 'noiseType', label: 'Rauschtyp', choices: ['Perlin', 'Simplex'] },
    ],
    initialState: noiseWaveInitialState,
    normalizeState: (shape) => normalizeNoiseWaveState(shape),
    getVertices: (layer, machine) => makeNoiseWaveVertices(normalizeNoiseWaveState(layer.shape), machine.maxRadius),
  },

  chladni: {
    label: 'Vibration (Chladni)',
    cacheGeometry: true,
    controls: [
      { key: 'chladniMethod', label: 'Methode', choices: ['interference', 'harmonic', 'excitation'] },
      { key: 'chladniShape', label: 'Platte', choices: ['rectangular', 'circular'] },
      {
        key: 'chladniM',
        label: 'M',
        min: 0,
        max: 10,
        step: 1,
        minimumFor: (shape) => (shape.chladniShape === 'circular' ? 0 : 1),
        visibleWhen: (shape) => shape.chladniMethod === 'interference',
      },
      {
        key: 'chladniN',
        label: 'N',
        min: 1,
        max: 10,
        step: 1,
        visibleWhen: (shape) => shape.chladniMethod === 'interference',
      },
      {
        key: 'chladniModes',
        label: 'Komplexitaet',
        min: 1,
        max: 10,
        step: 1,
        maximumFor: (shape) =>
          shape.chladniMethod === 'excitation' && shape.chladniShape === 'circular' ? 5 : 10,
        visibleWhen: (shape) => shape.chladniMethod === 'harmonic' || shape.chladniMethod === 'excitation',
      },
      {
        key: 'chladniRadial',
        label: 'Radial',
        min: 1,
        max: 10,
        step: 1,
        visibleWhen: (shape) =>
          shape.chladniShape === 'circular' &&
          !(shape.chladniMethod === 'interference' && shape.chladniSuperposition === 'rings'),
      },
      {
        key: 'chladniDecay',
        label: 'Daempfung',
        min: 0,
        max: 12,
        step: 1,
        visibleWhen: (shape) => shape.chladniMethod === 'harmonic',
      },
      {
        key: 'chladniFrequency',
        label: 'Zoom',
        min: 1,
        max: 5,
        step: 0.25,
        maximumFor: (shape) =>
          shape.chladniMethod === 'harmonic' && shape.chladniShape === 'circular'
            ? 3
            : shape.chladniModes > 4
              ? 3
              : 5,
        visibleWhen: (shape) => shape.chladniMethod === 'harmonic' || shape.chladniMethod === 'excitation',
      },
      {
        key: 'chladniExcitation',
        label: 'Anregung',
        choices: ['dome', 'mosaic', 'cell'],
        visibleWhen: (shape) => shape.chladniMethod === 'excitation' && shape.chladniShape === 'rectangular',
      },
      { key: 'chladniContours', label: 'Konturen', min: 1, max: 5, step: 1 },
      {
        key: 'chladniSpread',
        label: 'Streuung',
        min: 1,
        max: 9,
        step: 1,
        visibleWhen: (shape) => shape.chladniMethod === 'excitation' && shape.chladniModes >= 2,
      },
      {
        key: 'chladniPosition',
        label: 'Position',
        min: 0,
        max: 10,
        step: 1,
        visibleWhen: (shape) =>
          shape.chladniMethod === 'excitation' &&
          shape.chladniShape === 'rectangular' &&
          shape.chladniExcitation === 'cell',
      },
      {
        key: 'chladniBoundary',
        label: 'Rand',
        choices: ['free', 'fixed'],
        visibleWhen: (shape) =>
          shape.chladniMethod !== 'excitation' &&
          !(shape.chladniMethod === 'harmonic' && shape.chladniShape === 'circular'),
      },
      {
        key: 'chladniDomain',
        label: 'Bereich',
        choices: ['centered', 'tiled'],
        visibleWhen: (shape) => shape.chladniMethod === 'interference' && shape.chladniShape === 'rectangular',
      },
      {
        key: 'chladniSuperposition',
        label: 'Superposition',
        choices: Object.keys(chladniSuperpositions),
        visibleWhen: (shape) => shape.chladniMethod === 'interference',
      },
      {
        key: 'chladniAmplitude',
        label: 'Amplitude',
        min: 1,
        max: 16,
        step: 1,
        visibleWhen: (shape) => shape.chladniMethod === 'interference' && shape.chladniContours > 1,
      },
    ],
    initialState: chladniInitialState,
    normalizeState: (shape) => normalizeChladniState(shape),
    getVertices: (layer) => makeChladniVertices(layer.shape),
  },

  fractalSpirograph: {
    label: 'Fraktales Spirograph',
    cacheGeometry: true,
    controls: [
      { key: 'fractalSpirographVelocity', label: 'Geschwindigkeit', min: 2, max: 100, step: 1 },
      { key: 'fractalSpirographResolution', label: 'Aufloesung', min: 1, max: 20, step: 1 },
      { key: 'fractalSpirographNumCircles', label: 'Anzahl Kreise', min: 1, max: 6, step: 1 },
      { key: 'fractalSpirographRelativeSize', label: 'Groessenverhaeltnis', min: 2, max: 6, step: 1 },
      { key: 'fractalSpirographAlternateRotation', label: 'Abwechselnde Richtung', checkbox: true },
    ],
    initialState: fractalSpirographInitialState,
    normalizeState: (shape) => normalizeFractalSpirographState(shape),
    getVertices: (layer) => makeFractalSpirographVertices(normalizeFractalSpirographState(layer.shape)),
  },

  tessellationTwist: {
    label: 'Tessellation Twist',
    cacheGeometry: true,
    controls: [
      { key: 'tessellationTwistNumSides', label: 'Anzahl Seiten', min: 3, max: 20, step: 1 },
      { key: 'tessellationTwistIterations', label: 'Iterationen', min: 0, max: 4, step: 1 },
      { key: 'tessellationTwistRotate', label: 'Drehung und Twist', min: 0, max: 180, step: 5 },
    ],
    initialState: tessellationTwistInitialState,
    normalizeState: (shape) => normalizeTessellationTwistState(shape),
    getVertices: (layer) => makeTessellationTwistVertices(normalizeTessellationTwistState(layer.shape)),
  },

  v1Engineering: {
    label: 'V1 Engineering',
    cacheGeometry: true,
    initialState: v1EngineeringInitialState,
    normalizeState: () => normalizeV1EngineeringState(),
    getVertices: () => makeV1EngineeringVertices(),
  },
}

/** Auswahlreihenfolge im Formular (kurz vor exotisch). */
export const shapeTypeOrder: ShapeType[] = [
  'polygon',
  'star',
  'point',
  'circle',
  'heart',
  'reuleaux',
  'rose',
  'epicycloid',
  'hypocycloid',
  'wiper',
  'circlePacker',
  'spaceFiller',
  'flowTile',
  'fractalLineWriter',
  'maze',
  'voronoi',
  'noiseWave',
  'chladni',
  'fractalSpirograph',
  'tessellationTwist',
  'v1Engineering',
  'polyline',
  'freehand',
  'text',
]
