// Tessellation Twist.
//
// Quelle: original-source/sandify/src/features/shapes/tessellation_twist/TessellationTwist.js
//
// Uebernommen: Der rekursive Dreiecks-Zerfall, die Drehung pro Ebene, der
// Graph-Aufbau und die Eulersche Route. Die urspruengliche Idee stammt aus
// https://codepen.io/rafaelpascoalrodrigues/pen/KpBJve (Lizenz dort vermerkt).
//
// Angepasst: Victor -> `{x, y}` mit stabiler Graphkennung; Skalierung und
// Deduplizierung wie im Original.

import type { Vertex } from '../../geometry'
import { cloneVertices, getEulerianTrail, Graph, makeGraphNode, mix } from '../graph'
import type { GraphNode } from '../graph'

const vecTriangle: GraphNode[] = [
  makeGraphNode(-0.85, -0.4907477295),
  makeGraphNode(0.85, -0.4907477295),
  makeGraphNode(0.0, 0.9814954573),
]

const vecSquare: GraphNode[] = [
  makeGraphNode(-0.7, -0.7),
  makeGraphNode(0.7, 0.7),
  makeGraphNode(-0.7, 0.7),
  makeGraphNode(-0.7, -0.7),
  makeGraphNode(0.7, 0.7),
  makeGraphNode(0.7, -0.7),
]

export interface TessellationTwistState {
  tessellationTwistNumSides: number
  tessellationTwistIterations: number
  tessellationTwistRotate: number
}

interface TessellationSettings {
  rotate: number
}

function getEdges(
  edges: Array<[GraphNode, GraphNode]>,
  a: Vertex,
  b: Vertex,
  c: Vertex,
  count: number,
  settings: TessellationSettings,
): void {
  if (count === 0) {
    let da: number
    let db: number
    let dc: number

    if (settings.rotate > 0) {
      const rotateRad = (settings.rotate * Math.PI) / 180
      da = Math.hypot(a.x, a.y) * rotateRad
      db = Math.hypot(b.x, b.y) * rotateRad
      dc = Math.hypot(c.x, c.y) * rotateRad
    } else {
      da = (settings.rotate * Math.PI) / 180
      db = da
      dc = da
    }

    const ap = makeGraphNode(a.x * Math.cos(da) - a.y * Math.sin(da), a.x * Math.sin(da) + a.y * Math.cos(da))
    const bp = makeGraphNode(b.x * Math.cos(db) - b.y * Math.sin(db), b.x * Math.sin(db) + b.y * Math.cos(db))
    const cp = makeGraphNode(c.x * Math.cos(dc) - c.y * Math.sin(dc), c.x * Math.sin(dc) + c.y * Math.cos(dc))

    edges.push([ap, bp], [ap, cp], [bp, cp])
    return
  }

  const ab = mix(a, b, 0.5)
  const ac = mix(a, c, 0.5)
  const bc = mix(b, c, 0.5)

  getEdges(edges, ab, ac, bc, count - 1, settings)
  getEdges(edges, c, ac, bc, count - 1, settings)
  getEdges(edges, b, bc, ab, count - 1, settings)
  getEdges(edges, a, ab, ac, count - 1, settings)
}

export function tessellationTwistInitialState(): TessellationTwistState {
  return {
    tessellationTwistNumSides: 5,
    tessellationTwistIterations: 2,
    tessellationTwistRotate: 0,
  }
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

export function normalizeTessellationTwistState(shape: Record<string, unknown>): TessellationTwistState {
  return {
    tessellationTwistNumSides: clamp(Math.round(Number(shape.tessellationTwistNumSides) || 5), 3, 20),
    tessellationTwistIterations: clamp(Math.round(Number(shape.tessellationTwistIterations) || 0), 0, 4),
    tessellationTwistRotate: clamp(Math.round(Number(shape.tessellationTwistRotate) || 0), 0, 180),
  }
}

/** Vieleck aus Dreiecken; Quelle: `TessellationTwist.js`, `getShapeVertices`. */
function getShapeVertices(numSides: number): GraphNode[] {
  const vertices: GraphNode[] = []
  for (let i = 0; i <= numSides; i++) {
    const angle = ((Math.PI * 2) / numSides) * (0.5 + i)
    const angle2 = ((Math.PI * 2) / numSides) * (0.5 + ((i + 1) % numSides))
    vertices.push(makeGraphNode(0, 0))
    vertices.push(makeGraphNode(Math.cos(angle), Math.sin(angle)))
    vertices.push(makeGraphNode(Math.cos(angle2), Math.sin(angle2)))
  }
  return vertices
}

/**
 * Punkte des Tessellation Twist.
 *
 * Quelle: `TessellationTwist.js`, `getVertices` (inkl. Skalierung mit 10,5).
 */
export function makeTessellationTwistVertices(state: TessellationTwistState): Vertex[] {
  const iterations = state.tessellationTwistIterations
  const sides = state.tessellationTwistNumSides

  let vertices: GraphNode[]
  switch (sides) {
    case 3:
      vertices = vecTriangle.slice(0)
      break
    case 4:
      vertices = vecSquare.slice(0)
      break
    default:
      vertices = getShapeVertices(sides)
      break
  }

  const edges: Array<[GraphNode, GraphNode]> = []
  for (let i = 0; i < vertices.length; i += 3) {
    getEdges(edges, vertices[i], vertices[i + 1], vertices[i + 2], iterations, { rotate: state.tessellationTwistRotate })
  }

  const graph = new Graph()
  for (const [v1, v2] of edges) {
    graph.addNode(v1)
    graph.addNode(v2)
    graph.addEdge(v1, v2)
  }

  const trail = getEulerianTrail(graph)
  const walkedVertices = trail.map((key) => graph.nodeMap[key]).filter((point): point is GraphNode => Boolean(point))

  const scale = 10.5
  walkedVertices.forEach((point) => {
    if (!point.visited) {
      point.x *= scale
      point.y *= scale
      point.visited = true
    }
  })

  return cloneVertices(walkedVertices)
}
