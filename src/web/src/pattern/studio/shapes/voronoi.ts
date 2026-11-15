// Voronoi-Muster.
//
// Quelle: original-source/sandify/src/features/shapes/Voronoi.js
//         original-source/sandify/src/common/voronoi.js
//
// Uebernommen: Punktverteilung (gewichtet oder Poisson-Disk), alle
// Gewichtsfunktionen, optionale Lloyd-Relaxation, Delaunay/Voronoi-Aufbau,
// der Tiefensuche-Weg durch die Zellen und die Zentrierung auf den Ursprung.
//
// Angepasst:
//  - `seedrandom` wird ueber `makeSeededRandom` aus `../generators`
//    bezogen (dort dieselbe Bibliothek wie in Sandify), damit der Seed
//    dieselbe Punktverteilung ergibt.
//  - Die Density-Gewichtung nutzt eine direkte Nachbarsuche statt KDBush.
//    Das Original sucht nur innerhalb eines wachsenden Radius und nutzt
//    damit nicht immer den echten Nachbarn; wir suchen den nächsten Punkt
//    immer exakt. Bei gleichverteilten Punktmengen ist das Ergebnis sehr
//    nahe an der Sandify-Ausgabe, in Einzelfällen minimal anders.
//  - Victor-Knoten wurden durch `GraphNode`s mit stabiler Textkennung ersetzt.

import { Delaunay } from 'd3-delaunay'
import PoissonDiskSampling from 'poisson-disk-sampling'
import { makeSeededRandom } from '../generators'
import { noise } from '../noise'
import { centerOnOrigin, makeGraphNode, Graph, edgeKey } from '../graph'
import type { GraphNode } from '../graph'
import type { Vertex } from '../../geometry'

export type VoronoiPlacement = 'weighted' | 'poisson disk sampling'
export type VoronoiPolygon = 'voronoi' | 'delaunay'

export interface VoronoiState {
  voronoiNumPoints: number
  voronoiPolygon: VoronoiPolygon
  voronoiWeightFunction: string
  voronoiZoom: number
  voronoiPlacement: VoronoiPlacement
  voronoiMinDistance: number
  voronoiMaxDistance: number
  voronoiFrequency: number
  voronoiUniformity: number
  seed: number
}

type Rng = () => number

// ---------------------------------------------------------------------------
// Gewichtsfunktionen (Quelle: common/voronoi.js)
// ---------------------------------------------------------------------------

type Point = [number, number]

function linearWeight(i: number, _seed: Rng, numPoints: number, options: VoronoiState): number {
  return 1 + (2 * i) / (numPoints * options.voronoiZoom)
}

function zeroWeight(): number {
  return 1
}

function randomWeight(_i: number, seed: Rng): number {
  return seed()
}

function exponentialWeight(i: number, _seed: Rng, numPoints: number, options: VoronoiState): number {
  return Math.exp(i / (0.15 * options.voronoiZoom * numPoints))
}

function inverseWeight(i: number, _seed: Rng, numPoints: number, options: VoronoiState): number {
  return 1 / (0.0001 * numPoints * i * options.voronoiZoom + 5)
}

function logarithmicWeight(points: Point[], width: number, height: number, options: VoronoiState): Point[] {
  const centerX = width / 2
  const centerY = height / 2
  return points.map(([x, y]) => {
    const dx = x - centerX
    const dy = y - centerY
    const distance = Math.sqrt(dx * dx + dy * dy)
    const decay = (options.voronoiZoom + 5) / 250
    const weight = Math.log(distance + 1) * Math.exp(-decay * distance)
    return [centerX + dx * weight, centerY + dy * weight]
  })
}

function centerDistanceWeight(points: Point[], width: number, height: number, options: VoronoiState): Point[] {
  const centerX = width / 2
  const centerY = height / 2
  return points.map(([x, y]) => {
    const distance = Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2)
    const maxDistance = Math.sqrt((width / 2) ** 2 + (height / 2) ** 2)
    const weight = 1 - distance / maxDistance
    const newX = x + (centerX - x) * weight * (1 + options.voronoiZoom / 4)
    const newY = y + (centerY - y) * weight * (1 + options.voronoiZoom / 4)
    return [newX, newY]
  })
}

function radialGradientWeight(points: Point[], width: number, height: number, options: VoronoiState): Point[] {
  const rng = makeSeededRandom(options.seed)
  const centerX = width / 2
  const centerY = height / 2
  return points.map(([x, y]) => {
    const angle = Math.atan2(y - centerY, x - centerX)
    const weight = (angle + Math.PI) / (2 * Math.PI)
    const noiseFactor = rng() * 0.8 - 0.1
    const modifiedWeight = Math.min(Math.max(weight + noiseFactor, 0), 1)
    const modifiedZoom = options.voronoiZoom / 3
    const newX = x + (centerX - x) * (1 - modifiedWeight * modifiedZoom)
    const newY = y + (centerY - y) * (1 - modifiedWeight * modifiedZoom)
    return [newX, newY]
  })
}

function noiseWeight(
  points: Point[],
  width: number,
  height: number,
  noiseFn: (x: number, y: number) => number,
  options: VoronoiState,
): Point[] {
  return points.map(([x, y]) => {
    const nx = x / width
    const ny = y / height
    const weight = noiseFn(nx, ny)
    return [x + x * weight * options.voronoiZoom, y + y * weight * options.voronoiZoom]
  })
}

function simplexNoiseWeight(points: Point[], width: number, height: number, options: VoronoiState): Point[] {
  return noiseWeight(points, width, height, (x, y) => noise.simplex2(x, y), options)
}

function perlinNoiseWeight(points: Point[], width: number, height: number, options: VoronoiState): Point[] {
  return noiseWeight(points, width, height, (x, y) => noise.perlin2(x, y), options)
}

function wavePatternWeight(points: Point[], width: number, height: number, options: VoronoiState): Point[] {
  const frequency = options.voronoiFrequency + 3
  const zoom = (options.voronoiZoom + 2) / 4
  return points.map(([x, y]) => {
    const weight = 0.5 + 0.5 * Math.sin((x / width) * frequency + (y / height) * frequency)
    return [x * (1 + weight * zoom), y * (1 + weight * zoom)]
  })
}

function densityWeight(points: Point[], _width: number, _height: number, options: VoronoiState): Point[] {
  return points.map(([x, y], index) => {
    let nearestDistance = Infinity
    for (let j = 0; j < points.length; j++) {
      if (j === index) continue
      const [x2, y2] = points[j]
      nearestDistance = Math.min(nearestDistance, Math.sqrt((x - x2) ** 2 + (y - y2) ** 2))
    }
    if (!Number.isFinite(nearestDistance)) return [x, y]
    const weight = nearestDistance
    return [x * (1 + (weight * options.voronoiZoom) / 10), y * (1 + (weight * options.voronoiZoom) / 10)]
  })
}

const weightFunctions: Record<string, unknown> = {
  equal: zeroWeight,
  center: true,
  density: true,
  exponential: exponentialWeight,
  inverse: inverseWeight,
  linear: linearWeight,
  log: true,
  radial: true,
  random: randomWeight,
  perlin: true,
  simplex: true,
  wave: true,
}

const calculatedWeightFunctions: Record<string, (points: Point[], width: number, height: number, options: VoronoiState) => Point[]> = {
  center: centerDistanceWeight,
  density: densityWeight,
  log: logarithmicWeight,
  perlin: perlinNoiseWeight,
  radial: radialGradientWeight,
  simplex: simplexNoiseWeight,
  wave: wavePatternWeight,
}

export const voronoiWeightFunctionNames = Object.keys(weightFunctions)
const calculatedWeightFunctionNames = Object.keys(calculatedWeightFunctions)

// ---------------------------------------------------------------------------
// Punktverteilung und Diagramm
// ---------------------------------------------------------------------------

const WIDTH = 100
const HEIGHT = 100

function generateWeightedPoints(
  num: number,
  width: number,
  height: number,
  weightFunction: (i: number, seed: Rng, numPoints: number, options: VoronoiState) => number,
  options: VoronoiState,
  rng: Rng,
): Point[] {
  const weights = Array.from({ length: num }, (_, i) => weightFunction(i, rng, num, options))
  const maxWeight = Math.max(...weights)

  return weights.map((weight) => {
    const normalizedWeight = weight / maxWeight
    const x = rng() * width
    const y = rng() * height
    const xOffset = (x - width / 2) * (1 - normalizedWeight)
    const yOffset = (y - height / 2) * (1 - normalizedWeight)
    return [x - xOffset, y - yOffset]
  })
}

function relaxPoints(points: Point[], width: number, height: number, iterations: number): Point[] {
  let relaxedPoints = points

  for (let i = 0; i < iterations; i++) {
    const delaunay = Delaunay.from(relaxedPoints)
    const voronoi = delaunay.voronoi([0, 0, width, height])

    relaxedPoints = relaxedPoints.map((point, index) => {
      const cell = voronoi.cellPolygon(index)
      if (!cell || cell.length < 3) return point

      let cx = 0
      let cy = 0
      let area = 0
      for (let j = 0; j < cell.length - 1; j++) {
        const [x0, y0] = cell[j]
        const [x1, y1] = cell[j + 1]
        const cross = x0 * y1 - x1 * y0
        area += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
      }

      area /= 2
      if (Math.abs(area) < 1e-10) return point
      return [cx / (6 * area), cy / (6 * area)]
    })
  }

  return relaxedPoints
}

function generatePoints(state: VoronoiState, rng: Rng): Point[] {
  const width = state.voronoiPlacement === 'poisson disk sampling' ? 100 * (2 + state.voronoiZoom) : WIDTH
  const height = state.voronoiPlacement === 'poisson disk sampling' ? 100 * (2 + state.voronoiZoom) : HEIGHT

  let points: Point[]

  if (state.voronoiPlacement === 'weighted') {
    if (calculatedWeightFunctionNames.includes(state.voronoiWeightFunction)) {
      points = calculatedWeightFunctions[state.voronoiWeightFunction](
        Array.from({ length: state.voronoiNumPoints }, () => [rng() * width, rng() * height] as Point),
        width,
        height,
        state,
      )
    } else {
      const weightFunction = weightFunctions[state.voronoiWeightFunction]
      points = generateWeightedPoints(
        state.voronoiNumPoints,
        width,
        height,
        typeof weightFunction === 'function'
          ? (weightFunction as (i: number, seed: Rng, numPoints: number, options: VoronoiState) => number)
          : zeroWeight,
        state,
        rng,
      )
    }
  } else {
    const sampling = new PoissonDiskSampling(
      {
        shape: [width, height],
        tries: 30,
        minDistance: state.voronoiMinDistance,
        maxDistance: state.voronoiMaxDistance,
      },
      rng,
    )
    points = sampling.fill()
  }

  if (state.voronoiUniformity > 0) points = relaxPoints(points, width, height, state.voronoiUniformity)
  return points
}

function buildGraph(points: Point[], polygonType: VoronoiPolygon, width: number, height: number): Graph {
  const graph = new Graph()
  const delaunay = Delaunay.from(points)

  let iterator: Iterable<Array<[number, number]>>
  if (polygonType === 'voronoi') {
    iterator = delaunay.voronoi([0, 0, width, height]).cellPolygons()
  } else {
    iterator = delaunay.trianglePolygons()
  }

  for (const polygon of iterator) {
    polygon.forEach((v1, index) => {
      const node1 = makeGraphNode(v1[0], v1[1])
      if (index === 0) graph.addNode(node1)

      if (index < polygon.length - 1) {
        const v2 = polygon[index + 1]
        const node2 = makeGraphNode(v2[0], v2[1])
        graph.addNode(node2)
        graph.addEdge(node1, node2)
      }
    })
  }

  return graph
}

function getStartNode(graph: Graph, width: number, height: number): GraphNode | undefined {
  let closestNode: GraphNode | undefined
  let closestDistance = Infinity

  const distanceToEdge = (node: GraphNode): number => {
    const vDist = Math.min(Math.abs(node.x), Math.abs(node.x - width))
    const hDist = Math.min(Math.abs(node.y), Math.abs(node.y - height))
    return Math.min(hDist, vDist)
  }

  const onEdge = (node: GraphNode): boolean => {
    const edgeDistance = distanceToEdge(node)
    if (edgeDistance < closestDistance) {
      closestDistance = edgeDistance
      closestNode = node
    }
    return Math.abs(node.x) === width || Math.abs(node.y) === height
  }

  return graph.findNode(onEdge) ?? closestNode
}

/** Weg durch alle Zellenkanten; Quelle: common/voronoi.js, `walkNode`. */
function walkNode(
  graph: Graph,
  vertices: Vertex[],
  visited: Record<string, boolean>,
  curr: GraphNode,
  prev?: GraphNode,
): GraphNode {
  vertices.push({ x: curr.x, y: curr.y })

  graph.neighbors(curr).forEach((neighbor) => {
    const key = edgeKey(curr, neighbor)
    const alreadyVisited = visited[key]

    if (!alreadyVisited) {
      if (prev) {
        const path = graph.bfsShortestPath(prev, neighbor)
        vertices.push(...path.slice(1, -1).map((point) => ({ x: point.x, y: point.y })))
        prev = undefined
      } else {
        visited[key] = true
      }
      prev = walkNode(graph, vertices, visited, neighbor, prev)
    }
  })

  return prev ?? curr
}

export function voronoiInitialState(): VoronoiState {
  return {
    voronoiNumPoints: 300,
    voronoiPolygon: 'voronoi',
    voronoiWeightFunction: 'equal',
    voronoiZoom: 1,
    voronoiPlacement: 'weighted',
    voronoiMinDistance: 30,
    voronoiMaxDistance: 50,
    voronoiFrequency: 5,
    voronoiUniformity: 0,
    seed: 1,
  }
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

export function normalizeVoronoiState(shape: Record<string, unknown>): VoronoiState {
  const placement: VoronoiPlacement =
    shape.voronoiPlacement === 'poisson disk sampling' ? 'poisson disk sampling' : 'weighted'
  const polygon: VoronoiPolygon = shape.voronoiPolygon === 'delaunay' ? 'delaunay' : 'voronoi'
  const weightFunction =
    typeof shape.voronoiWeightFunction === 'string' && voronoiWeightFunctionNames.includes(shape.voronoiWeightFunction)
      ? shape.voronoiWeightFunction
      : 'equal'

  return {
    voronoiNumPoints: clamp(Math.round(Number(shape.voronoiNumPoints) || 300), 1, 2000),
    voronoiPolygon: polygon,
    voronoiWeightFunction: weightFunction,
    voronoiZoom: clamp(Number(shape.voronoiZoom) || 1, 1, 200),
    voronoiPlacement: placement,
    voronoiMinDistance: clamp(Number(shape.voronoiMinDistance) || 30, 20, 50),
    voronoiMaxDistance: clamp(Number(shape.voronoiMaxDistance) || 50, 20, 50),
    voronoiFrequency: clamp(Math.round(Number(shape.voronoiFrequency) || 5), 1, 100),
    voronoiUniformity: clamp(Number(shape.voronoiUniformity) || 0, 0, 20),
    seed: clamp(Math.round(Number(shape.seed) || 1), 1, 1000),
  }
}

/**
 * Voronoi-/Delaunay-Muster.
 *
 * Quelle: Voronoi.js, `getVertices` und common/voronoi.js.
 */
export function makeVoronoiVertices(state: VoronoiState): Vertex[] {
  const width = state.voronoiPlacement === 'poisson disk sampling' ? 100 * (2 + state.voronoiZoom) : WIDTH
  const height = state.voronoiPlacement === 'poisson disk sampling' ? 100 * (2 + state.voronoiZoom) : HEIGHT

  if (state.voronoiNumPoints === 0) return []

  const rng = makeSeededRandom(state.seed)
  noise.seed(state.seed)

  const points = generatePoints(state, rng)
  const graph = buildGraph(points, state.voronoiPolygon, width, height)
  const vertices: Vertex[] = []
  const start = getStartNode(graph, width, height)
  if (start) walkNode(graph, vertices, {}, start)

  return centerOnOrigin(vertices)
}
