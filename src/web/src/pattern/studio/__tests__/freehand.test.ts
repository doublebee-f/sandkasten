// Freihand-Zeichnen im Musterstudio (Eigenentwicklung).
//
// Eine Pointerbewegung liefert sehr viele Zwischenpunkte. Die Tests sichern,
// dass die Punktspur geglaettet wird und gezeichnete Punkte unveraendert in
// der Formgeometrie ankommen.

import { describe, expect, it } from 'vitest'
import { appendDrawPoint, DRAW_MIN_DISTANCE } from '../freehand'
import { transformedPoints } from '../pipeline'
import { shapeModels } from '../registry'
import { createLayer } from '../state'
import type { MachineSettings } from '../types'

const machine: MachineSettings = {
  maxRadius: 250,
  polarRhoMax: 1,
  startPoint: 'none',
  endPoint: 'none',
}

describe('appendDrawPoint', () => {
  it('verwirft Punkte unterhalb des Mindestabstands', () => {
    const start = [{ x: 0, y: 0 }]
    expect(appendDrawPoint(start, { x: 0.5, y: 0 })).toBe(start)
    expect(appendDrawPoint(start, { x: DRAW_MIN_DISTANCE, y: 0 })).toEqual([
      { x: 0, y: 0 },
      { x: DRAW_MIN_DISTANCE, y: 0 },
    ])
  })

  it('behaelt die Reihenfolge einer gezogenen Linie', () => {
    let points: Array<{ x: number; y: number }> = []
    for (const point of [{ x: 0, y: 0 }, { x: 2, y: 1 }, { x: 4, y: 1 }, { x: 4.5, y: 1 }]) {
      points = appendDrawPoint(points, point)
    }
    expect(points).toEqual([{ x: 0, y: 0 }, { x: 2, y: 1 }, { x: 4, y: 1 }])
  })
})

describe('Freihand-Form', () => {
  it('legt gezeichnete Punkte exakt in Tischkoordinaten ab', () => {
    const layer = createLayer('freehand', 'Zeichnung')
    layer.shape = shapeModels.freehand.normalizeState({
      points: [{ x: -12, y: 30 }, { x: 8, y: 42 }],
    })
    expect(transformedPoints(layer, machine)).toEqual([
      { x: -12, y: 30 },
      { x: 8, y: 42 },
    ])
  })

  it('normalisiert unbrauchbare Punkte wie der manuelle Linienzug', () => {
    expect(
      shapeModels.freehand.normalizeState({
        points: [{ x: '3', y: 4 }, { x: Number.NaN, y: 5 }, null],
      }),
    ).toEqual({ points: [{ x: 3, y: 4 }] })
  })
})
