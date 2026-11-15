// Fraktales Spirograph.
//
// Quelle: original-source/sandify/src/features/shapes/fractal_spirograph/FractalSpirograph.js
//         original-source/sandify/src/features/shapes/fractal_spirograph/Orbit.js
//
// Uebernommen: Aufbau der Kreis-Kette (`Orbit`), Geschwindigkeiten,
// Abrollrichtung und die Punktfolge. Die Idee stammt aus
// https://thecodingtrain.com/CodingChallenges/061-fractal-spirograph
// (dort ohne Lizenzangabe).
//
// Angepasst: Victor-Objekte wurden zu `{x, y}`; die Parameter kommen direkt
// aus dem Formzustand.

import type { Vertex } from '../../geometry'

export interface FractalSpirographState {
  fractalSpirographVelocity: number
  fractalSpirographResolution: number
  fractalSpirographNumCircles: number
  fractalSpirographRelativeSize: number
  fractalSpirographAlternateRotation: boolean
}

interface OrbitSettings {
  resolution: number
  velocity: number
  relativeSize: number
  alternateRotation: boolean
}

/** Ein Kreis in der Kette; Quelle: .../fractal_spirograph/Orbit.js. */
class Orbit {
  child: Orbit | null = null
  angle = Math.PI / 2
  speed: number
  parent: Orbit | null

  constructor(
    public x: number,
    public y: number,
    public r: number,
    public level: number,
    settings: OrbitSettings,
    parent: Orbit | null = null,
  ) {
    this.parent = parent
    const sign = settings.alternateRotation ? -1 : 1
    this.speed = (Math.pow(settings.velocity * sign, this.level - 1) * Math.PI) / 180 / settings.resolution
  }

  addChild(settings: OrbitSettings): Orbit {
    const newR = this.r / settings.relativeSize
    const newX = this.x + this.r + newR
    this.child = new Orbit(newX, this.y, newR, this.level + 1, settings, this)
    return this.child
  }

  update(): void {
    if (!this.parent) return
    this.angle += this.speed
    const rSum = this.r + this.parent.r
    this.x = this.parent.x + rSum * Math.cos(this.angle)
    this.y = this.parent.y + rSum * Math.sin(this.angle)
  }
}

export function fractalSpirographInitialState(): FractalSpirographState {
  return {
    fractalSpirographVelocity: 8,
    fractalSpirographResolution: 2,
    fractalSpirographNumCircles: 5,
    fractalSpirographRelativeSize: 3,
    fractalSpirographAlternateRotation: true,
  }
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

export function normalizeFractalSpirographState(shape: Record<string, unknown>): FractalSpirographState {
  return {
    fractalSpirographVelocity: clamp(Math.round(Number(shape.fractalSpirographVelocity) || 8), 2, 100),
    fractalSpirographResolution: clamp(Math.round(Number(shape.fractalSpirographResolution) || 2), 1, 20),
    fractalSpirographNumCircles: clamp(Math.round(Number(shape.fractalSpirographNumCircles) || 5), 1, 6),
    fractalSpirographRelativeSize: clamp(Math.round(Number(shape.fractalSpirographRelativeSize) || 3), 2, 6),
    fractalSpirographAlternateRotation: shape.fractalSpirographAlternateRotation !== false,
  }
}

/**
 * Punkte des Spirographs.
 *
 * Quelle: .../FractalSpirograph.js, `getVertices` (inkl. Skalierung mit 5).
 */
export function makeFractalSpirographVertices(state: FractalSpirographState): Vertex[] {
  const settings: OrbitSettings = {
    resolution: Math.max(1, Math.round(state.fractalSpirographResolution)),
    velocity: state.fractalSpirographVelocity,
    relativeSize: state.fractalSpirographRelativeSize,
    alternateRotation: state.fractalSpirographAlternateRotation,
  }

  const sun = new Orbit(0, 0, 1, 0, settings)
  let next = sun
  for (let i = 0; i < state.fractalSpirographNumCircles; i++) next = next.addChild(settings)
  const end = next

  const points: Vertex[] = []
  for (let i = 0; i < settings.resolution; i++) {
    for (let j = 0; j < 361; j++) {
      let orbit: Orbit | null = sun
      while (orbit) {
        orbit.update()
        orbit = orbit.child
      }
      points.push({ x: end.x * 5, y: end.y * 5 })
    }
  }

  return points
}
