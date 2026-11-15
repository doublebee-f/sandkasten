// Graph- und Wege-Helfer fuer die Sandify-Formen.
//
// Quelle: original-source/sandify/src/common/Graph.js
//         original-source/sandify/src/common/PriorityQueue.js
//         original-source/sandify/src/common/UnionFind.js
//         original-source/sandify/src/common/chinesePostman.js
//         original-source/sandify/src/common/eulerian_trail/eulerianTrail.js
//         original-source/sandify/src/common/geometry.js (`proximityNode`,
//         `circle`, `toPolar`, `offset`, `centerOnOrigin`, `magnitude`)
//
// Uebernommen: Der komplette Graph-Aufbau, die Kuerzeste-Wege-Suche, das
// Verbinden getrennter Teilgraphen und die Eulersche Route. Genau diese
// Bausteine brauchen Voronoi, Chladni und Tessellation Twist, damit die
// Muster in einem Zug und ohne Stiftheben gezeichnet werden koennen.
//
// Angepasst fuer die Web-App:
//  - Victor wurde durch schlichte `{x, y}`-Objekte ersetzt. Graphknoten
//    bekommen wie bei `proximityNode` eine stabile `toString()`-Kennung.
//  - Typisierte Signaturen statt dynamischer `any`-Objekte.
//  - `distance`/`magnitude` kommen aus dem bestehenden Geometrie-Modul,
//    sofern sie dort schon vorhanden sind.

import { magnitude } from '../geometry'
import type { Vertex } from '../geometry'

/** Knoten, wie ihn der Graph erwartet: Position plus stabile Textkennung. */
export interface GraphNode extends Vertex {
  toString: () => string
  visited?: boolean
}

export interface WeightedNeighbor {
  node: GraphNode
  weight: number
}

/** Binärer Min-Heap; kleinere Prioritaet wird zuerst entnommen. */
class PriorityQueue<T> {
  private heap: Array<[T, number]> = []

  enqueue(element: [T, number]): void {
    this.heap.push(element)
    this.bubbleUp(this.heap.length - 1)
  }

  dequeue(): [T, number] | undefined {
    if (this.heap.length === 0) return undefined
    if (this.heap.length === 1) return this.heap.pop()

    const min = this.heap[0]
    this.heap[0] = this.heap.pop() as [T, number]
    this.bubbleDown(0)
    return min
  }

  isEmpty(): boolean {
    return this.heap.length === 0
  }

  private bubbleUp(index: number): void {
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2)
      if (this.heap[parentIndex][1] <= this.heap[index][1]) break
      this.swap(parentIndex, index)
      index = parentIndex
    }
  }

  private bubbleDown(index: number): void {
    const length = this.heap.length
    while (true) {
      const leftChild = 2 * index + 1
      const rightChild = 2 * index + 2
      let smallest = index

      if (leftChild < length && this.heap[leftChild][1] < this.heap[smallest][1]) smallest = leftChild
      if (rightChild < length && this.heap[rightChild][1] < this.heap[smallest][1]) smallest = rightChild
      if (smallest === index) break

      this.swap(index, smallest)
      index = smallest
    }
  }

  private swap(i: number, j: number): void {
    const temp = this.heap[i]
    this.heap[i] = this.heap[j]
    this.heap[j] = temp
  }
}

/** Union-Find fuer Kruskals MST beim Verbinden getrennter Teilgraphen. */
class UnionFind<T> {
  private parent = new Map<T, T>()
  private rank = new Map<T, number>()

  makeSet(key: T): void {
    if (!this.parent.has(key)) {
      this.parent.set(key, key)
      this.rank.set(key, 0)
    }
  }

  find(key: T): T {
    const parent = this.parent.get(key)
    if (parent === undefined) return key
    if (parent !== key) this.parent.set(key, this.find(parent))
    return this.parent.get(key) as T
  }

  union(key1: T, key2: T): boolean {
    const root1 = this.find(key1)
    const root2 = this.find(key2)
    if (root1 === root2) return false

    const rank1 = this.rank.get(root1) ?? 0
    const rank2 = this.rank.get(root2) ?? 0
    if (rank1 < rank2) {
      this.parent.set(root1, root2)
    } else if (rank1 > rank2) {
      this.parent.set(root2, root1)
    } else {
      this.parent.set(root2, root1)
      this.rank.set(root1, rank1 + 1)
    }
    return true
  }
}

const keyOf = (node: GraphNode | string): string => (typeof node === 'string' ? node : node.toString())

export const edgeKey = (node1: GraphNode, node2: GraphNode): string =>
  [node1.toString(), node2.toString()].sort().toString()

/**
 * Graph mit ungerichteten, gewichteten Kanten.
 *
 * Quelle: original-source/sandify/src/common/Graph.js
 */
export class Graph {
  nodeMap: Record<string, GraphNode> = {}
  nodeKeys = new Set<string>()
  adjacencyList: Record<string, WeightedNeighbor[]> = {}
  edgeMap: Record<string, [string, string]> = {}
  edgeKeys = new Set<string>()
  cachedPaths: Record<string, GraphNode[]> = {}

  addNode(node: GraphNode): void {
    const key = node.toString()
    if (!this.nodeKeys.has(key)) {
      this.nodeKeys.add(key)
      this.nodeMap[key] = node
      this.adjacencyList[key] = []
    }
  }

  addEdge(node1: GraphNode, node2: GraphNode, weight = 1): void {
    const node1Key = node1.toString()
    const node2Key = node2.toString()
    const key = edgeKey(node1, node2)

    if (!this.edgeKeys.has(key)) {
      this.adjacencyList[node1Key].push({ node: node2, weight })
      this.adjacencyList[node2Key].push({ node: node1, weight })
      this.edgeKeys.add(key)
      this.edgeMap[key] = [node1Key, node2Key]
    }
  }

  neighbors(node: GraphNode | string): GraphNode[] {
    return (this.adjacencyList[keyOf(node)] ?? []).map((hash) => hash.node)
  }

  getNode(node: GraphNode | string): GraphNode | undefined {
    return this.nodeMap[keyOf(node)]
  }

  findNode(fn: (node: GraphNode) => boolean): GraphNode | undefined {
    return Object.values(this.nodeMap).find(fn)
  }

  clearCachedPaths(): void {
    this.cachedPaths = {}
  }

  bfsShortestPath(startNode: GraphNode | string, endNode: GraphNode | string): GraphNode[] {
    const startKey = keyOf(startNode)
    const endKey = keyOf(endNode)
    const cached = this.getCachedShortestPath(startKey, endKey)
    if (cached !== undefined) return cached

    const backtrace: Record<string, string> = {}
    const visited = new Set<string>()
    const queue: string[] = [startKey]
    visited.add(startKey)

    while (queue.length > 0) {
      const currentNode = queue.shift() as string
      if (currentNode === endKey) break

      for (const neighbor of this.adjacencyList[currentNode] ?? []) {
        const neighborKey = neighbor.node.toString()
        if (!visited.has(neighborKey)) {
          visited.add(neighborKey)
          backtrace[neighborKey] = currentNode
          queue.push(neighborKey)
        }
      }
    }

    const path: GraphNode[] = []
    let lastStep = endKey
    const guard = new Set<string>()
    while (lastStep !== startKey && !guard.has(lastStep)) {
      guard.add(lastStep)
      const previous = backtrace[lastStep]
      if (previous === undefined) break
      path.unshift(this.nodeMap[lastStep])
      lastStep = previous
    }
    if (lastStep === startKey) path.unshift(this.nodeMap[startKey])

    this.cacheShortestPath(startKey, endKey, path)
    return path
  }

  dijkstraShortestPath(startNode: GraphNode | string, endNode: GraphNode | string): GraphNode[] {
    const startKey = keyOf(startNode)
    const endKey = keyOf(endNode)
    const cached = this.getCachedShortestPath(startKey, endKey)
    if (cached !== undefined) return cached

    const times: Record<string, number> = {}
    const backtrace: Record<string, string> = {}
    const queue = new PriorityQueue<string>()

    for (const nodeKey of this.nodeKeys) times[nodeKey] = Infinity
    times[startKey] = 0
    queue.enqueue([startKey, 0])

    while (!queue.isEmpty()) {
      const current = queue.dequeue()
      if (!current) break
      const currentNode = current[0]

      for (const neighbor of this.adjacencyList[currentNode] ?? []) {
        const neighborKey = neighbor.node.toString()
        const time = (times[currentNode] ?? Infinity) + neighbor.weight
        if (time < (times[neighborKey] ?? Infinity)) {
          times[neighborKey] = time
          backtrace[neighborKey] = currentNode
          queue.enqueue([neighborKey, time])
        }
      }
    }

    const path: GraphNode[] = []
    let lastStep = endKey
    const guard = new Set<string>()
    while (lastStep !== startKey && !guard.has(lastStep)) {
      guard.add(lastStep)
      const previous = backtrace[lastStep]
      if (previous === undefined) break
      path.unshift(this.nodeMap[lastStep])
      lastStep = previous
    }
    if (lastStep === startKey) path.unshift(this.nodeMap[startKey])

    this.cacheShortestPath(startKey, endKey, path)
    return path
  }

  private cacheShortestPath(node1: string, node2: string, path: GraphNode[]): void {
    this.cachedPaths[this.getPairedKey(node1, node2)] = [...path]
    this.cachedPaths[this.getPairedKey(node2, node1)] = [...path].reverse()
  }

  private getCachedShortestPath(node1: string, node2: string): GraphNode[] | undefined {
    const shortest = this.cachedPaths[this.getPairedKey(node1, node2)]
    return shortest === undefined ? undefined : [...shortest]
  }

  private getPairedKey(node1: string, node2: string): string {
    return `${node1}-${node2}`
  }

  findComponents(): string[][] {
    const visited = new Set<string>()
    const components: string[][] = []

    for (const nodeKey of this.nodeKeys) {
      if (visited.has(nodeKey)) continue

      const component: string[] = []
      const stack = [nodeKey]
      while (stack.length > 0) {
        const key = stack.pop() as string
        if (visited.has(key)) continue
        visited.add(key)
        component.push(key)

        for (const neighbor of this.adjacencyList[key] ?? []) {
          const neighborKey = neighbor.node.toString()
          if (!visited.has(neighborKey)) stack.push(neighborKey)
        }
      }
      components.push(component)
    }

    return components
  }

  connectComponents(): void {
    const components = this.findComponents()
    if (components.length <= 1) return

    const allBridges: Array<{ dist: number; pair: [GraphNode, GraphNode]; comp1: number; comp2: number }> = []

    for (let i = 0; i < components.length; i++) {
      for (let j = i + 1; j < components.length; j++) {
        let bestDist = Infinity
        let bestPair: [GraphNode, GraphNode] | null = null

        for (const key1 of components[i]) {
          const node1 = this.nodeMap[key1]
          for (const key2 of components[j]) {
            const node2 = this.nodeMap[key2]
            const dist = Math.hypot(node1.x - node2.x, node1.y - node2.y)
            if (dist < bestDist) {
              bestDist = dist
              bestPair = [node1, node2]
            }
          }
        }

        if (bestPair) allBridges.push({ dist: bestDist, pair: bestPair, comp1: i, comp2: j })
      }
    }

    allBridges.sort((a, b) => a.dist - b.dist)
    const uf = new UnionFind<number>()
    for (let i = 0; i < components.length; i++) uf.makeSet(i)

    for (const bridge of allBridges) {
      if (uf.union(bridge.comp1, bridge.comp2)) this.addEdge(bridge.pair[0], bridge.pair[1])
    }
  }
}

// ---------------------------------------------------------------------------
// Chinesischer Brieftraeger + Eulersche Route
// ---------------------------------------------------------------------------

// Quelle: original-source/sandify/src/common/chinesePostman.js
function buildAdjacencyList(edges: Array<[string, string]>): Map<string, string[]> {
  const adjacency = new Map<string, string[]>()
  for (const [n1, n2] of edges) {
    if (!adjacency.has(n1)) adjacency.set(n1, [])
    if (!adjacency.has(n2)) adjacency.set(n2, [])
    adjacency.get(n1)?.push(n2)
    adjacency.get(n2)?.push(n1)
  }
  return adjacency
}

function findOddVertices(adjacencyList: Map<string, string[]>): string[] {
  const odd: string[] = []
  for (const [nodeKey, neighbors] of adjacencyList) {
    if (neighbors.length % 2 !== 0) odd.push(nodeKey)
  }
  return odd
}

function computePairwiseDistances(
  vertices: string[],
  dijkstraFn: (start: string, end: string) => GraphNode[],
): Map<string, { distance: number; path: GraphNode[]; v1: string; v2: string }> {
  const distances = new Map<string, { distance: number; path: GraphNode[]; v1: string; v2: string }>()
  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      const v1 = vertices[i]
      const v2 = vertices[j]
      const path = dijkstraFn(v1, v2)
      const distance = path ? path.length - 1 : Infinity
      distances.set([v1, v2].sort().join('|'), { distance, path, v1, v2 })
    }
  }
  return distances
}

function greedyMinimumMatching(
  vertices: string[],
  distances: Map<string, { distance: number; path: GraphNode[]; v1: string; v2: string }>,
): Array<{ distance: number; path: GraphNode[]; v1: string; v2: string }> {
  if (vertices.length === 0 || vertices.length % 2 !== 0) return []
  const edges = Array.from(distances.values()).sort((a, b) => a.distance - b.distance)
  const matched = new Set<string>()
  const matching: Array<{ distance: number; path: GraphNode[]; v1: string; v2: string }> = []

  for (const edge of edges) {
    if (!matched.has(edge.v1) && !matched.has(edge.v2)) {
      matching.push(edge)
      matched.add(edge.v1)
      matched.add(edge.v2)
      if (matched.size === vertices.length) break
    }
  }
  return matching
}

function nearestNeighborMatching(
  vertices: string[],
  adjacencyList: Map<string, string[]>,
): Array<{ v1: string; v2: string; pathKeys: string[] }> {
  if (vertices.length === 0 || vertices.length % 2 !== 0) return []

  const matching: Array<{ v1: string; v2: string; pathKeys: string[] }> = []
  const unmatched = new Set(vertices)

  while (unmatched.size > 0) {
    const v1 = unmatched.values().next().value as string
    unmatched.delete(v1)

    let nearest: string | null = null
    let nearestPath: string[] | null = null
    const visited = new Set<string>([v1])
    const queue: Array<[string, string[]]> = [[v1, [v1]]]

    while (queue.length > 0 && !nearest) {
      const [current, path] = queue.shift() as [string, string[]]
      for (const neighbor of adjacencyList.get(current) ?? []) {
        if (visited.has(neighbor)) continue
        visited.add(neighbor)
        const newPath = [...path, neighbor]
        if (unmatched.has(neighbor)) {
          nearest = neighbor
          nearestPath = newPath
          break
        }
        queue.push([neighbor, newPath])
      }
    }

    if (nearest && nearestPath) {
      unmatched.delete(nearest)
      matching.push({ v1, v2: nearest, pathKeys: nearestPath })
    }
  }

  return matching
}

const MAX_ODD_VERTICES_FOR_FULL = 30

/**
 * Kanten verdoppeln, bis alle Knoten geraden Grad haben (Chinese Postman).
 *
 * Quelle: original-source/sandify/src/common/chinesePostman.js, `eulerizeEdges`.
 */
export function eulerizeEdges(
  edges: Array<[string, string]>,
  dijkstraFn: (start: string, end: string) => GraphNode[],
  nodeMap: Record<string, GraphNode> | null = null,
): { edges: Array<[string, string]>; oddVertices: string[]; duplicateCount: number } {
  const adjacencyList = buildAdjacencyList(edges)
  const oddVertices = findOddVertices(adjacencyList)

  if (oddVertices.length === 0 || oddVertices.length % 2 !== 0) {
    return { edges: [...edges], oddVertices, duplicateCount: 0 }
  }

  let matching: Array<{ path?: GraphNode[]; pathKeys?: string[] }>
  if (oddVertices.length <= MAX_ODD_VERTICES_FOR_FULL) {
    matching = greedyMinimumMatching(oddVertices, computePairwiseDistances(oddVertices, dijkstraFn))
  } else {
    matching = nearestNeighborMatching(oddVertices, adjacencyList)
  }

  const newEdges = [...edges]
  let duplicateCount = 0

  for (const match of matching) {
    const path =
      match.path ??
      (match.pathKeys && nodeMap
        ? match.pathKeys.map((key) => nodeMap[key] ?? { x: 0, y: 0, toString: () => key })
        : match.pathKeys?.map((key) => ({ x: 0, y: 0, toString: () => key })))

    if (!path || path.length < 2) continue
    for (let i = 0; i < path.length - 1; i++) {
      newEdges.push([path[i].toString(), path[i + 1].toString()])
      duplicateCount++
    }
  }

  return { edges: newEdges, oddVertices, duplicateCount }
}

/**
 * Eulersche Route ueber alle Kanten (iterativer Hierholzer).
 *
 * Quelle: original-source/sandify/src/common/eulerian_trail/eulerianTrail.js
 */
export function eulerianTrail(options: { edges: Array<[string, string]>; directed?: boolean }): string[] {
  const graph: Array<Array<[string, number]>> = []
  const edgePointer: number[] = []
  const edgeUsed: boolean[] = []
  const trail: string[] = []
  const ids: Record<string, number> = {}
  const idReverse: string[] = []
  let idCount = 0

  const getId = (value: string): number => {
    if (ids[value] === undefined) {
      edgePointer[idCount] = 0
      idReverse[idCount] = value
      ids[value] = idCount++
    }
    return ids[value]
  }

  const pushEdge = (from: number, to: number, id: number): void => {
    graph[from] = graph[from] ?? []
    graph[to] = graph[to] ?? []
    graph[from].push([String(to), id])
  }

  for (let i = 0; i < options.edges.length; i++) {
    const edge = options.edges[i]
    const from = getId(edge[0])
    const to = getId(edge[1])
    pushEdge(from, to, i)
    if (!options.directed) pushEdge(to, from, i)
  }

  const degrees: number[] = []
  for (let i = 0; i < options.edges.length; i++) {
    const edge = options.edges[i]
    const from = ids[edge[0]]
    const to = ids[edge[1]]
    degrees[from] = (degrees[from] ?? 0) + 1
    degrees[to] = (degrees[to] ?? 0) + 1
  }

  let start = 0
  for (let i = 0; i < idCount; i++) {
    if ((degrees[i] ?? 0) % 2 !== 0) start = i
  }

  // Iterative Hierholzer-Suche (vermeidet Stack-Ueberlauf bei grossen Graphen).
  const stack = [start]
  while (stack.length > 0) {
    const current = stack[stack.length - 1]
    let foundEdge = false

    for (; edgePointer[current] < (graph[current]?.length ?? 0); edgePointer[current]++) {
      const edge = graph[current][edgePointer[current]]
      const to = Number(edge[0])
      const edgeId = edge[1]
      if (!edgeUsed[edgeId]) {
        edgeUsed[edgeId] = true
        stack.push(to)
        foundEdge = true
        break
      }
    }

    if (!foundEdge) trail.push(String(stack.pop()))
  }

  trail.reverse()
  return trail.map((id) => idReverse[Number(id)])
}

/**
 * Eulersche Route ueber alle Kanten eines Graphen.
 *
 * Quelle: original-source/sandify/src/common/Graph.js, `getEulerianTrail`.
 */
export function getEulerianTrail(graph: Graph): string[] {
  const edges = Object.values(graph.edgeMap)
  const dijkstraFn = (startKey: string, endKey: string): GraphNode[] =>
    graph.dijkstraShortestPath(startKey, endKey)
  const { edges: eulerizedEdges } = eulerizeEdges(edges, dijkstraFn, graph.nodeMap)
  return eulerianTrail({ edges: eulerizedEdges })
}

// ---------------------------------------------------------------------------
// Geometrie-Helfer aus Sandify (nur die von den neuen Formen benoetigten)
// ---------------------------------------------------------------------------

/** Punkt mit stabiler Textkennung fuer Graphoperationen. */
export function makeGraphNode(x: number, y: number, key?: string): GraphNode {
  return {
    x,
    y,
    toString: () => key ?? `${x},${y}`,
  }
}

export function snapToGrid(value: number, tolerance: number): number {
  return Math.round(value / tolerance) * tolerance
}

/**
 * Knoten mit ortsabhaengiger Kennung; Punkte innerhalb der Toleranz teilen
 * sich denselben Graphknoten.
 *
 * Quelle: original-source/sandify/src/common/geometry.js, `proximityNode`.
 */
export function proximityNode(x: number, y: number, tolerance = 1, precision = 2): GraphNode {
  const sx = snapToGrid(x, tolerance)
  const sy = snapToGrid(y, tolerance)
  const key = `${sx.toFixed(precision)},${sy.toFixed(precision)}`
  return { x, y, toString: () => key }
}

/** Mischpunkt zwischen zwei Punkten. Quelle: `Graph.js`, `mix`. */
export function mix(v1: Vertex, v2: Vertex, s: number): Vertex {
  return {
    x: (1 - s) * v1.x + s * v2.x,
    y: (1 - s) * v1.y + s * v2.y,
  }
}

/** Kreispunktfolge. Quelle: `geometry.js`, `circle`. */
export function circle(radius: number, start = 0, x = 0, y = 0, resolution = 128): Vertex[] {
  const points: Vertex[] = []
  for (let i = 0; i <= resolution; i++) {
    const angle = ((Math.PI * 2) / resolution) * i + start
    points.push({ x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius })
  }
  return points
}

/** Kartesisch -> polar. Quelle: `geometry.js`, `toPolar`. */
export function toPolar(x: number, y: number): { r: number; theta: number } {
  return { r: magnitude(x, y), theta: Math.atan2(y, x) }
}

/** Bogen am Tischrand. Quelle: `geometry.js`, `arc`. */
export function arc(
  radius: number,
  startAngle: number,
  endAngle: number,
  x = 0,
  y = 0,
  shortestDistance = true,
): Vertex[] {
  let resolution = (Math.PI * 2) / 128
  let deltaAngle = (endAngle - startAngle + 2 * Math.PI) % (2 * Math.PI)
  if (shortestDistance) {
    if (deltaAngle > Math.PI) deltaAngle -= 2 * Math.PI
    if (deltaAngle < 0) resolution *= -1
  }

  const tracePoints: Vertex[] = []
  for (let step = 0; step < deltaAngle / resolution; step++) {
    tracePoints.push({
      x: x + radius * Math.cos(resolution * step + startAngle),
      y: y + radius * Math.sin(resolution * step + startAngle),
    })
  }
  return tracePoints
}

/** Punkte auf den Ursprung zentrieren. Quelle: `geometry.js`, `centerOnOrigin`. */
export function centerOnOrigin(vertices: Vertex[]): Vertex[] {
  if (vertices.length === 0) return vertices
  let loX = vertices[0].x
  let hiX = vertices[0].x
  let loY = vertices[0].y
  let hiY = vertices[0].y
  for (const point of vertices) {
    loX = Math.min(loX, point.x)
    hiX = Math.max(hiX, point.x)
    loY = Math.min(loY, point.y)
    hiY = Math.max(hiY, point.y)
  }
  const offsetX = (hiX + loX) / 2
  const offsetY = (hiY + loY) / 2
  return vertices.map((point) => ({ x: point.x - offsetX, y: point.y - offsetY }))
}

/** Punkte kopieren. Quelle: `geometry.js`, `cloneVertices`. */
export function cloneVertices(vertices: Vertex[]): Vertex[] {
  return vertices.map((point) => ({ x: point.x, y: point.y }))
}
