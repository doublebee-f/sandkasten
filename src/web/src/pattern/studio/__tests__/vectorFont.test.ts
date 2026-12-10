// Tests fuer die eigene Single-Stroke-Vektorschrift im Musterstudio.
//
// Wichtig ist hier vor allem, dass aus Eingabetext endliche, reproduzierbare
// Punkte werden: Der `.thr`-Export darf keinen NaN enthalten, und Vorschau/
// Export muessen bei gleichem Text identisch bleiben.

import { describe, expect, it } from 'vitest'
import { createLayer } from '../state'
import { transformedPoints } from '../pipeline'
import { MAX_TEXT_LENGTH, textVertices } from '../shapes/vectorFont'
import { shapeModels, shapeTypeOrder } from '../registry'
import type { MachineSettings } from '../types'

const machine: MachineSettings = {
  maxRadius: 250,
  polarRhoMax: 1,
  startPoint: 'none',
  endPoint: 'none',
}

describe('textVertices', () => {
  it('erzeugt aus "Test" eine endliche, zusammenhängende Linie', () => {
    const points = textVertices('Test', 60, 5)
    expect(points.length).toBeGreaterThan(20)
    for (const point of points) {
      expect(Number.isFinite(point.x)).toBe(true)
      expect(Number.isFinite(point.y)).toBe(true)
    }
    expect(points[0]).toEqual(points[points.length - 1])
  })

  it('ist bei gleichem Text deterministisch', () => {
    expect(textVertices('Test 123', 60, 5)).toEqual(textVertices('Test 123', 60, 5))
  })

  it('zentriert den Text um den Tischmittelpunkt', () => {
    const points = textVertices('Test', 60, 5)
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    expect(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2)).toBeLessThan(1)
    expect(Math.abs((Math.min(...ys) + Math.max(...ys)) / 2)).toBeLessThan(1)
  })

  it('ueberspringt Leerzeichen und begrenzt die Textlaenge', () => {
    expect(textVertices('   ', 60, 5)).toEqual([])
    const long = 'A'.repeat(MAX_TEXT_LENGTH + 20)
    expect(textVertices(long, 60, 5)).toEqual(textVertices('A'.repeat(MAX_TEXT_LENGTH), 60, 5))
  })
})

describe('Text-Form im Studio', () => {
  it('ist im Formverzeichnis und liefert Tischpunkte', () => {
    expect(shapeTypeOrder).toContain('text')
    const layer = createLayer('text', 'Test')
    layer.shape = shapeModels.text.normalizeState({ text: 'Test', textSize: 60, textSpacing: 5 })
    const points = transformedPoints(layer, machine)
    expect(points.length).toBeGreaterThan(20)
    expect(points[0]).toEqual(points[points.length - 1])
  })

  it('normalisiert ungueltige Werte auf sinnvolle Startwerte', () => {
    const state = shapeModels.text.normalizeState({ text: 7, textSize: Number.NaN, textSpacing: -4 })
    expect(state.text).toBe('Test')
    expect(state.textSize).toBe(60)
    expect(state.textSpacing).toBe(0)
  })
})
