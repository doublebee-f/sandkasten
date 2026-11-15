// Tests fuer die portierte Geometrie und den .thr-Export.
//
// Zweck: Die Uebernahme aus Sandify ist nur dann etwas wert, wenn die
// Rechnung wirklich stimmt. Die Tests pruefen die Eigenschaften, die fuer den
// Tisch kritisch sind (Winkeldefinition, Theta-Akkumulation, rho-Normierung).

import { describe, expect, it } from 'vitest'
import { subsample, toThetaRho } from '../geometry'
import { exportThetaRho } from '../thetaRho'
import { spiralVertices } from '../shapes/wiperSpiral'

describe('subsample', () => {
  it('teilt eine Strecke in gleiche Segmente und behaelt den Endpunkt', () => {
    const points = subsample(
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
      0.25,
    )

    expect(points.length).toBe(5)
    expect(points[0]).toEqual({ x: 0, y: 0 })
    expect(points[4].x).toBeCloseTo(1, 10)
    expect(points[1].x).toBeCloseTo(0.25, 10)
  })

  it('erzeugt bei identischen Punkten keine Endlosmenge', () => {
    const points = subsample(
      [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ],
      0.5,
    )
    expect(points.length).toBeGreaterThanOrEqual(1)
  })
})

describe('toThetaRho', () => {
  it('nutzt atan2(x, y): theta=0 zeigt nach oben', () => {
    const [point] = toThetaRho([{ x: 0, y: 1 }], 1, 1)
    expect(point.theta).toBeCloseTo(0, 10)
    expect(point.rho).toBeCloseTo(1, 10)
  })

  it('dreht im Uhrzeigersinn (positive x-Richtung = +90 Grad)', () => {
    const [point] = toThetaRho([{ x: 1, y: 0 }], 1, 1)
    expect(point.theta).toBeCloseTo(Math.PI / 2, 10)
  })

  it('normiert rho auf den Tischradius', () => {
    const points = toThetaRho([{ x: 0.5, y: 0 }], 1, 1)
    expect(points[0].rho).toBeCloseTo(0.5, 10)
  })

  it('begrenzt rho auf rhoMax', () => {
    const points = toThetaRho([{ x: 2, y: 0 }], 1, 1)
    expect(points[0].rho).toBe(1)
  })

  it('akkumuliert theta ueber mehrere Umdrehungen (kein Ruecksprung)', () => {
    // 16 Punkte auf einem Kreis = eine volle Umdrehung.
    const circle = Array.from({ length: 17 }, (_, i) => {
      const angle = (i / 16) * 2 * Math.PI
      // Zurueckrechnen in kartesisch passend zu atan2(x, y).
      return { x: Math.sin(angle), y: Math.cos(angle) }
    })

    const points = toThetaRho(circle, 1, 1)

    // Monoton steigendes theta, am Ende ca. 2*pi (nicht 0).
    for (let i = 1; i < points.length; i++) {
      expect(points[i].theta).toBeGreaterThan(points[i - 1].theta)
    }
    expect(points[points.length - 1].theta).toBeCloseTo(2 * Math.PI, 6)
    // Alle Punkte liegen auf dem Rand.
    for (const point of points) {
      expect(point.rho).toBeCloseTo(1, 10)
    }
  })

  it('setzt theta an der Vor-Ebene fort', () => {
    const points = toThetaRho([{ x: 0, y: 1 }], 1, 1, 5, 0)
    expect(points[0].theta).toBeCloseTo(5, 10)
  })
})

describe('exportThetaRho', () => {
  it('schreibt Kommentarkopf und eine Koordinate pro Zeile', () => {
    const result = exportThetaRho({
      layers: [
        [
          { x: 0, y: 1 },
          { x: 1, y: 0 },
        ],
      ],
      maxRadius: 1,
      name: 'test',
    })

    const lines = result.text.trimEnd().split('\n')
    const commentLines = lines.filter((line) => line.startsWith('#'))
    const dataLines = lines.filter((line) => !line.startsWith('#'))

    expect(commentLines[0]).toContain('test')
    expect(dataLines.length).toBe(result.points.length)
    // 5 Nachkommastellen, zwei Zahlen, getrennt durch ein Leerzeichen.
    for (const line of dataLines) {
      expect(line).toMatch(/^-?\d+\.\d{5} \d+\.\d{5}$/)
    }
  })

  it('zaehlt Umdrehungen aus dem akkumulierten theta', () => {
    const circle = Array.from({ length: 65 }, (_, i) => {
      const angle = (i / 64) * 2 * Math.PI
      return { x: Math.sin(angle), y: Math.cos(angle) }
    })

    const result = exportThetaRho({ layers: [circle], maxRadius: 1 })
    expect(result.revolutions).toBeCloseTo(1, 4)
    expect(result.maxRho).toBeCloseTo(1, 5)
  })
})

describe('spiralVertices', () => {
  it('waechst monoton nach aussen und endet am Rand', () => {
    const vertices = spiralVertices({ rhoPerTurn: 0.05 })

    expect(vertices.length).toBeGreaterThan(100)
    expect(vertices.length).toBeLessThan(20_000)

    let previous = 0
    for (const vertex of vertices) {
      const radius = Math.hypot(vertex.x, vertex.y)
      expect(radius).toBeGreaterThanOrEqual(previous - 1e-12)
      previous = radius
    }

    expect(previous).toBeGreaterThanOrEqual(0.99)
    expect(previous).toBeLessThanOrEqual(1.0 + 1e-9)
  })

  it('verweigert einen Zuwachs von 0 (sonst Endlosschleife)', () => {
    expect(() => spiralVertices({ rhoPerTurn: 0 })).toThrow()
  })
})
