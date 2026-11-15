// Noise Waves (Rauschwellen).
//
// Quelle: original-source/sandify/src/features/shapes/NoiseWave.js
//
// Uebernommen: Partikelstartpunkte, die beiden gegenlaeufigen Kurven pro
// Welle, die Fortschreibung ueber Perlin-/Simplex-Rauschen, der Anschluss
// ueber den Tischrand und die Aehnlichkeitspruefung (curve-matcher).
//
// Angepasst:
//  - Victor -> `{x, y}`; Tisch-Hilfsfunktionen (inBounds, Randpunkt, Bogen)
//    liegen lokal vor, weil das Studio nur den Tischradius kennt.
//  - Die Ebenenposition wird nicht in die Punkte eingerechnet; das erledigt
//    die Pipeline. NoiseWave ist deshalb wie im Original nicht verschiebbar.
//  - `seedrandom` -> `makeSeededRandom` aus `../generators` (dieselbe
//    Bibliothek wie in Sandify, damit der Seed dieselbe Folge ergibt).

import { shapeSimilarity } from 'curve-matcher'
import type { Vertex } from '../../geometry'
import { makeSeededRandom } from '../generators'
import { noise } from '../noise'
import { arc } from '../graph'

export interface NoiseWaveState {
  noiseLevel: number
  noiseType: 'Perlin' | 'Simplex'
  numParticles: number
  seed: number
  /** Optionaler Schwellwert; im Original nicht in den Optionen sichtbar. */
  noiseSimilarity: number
}

interface Particle {
  x: number
  y: number
  a: number
}

class CircularMachine {
  readonly maxRadius: number
  readonly sizeX: number
  readonly sizeY: number

  constructor(maxRadius: number) {
    this.maxRadius = maxRadius
    this.sizeX = maxRadius * 2
    this.sizeY = maxRadius * 2
  }

  inBounds(vertex: Vertex): boolean {
    return Math.hypot(vertex.x, vertex.y) < this.maxRadius
  }

  nearestPerimeterVertex(vertex: Vertex | undefined): Vertex {
    if (!vertex) return { x: 0, y: 0 }
    const angle = Math.atan2(vertex.y, vertex.x)
    return { x: Math.cos(angle) * this.maxRadius, y: Math.sin(angle) * this.maxRadius }
  }

  tracePerimeter(start: Vertex, end: Vertex): Vertex[] {
    return arc(this.maxRadius, Math.atan2(start.y, start.x), Math.atan2(end.y, end.x))
  }
}

function getParticleVertex(particle: Particle, options: NoiseWaveState): Vertex {
  let periodDenominator = 600 - options.noiseLevel
  if (options.noiseLevel >= 600) periodDenominator = 1

  const period = 1 / periodDenominator
  const value =
    options.noiseType === 'Simplex'
      ? noise.simplex2(particle.x * period, particle.y * period)
      : noise.perlin2(particle.x * period, particle.y * period)
  const angle = value * 2 * Math.PI + particle.a

  particle.x += Math.cos(angle) * 5
  particle.y += Math.sin(angle) * 5

  return { x: particle.x, y: particle.y }
}

function getCurve(vertexGroups: Vertex[][], index: number): Vertex[] {
  const pEndVertices = vertexGroups[index]
  const pStartVertices = vertexGroups[index + 1]
  return pStartVertices.reverse().concat(pEndVertices)
}

export function noiseWaveInitialState(): NoiseWaveState {
  return {
    noiseLevel: 0,
    noiseType: 'Perlin',
    numParticles: 100,
    seed: 1,
    noiseSimilarity: 88,
  }
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

export function normalizeNoiseWaveState(shape: Record<string, unknown>): NoiseWaveState {
  return {
    noiseLevel: clamp(Number(shape.noiseLevel) || 0, 0, 600),
    noiseType: shape.noiseType === 'Simplex' ? 'Simplex' : 'Perlin',
    numParticles: clamp(Math.round(Number(shape.numParticles) || 100), 1, 500),
    seed: clamp(Math.round(Number(shape.seed) || 1), 1, 1000),
    noiseSimilarity: clamp(Number(shape.noiseSimilarity) || 88, 0, 100),
  }
}

/**
 * Rauschwellen im Tischkoordinatensystem.
 *
 * Quelle: NoiseWave.js, `getVertices`.
 */
export function makeNoiseWaveVertices(state: NoiseWaveState, maxRadius: number): Vertex[] {
  // Wie im Original: minimal kleiner, damit die Invertierung des Randes
  // nicht zu Clipping-Artefakten fuehrt.
  const machine = new CircularMachine(maxRadius - 0.001)
  const rng = makeSeededRandom(state.seed)
  const { sizeX, sizeY } = machine

  noise.seed(state.seed)

  const particles: Particle[] = []
  for (let i = 0; i < state.numParticles; i++) {
    const p1: Particle = {
      x: sizeX * rng() - sizeX / 2,
      y: sizeY * rng() - sizeY / 2,
      a: 0,
    }
    particles.push(p1)
    particles.push({ x: p1.x, y: p1.y, a: Math.PI })
  }

  const vertexGroups: Vertex[][] = particles.map((particle) => {
    const group: Vertex[] = []
    let wasInside = false

    for (let iterations = 0; iterations <= 1000; iterations++) {
      const newVertex = getParticleVertex(particle, state)
      group.push(newVertex)

      const inside = machine.inBounds(newVertex)
      if (wasInside && !inside) break
      wasInside = inside
    }

    return group
  })

  let vertices: Vertex[] = []
  let prevCurve: Vertex[] | undefined

  for (let j = 0; j < particles.length; j += 2) {
    const curve = getCurve(vertexGroups, j)

    if (vertices.length > 0) {
      const start = vertices[vertices.length - 1]
      const end = curve[0]
      const startPerimeter = machine.nearestPerimeterVertex(start)
      const endPerimeter = machine.nearestPerimeterVertex(end)
      vertices = vertices.concat([startPerimeter, ...machine.tracePerimeter(startPerimeter, endPerimeter), endPerimeter, end])
    }

    if (
      !prevCurve ||
      shapeSimilarity(curve, prevCurve, { estimationPoints: 100, rotations: 0 }) < state.noiseSimilarity / 100
    ) {
      vertices = vertices.concat(curve)
    }
    prevCurve = curve
  }

  return vertices
}
