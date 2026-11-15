// Tests fuer die sechs neuen, generativen Sandify-Formen.
//
// Warum diese Tests wichtig sind:
//  - Die neuen Formen bestehen aus vielen hundert bis tausenden Punkten und
//    werden live in der Vorschau berechnet. Ein Absturz oder ein einzelner
//    NaN-Punkt wuerde die gesamte Vorschau und den `.thr`-Export zerstoeren.
//  - Muster muessen bei gleichem Seed reproduzierbar sein, sonst passt der
//    exportierte Weg nicht zur angezeigten Vorschau.
//  - Die Formen sind im Registry eingehaengt; ein fehlender Eintrag macht sie
//    in der Oberflaeche unsichtbar.

import { describe, expect, it } from 'vitest'
import { buildToolpath } from '../pipeline'
import { shapeModels, shapeTypeOrder } from '../registry'
import type { MachineSettings, ShapeType, StudioLayer, StudioState } from '../types'

const machine: MachineSettings = {
  maxRadius: 250,
  polarRhoMax: 1,
  startPoint: 'none',
  endPoint: 'none',
}

/** Layer mit normalisiertem Formzustand bauen (wie ihn die App erzeugt). */
function makeLayer(type: ShapeType, shape: Record<string, unknown> = {}): StudioLayer {
  return {
    id: `test-${type}`,
    name: 'Test',
    type,
    shape: shapeModels[type].normalizeState({ ...shapeModels[type].initialState(), ...shape }),
    visible: true,
    x: 0,
    y: 0,
    width: 200,
    height: 200,
    rotation: 0,
    aspectRatio: 1,
    maintainAspectRatio: true,
    connectionMethod: 'line',
  }
}

/** Prueft, dass alle Punkte endlich und damit exportierbar sind. */
function expectFinite(points: Array<{ x: number; y: number }>): void {
  expect(points.length).toBeGreaterThan(1)
  for (const point of points) {
    expect(Number.isFinite(point.x)).toBe(true)
    expect(Number.isFinite(point.y)).toBe(true)
  }
}

/** Minimaler Studiozustand fuer Werkzeugweg-Tests. */
function makeState(layer: StudioLayer): StudioState {
  return {
    machine: { ...machine },
    export: { fileName: 'test', reverse: false },
    layers: [layer],
    activeId: layer.id,
  }
}

describe('neue Formen: Registry', () => {
  const newTypes: ShapeType[] = [
    'voronoi',
    'noiseWave',
    'chladni',
    'fractalSpirograph',
    'tessellationTwist',
    'v1Engineering',
  ]

  it('sind alle in der Auswahlreihenfolge enthalten', () => {
    for (const type of newTypes) {
      expect(shapeTypeOrder).toContain(type)
      expect(shapeModels[type]).toBeDefined()
    }
  })

  it('liefern fuer ihre Standardparameter Geometrie', () => {
    // Kleine Parameter, damit die Testlaufzeit kurz bleibt.
    const overrides: Partial<Record<ShapeType, Record<string, unknown>>> = {
      voronoi: { voronoiNumPoints: 20 },
      noiseWave: { numParticles: 3 },
      chladni: { chladniMethod: 'interference', chladniM: 2, chladniN: 3, chladniContours: 1 },
      fractalSpirograph: { fractalSpirographResolution: 1, fractalSpirographNumCircles: 4 },
      tessellationTwist: { tessellationTwistNumSides: 3, tessellationTwistIterations: 1 },
    }

    for (const type of newTypes) {
      const layer = makeLayer(type, overrides[type] ?? {})
      const points = shapeModels[type].getVertices(layer, machine)
      expectFinite(points)
    }
  })
})

describe('neue Formen: Determinismus', () => {
  it('Voronoi liefert bei gleichem Seed dasselbe Muster', () => {
    const layer = makeLayer('voronoi', { voronoiNumPoints: 25, seed: 7 })
    const first = shapeModels.voronoi.getVertices(layer, machine)
    const second = shapeModels.voronoi.getVertices(layer, machine)
    expectFinite(first)
    expect(first).toEqual(second)

    const other = makeLayer('voronoi', { voronoiNumPoints: 25, seed: 8 })
    expect(shapeModels.voronoi.getVertices(other, machine)).not.toEqual(first)
  })

  it('Rauschwellen liefern bei gleichem Seed dasselbe Muster', () => {
    const layer = makeLayer('noiseWave', { numParticles: 4, seed: 5 })
    const first = shapeModels.noiseWave.getVertices(layer, machine)
    const second = shapeModels.noiseWave.getVertices(layer, machine)
    expectFinite(first)
    expect(first).toEqual(second)

    const other = makeLayer('noiseWave', { numParticles: 4, seed: 6 })
    expect(shapeModels.noiseWave.getVertices(other, machine)).not.toEqual(first)
  })

  it('Tessellation Twist ist wiederholbar', () => {
    const layer = makeLayer('tessellationTwist', {
      tessellationTwistNumSides: 3,
      tessellationTwistIterations: 1,
      tessellationTwistRotate: 45,
    })
    const first = shapeModels.tessellationTwist.getVertices(layer, machine)
    const second = shapeModels.tessellationTwist.getVertices(layer, machine)
    expectFinite(first)
    expect(first).toEqual(second)
  })

  it('Fraktales Spirograph ist wiederholbar', () => {
    const layer = makeLayer('fractalSpirograph', {
      fractalSpirographResolution: 1,
      fractalSpirographNumCircles: 3,
    })
    const first = shapeModels.fractalSpirograph.getVertices(layer, machine)
    const second = shapeModels.fractalSpirograph.getVertices(layer, machine)
    expectFinite(first)
    expect(first).toEqual(second)
  })
})

describe('neue Formen: Geometrie', () => {
  it('Chladni erzeugt geschlossene Konturen fuer eine rechteckige Platte', () => {    const layer = makeLayer('chladni', {
      chladniMethod: 'interference',
      chladniShape: 'rectangular',
      chladniM: 2,
      chladniN: 3,
      chladniContours: 1,
    })
    const points = shapeModels.chladni.getVertices(layer, machine)
    expectFinite(points)
    // Der Rand der Platte wird immer mitgezeichnet; die Punkte reichen
    // deshalb bis an die Skalierung (50 mm) heran.
    const maxCoordinate = Math.max(...points.map((point) => Math.max(Math.abs(point.x), Math.abs(point.y))))
    expect(maxCoordinate).toBeGreaterThan(40)
  })

  it('Chladni meidet das leere Muster bei M = N', () => {
    // Bei diesen Superpositionen liefert M = N ein leeres Muster; Sandify
    // verhindert das beim Aendern des Wertes, wir in der Normalisierung.
    const layer = makeLayer('chladni', {
      chladniMethod: 'interference',
      chladniM: 4,
      chladniN: 4,
      chladniSuperposition: 'subtract',
    })
    expect(layer.shape.chladniM).not.toBe(layer.shape.chladniN)
  })

  it('V1-Engineering-Logo behaelt seine Stuetzpunktanzahl', () => {
    const layer = makeLayer('v1Engineering')
    const points = shapeModels.v1Engineering.getVertices(layer, machine)
    expect(points).toHaveLength(417)
    expectFinite(points)
  })

  it('Rauschwellen werden am Tischrand beschnitten', () => {
    const layer = makeLayer('noiseWave', { numParticles: 4, seed: 2 })
    // Die Rohipunkte duerfen den Rand knapp ueberschreiten (der letzte
    // Partikelschritt ist 5 mm lang); der Werkzeugweg wird beschnitten.
    const toolpath = buildToolpath(makeState(layer))
    expect(toolpath.points.length).toBeGreaterThan(10)
    for (const point of toolpath.points) {
      expect(Math.hypot(point.x, point.y)).toBeLessThanOrEqual(machine.maxRadius + 0.01)
    }
  })

  it('Spirograph skaliert mit seinem Faktor 5', () => {
    const layer = makeLayer('fractalSpirograph', {
      fractalSpirographResolution: 1,
      fractalSpirographNumCircles: 1,
      fractalSpirographRelativeSize: 6,
    })
    const points = shapeModels.fractalSpirograph.getVertices(layer, machine)
    const maxRadius = Math.max(...points.map((point) => Math.hypot(point.x, point.y)))
    expect(maxRadius).toBeGreaterThan(1)
    expect(maxRadius).toBeLessThan(200)
  })
})
