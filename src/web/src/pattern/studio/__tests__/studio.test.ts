// Tests fuer das portierte Musterstudio (Generatoren, Pipeline, Export).
//
// Zweck: Die Uebernahme aus dem Sandtable Studio ist nur dann etwas wert,
// wenn Determinismus und Tischgrenzen stimmen. Die Tests pruefen genau die
// Eigenschaften, die fuer den Sandtisch kritisch sind:
//  - gleicher Seed -> gleiches Muster (Vorschau und Export reproduzierbar),
//  - kein Werkzeugweg verlaesst den Tischradius,
//  - der `.thr`-Export haelt das Format aus docs/PROJEKT.md 4.1 ein,
//  - alte/defekte gespeicherte Zustaende werden sauber normalisiert.

import { describe, expect, it } from 'vitest'
import { makeSeededRandom } from '../generators'
import { shapeModels } from '../registry'
import {
  buildThrExport,
  buildToolpath,
  clipPolyline,
  normalizeLayer,
  thrFileName,
  transformedPoints,
} from '../pipeline'
import { createDefaultState, normalizeStudioState } from '../state'
import type { MachineSettings, ShapeType, StudioLayer, StudioState } from '../types'

const machine: MachineSettings = {
  maxRadius: 250,
  polarRhoMax: 1,
  startPoint: 'none',
  endPoint: 'none',
}

/** Layer mit normalisiertem Formzustand bauen (wie ihn die App erzeugt). */
function makeLayer(type: ShapeType, shape: Record<string, unknown>, overrides: Partial<StudioLayer> = {}): StudioLayer {
  return {
    id: `test-${type}`,
    name: 'Test',
    type,
    shape: shapeModels[type].normalizeState(shape),
    visible: true,
    x: 0,
    y: 0,
    width: 200,
    height: 200,
    rotation: 0,
    aspectRatio: 1,
    maintainAspectRatio: true,
    connectionMethod: 'line',
    ...overrides,
  }
}

function makeState(...layers: StudioLayer[]): StudioState {
  return {
    machine: { ...machine },
    export: { fileName: 'test', reverse: false },
    layers,
    activeId: layers[0]?.id ?? null,
  }
}

/** Alle Punkte innerhalb des Tischradius (mit Rundungstoleranz). */
function expectInsideTable(state: StudioState): void {
  for (const point of buildToolpath(state).points) {
    expect(Math.hypot(point.x, point.y)).toBeLessThanOrEqual(state.machine.maxRadius + 0.01)
  }
}

describe('makeSeededRandom', () => {
  it('liefert fuer denselben Seed dieselbe Folge', () => {
    const first = makeSeededRandom(42)
    const second = makeSeededRandom(42)
    const valuesA = Array.from({ length: 20 }, () => first())
    const valuesB = Array.from({ length: 20 }, () => second())
    expect(valuesA).toEqual(valuesB)
    expect(valuesA.every((value) => value >= 0 && value < 1)).toBe(true)
  })

  it('liefert fuer unterschiedliche Seeds unterschiedliche Folgen', () => {
    const first = makeSeededRandom(1)
    const second = makeSeededRandom(2)
    expect(Array.from({ length: 10 }, () => first())).not.toEqual(Array.from({ length: 10 }, () => second()))
  })
})

describe('Formgeometrie', () => {
  it('Polygon mit vier Seiten passt in die vorgegebene Breite/Hoehe', () => {
    const layer = makeLayer('polygon', { polygonSides: 4 })
    const points = transformedPoints(layer, machine)
    expect(points.length).toBe(5)
    const first = points[0]
    const last = points[points.length - 1]
    expect(first.x).toBeCloseTo(last.x, 6)
    expect(first.y).toBeCloseTo(last.y, 6)
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(200, 6)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(200, 6)
  })

  it('Stern wechselt zwischen Aussen- und Innenradius', () => {
    const layer = makeLayer('star', { points: 5, starRatio: 0.5 })
    const vertices = shapeModels.star.getVertices(layer, machine)
    expect(vertices.length).toBe(11)
    const radii = vertices.slice(0, 10).map((point) => Math.hypot(point.x, point.y))
    radii.forEach((radius, index) => expect(radius).toBeCloseTo(index % 2 === 0 ? 0.5 : 1, 10))
  })

  it('Wischer-Spirale bleibt im Tischradius und waechst nach aussen', () => {
    const layer = makeLayer('wiper', { wiperType: 'Spiral', wiperSize: 12.5 })
    const points = transformedPoints(layer, machine)
    const radii = points.map((point) => Math.hypot(point.x, point.y))
    expect(points.length).toBeGreaterThan(100)
    expect(Math.max(...radii)).toBeLessThanOrEqual(machine.maxRadius + 0.01)
    for (let index = 1; index < radii.length; index++) {
      expect(radii[index]).toBeGreaterThanOrEqual(radii[index - 1] - 1e-9)
    }
  })

  it('Labyrinth ist deterministisch und erzeugt einen Weg', () => {
    const shape = shapeModels.maze.normalizeState({
      ...shapeModels.maze.initialState(),
      mazeWidth: 8,
      mazeHeight: 8,
    })
    const layer = makeLayer('maze', shape)
    const first = shapeModels.maze.getVertices(layer, machine)
    const second = shapeModels.maze.getVertices(layer, machine)
    expect(first.length).toBeGreaterThan(50)
    expect(first).toEqual(second)

    const other = makeLayer('maze', { ...shape, seed: 2 })
    expect(shapeModels.maze.getVertices(other, machine)).not.toEqual(first)
  })

  it('Flusskacheln ergeben einen durchgehenden Weg ueber die ganze Kachel Flaeche', () => {
    const layer = makeLayer('flowTile', { tileWidth: 8, tileHeight: 8, seed: 1 })
    const points = shapeModels.flowTile.getVertices(layer, machine)
    expect(points.length).toBeGreaterThan(100)

    // Der Weg darf keine Luecken haben: zwischen zwei aufeinander
    // folgenden Punkten liegt hoechstens eine Kachelkante (2 Einheiten).
    let maxGap = 0
    for (let index = 1; index < points.length; index++) {
      const gap = Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y)
      maxGap = Math.max(maxGap, gap)
    }
    expect(maxGap).toBeLessThanOrEqual(2.001)

    // Die Kacheln decken die ganze Flaeche ab (8 x 8 Kacheln zu 2 Einheiten).
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(16, 6)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(16, 6)
  })

  it('Flusskacheln mit Strichbreite bleiben am Rand geschlossen', () => {
    const layer = makeLayer('flowTile', { tileWidth: 6, tileHeight: 6, tileStrokeWidth: 3, seed: 1 })
    const points = shapeModels.flowTile.getVertices(layer, machine)
    expect(points.length).toBeGreaterThan(100)
    let maxGap = 0
    for (let index = 1; index < points.length; index++) {
      const gap = Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y)
      maxGap = Math.max(maxGap, gap)
    }
    expect(maxGap).toBeLessThanOrEqual(2.001)
  })

  it('Wischer-Winkel wird wie in Sandify auf [0, 180) normalisiert', () => {
    // 200 Grad ergibt in Sandify 160 Grad (wie 20 Grad); ohne
    // Normalisierung waere der Winkel negativ und der Wischweg gespiegelt.
    const at200 = shapeModels.wiper.getVertices(makeLayer('wiper', { wiperType: 'Line', wiperAngleDeg: 200 }), machine)
    const at20 = shapeModels.wiper.getVertices(makeLayer('wiper', { wiperType: 'Line', wiperAngleDeg: 20 }), machine)
    expect(at200.length).toBeGreaterThan(10)
    expect(at200).toEqual(at20)
  })
})

describe('normalizeLayer', () => {
  it('weist unbrauchbare Layer ab', () => {
    expect(normalizeLayer(null)).toBeNull()
    expect(normalizeLayer({})).toBeNull()
    expect(normalizeLayer({ id: 5 })).toBeNull()
  })

  it('uebernimmt alte Polyline-Punkte und repariert Grenzwerte', () => {
    const layer = normalizeLayer({
      id: 'alt',
      type: 'polyline',
      points: [
        { x: 1, y: 2 },
        { x: '3', y: 4 },
        { x: Number.NaN, y: 5 },
      ],
      width: -5,
      height: 0,
      connectionMethod: 'unbekannt',
    })
    expect(layer).not.toBeNull()
    expect(layer?.type).toBe('polyline')
    expect(layer?.shape.points).toEqual([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ])
    expect(layer?.width).toBe(100)
    expect(layer?.height).toBe(100)
    expect(layer?.connectionMethod).toBe('line')
  })

  it('faellt bei unbekanntem Formtyp auf einen Linienzug zurueck', () => {
    const layer = normalizeLayer({ id: 'x', type: 'gibt-es-nicht' })
    expect(layer?.type).toBe('polyline')
  })
})

describe('Werkzeugweg', () => {
  it('beschneidet Linien am Tischrand', () => {
    const clipped = clipPolyline(
      [
        { x: -400, y: 0 },
        { x: 400, y: 0 },
      ],
      250,
    )
    expect(clipped.length).toBeGreaterThanOrEqual(2)
    for (const point of clipped) {
      expect(Math.hypot(point.x, point.y)).toBeLessThanOrEqual(250 + 0.01)
    }
    // Anfang und Ende liegen auf dem Tischrand, nicht mehr bei +/-400 mm.
    expect(clipped[0].x).toBeCloseTo(-250, 3)
    expect(clipped[clipped.length - 1].x).toBeCloseTo(250, 3)
  })

  it('verbindet Layer und haelt alle Punkte im Tisch', () => {    const first = makeLayer('circle', {}, { id: 'a', x: -120, width: 120, height: 120 })
    const second = makeLayer('star', { points: 5 }, { id: 'b', x: 120, width: 120, height: 120, connectionMethod: 'perimeter' })
    const state = makeState(first, second)
    const toolpath = buildToolpath(state)
    expect(toolpath.segments.some((segment) => segment.kind === 'connector')).toBe(true)
    expectInsideTable(state)
  })

  it('ergaenzt Start- und Endpunkt', () => {
    const layer = makeLayer('polygon', { polygonSides: 5 })
    const state = makeState(layer)
    state.machine.startPoint = 'center'
    state.machine.endPoint = 'perimeter'
    const toolpath = buildToolpath(state)
    expect(toolpath.points[0]).toEqual({ x: 0, y: 0 })
    const last = toolpath.points[toolpath.points.length - 1]
    expect(Math.hypot(last.x, last.y)).toBeCloseTo(250, 5)
  })

  it('blendet unsichtbare Layer aus', () => {
    const visible = makeLayer('polygon', { polygonSides: 4 }, { id: 'sichtbar' })
    const hidden = makeLayer('star', { points: 6 }, { id: 'versteckt', visible: false })
    const toolpath = buildToolpath(makeState(visible, hidden))
    expect(toolpath.segments.every((segment) => segment.layerId !== 'versteckt')).toBe(true)
  })

  it('baut einen manuellen Linienzug und beschneidet ihn am Rand', () => {
    const layer = makeLayer(
      'polyline',
      {
        points: [
          { x: -300, y: 0 },
          { x: 0, y: 100 },
          { x: 300, y: 0 },
        ],
      },
      { width: 600, height: 600 },
    )
    const state = makeState(layer)
    const toolpath = buildToolpath(state)
    expect(toolpath.points.length).toBeGreaterThan(4)
    expect(toolpath.segments[0].kind).toBe('layer')
    expectInsideTable(state)
  })
})

describe('thrFileName', () => {
  it('ersetzt Umlaute und entfernt ungueltige Zeichen', () => {
    expect(thrFileName('Grüße Übung.thr')).toBe('gruesse-uebung.thr')
    expect(thrFileName('/Muster: Nr. 1')).toBe('muster-nr-1.thr')
    expect(thrFileName('  ')).toBe('muster.thr')
    expect(thrFileName('Kein-Endpunkt.')).toBe('kein-endpunkt.thr')
  })
})

describe('thr-Export', () => {
  it('schreibt Kopfzeilen und gueltige theta/rho-Paare', () => {
    const state = makeState(makeLayer('polygon', { polygonSides: 4 }))
    const result = buildThrExport(state)
    const lines = result.text.split('\n')
    expect(lines[0].startsWith('#')).toBe(true)
    expect(result.text).toContain('# Max radius (mm): 250')

    const data = lines.filter((line) => line && !line.startsWith('#'))
    expect(data.length).toBe(result.lineCount)
    expect(result.lineCount).toBeGreaterThan(10)
    for (const line of data) {
      const parts = line.split(' ')
      expect(parts).toHaveLength(2)
      expect(Number.isFinite(Number(parts[0]))).toBe(true)
      expect(Number(parts[1])).toBeGreaterThanOrEqual(0)
      expect(Number(parts[1])).toBeLessThanOrEqual(1)
    }
    expect(result.maxRho).toBeGreaterThan(0)
    expect(result.maxRho).toBeLessThanOrEqual(1 + 1e-9)
  })

  it('begrenzt rho ueber polarRhoMax', () => {
    const state = makeState(makeLayer('polygon', { polygonSides: 4 }))
    state.machine.polarRhoMax = 0.5
    const result = buildThrExport(state)
    expect(result.maxRho).toBeLessThanOrEqual(0.5 + 1e-9)
  })

  it('dreht den Weg bei Bedarf um', () => {
    const state = makeState(makeLayer('star', { points: 5 }))
    const forward = buildThrExport(state)
    state.export.reverse = true
    const backward = buildThrExport(state)
    const forwardLines = forward.text.split('\n').filter((line) => line && !line.startsWith('#'))
    const backwardLines = backward.text.split('\n').filter((line) => line && !line.startsWith('#'))
    expect(backwardLines).not.toEqual(forwardLines)
    // Der umgedrehte Weg startet am selben physischen Punkt, nur mit anderer
    // Theta-Akkumulation - rho muss deshalb uebereinstimmen.
    expect(backwardLines[0].split(' ')[1]).toBe(forwardLines[forwardLines.length - 1].split(' ')[1])
  })

  it('liefert bei leerem Studio einen leeren Export', () => {
    const result = buildThrExport(makeState())
    expect(result.text).toBe('')
    expect(result.lineCount).toBe(0)
  })
})

describe('Zustand', () => {
  it('startet mit der Spirale als erstem Layer', () => {
    const state = createDefaultState()
    expect(state.layers).toHaveLength(1)
    expect(state.layers[0].type).toBe('wiper')
    expect(state.layers[0].shape.wiperType).toBe('Spiral')
    expect(state.layers[0].shape.wiperSize).toBe(12.5)
  })

  it('normalisiert gespeicherte Zustaende und korrigiert Grenzwerte', () => {
    const state = normalizeStudioState({
      machine: { maxRadius: 300, polarRhoMax: 5, startPoint: 'perimeter', endPoint: 'quatsch' },
      export: { fileName: '', reverse: true },
      layers: [{ id: 'eins', type: 'polygon', shape: { polygonSides: 400 } }],
      activeId: 'fehlt',
    })
    expect(state).not.toBeNull()
    expect(state?.machine.maxRadius).toBe(300)
    expect(state?.machine.polarRhoMax).toBe(1)
    expect(state?.machine.startPoint).toBe('perimeter')
    expect(state?.machine.endPoint).toBe('none')
    expect(state?.export.fileName).toBe('sandtisch-muster')
    expect(state?.export.reverse).toBe(true)
    expect(state?.layers[0].shape.polygonSides).toBe(100)
    expect(state?.activeId).toBe('eins')
  })

  it('weist defekte Zustaende ab', () => {
    expect(normalizeStudioState(null)).toBeNull()
    expect(normalizeStudioState({ layers: 'keine Liste' })).toBeNull()
  })
})
