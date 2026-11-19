// Tests fuer das Sand-Relief und die Polar-Rechnung des Sandbetts.
//
// Warum: Die Furche muss exakt derselben Polar-Konvention folgen wie die
// Firmware, sonst laeuft die angezeigte Kugel spiegelverkehrt zum Tisch.
// Ausserdem darf das Hoehenfeld beim Pfluegen nur lokal veraendern und muss
// sich beim Musterwechsel vollstaendig einebnen lassen.

import { describe, expect, it } from 'vitest'
import { sampleThrPoints } from '../../pattern/thrPreview'
import {
  createSandField,
  plowFraction,
  plowSegment,
  renderSandField,
  resetSandField,
  sandPoint,
  stampBall,
  thrPointAt,
} from '../sandRender'
import { resetSandStyle, setSandStyle } from '../sandStyle'

describe('sandPoint', () => {
  it('legt theta = 0 nach oben (Firmware-Konvention)', () => {
    // Bettradius ist 45 % der Canvas-Breite: rho = 1 sitzt bei y = 0,05.
    const point = sandPoint(0, 1)
    expect(point.x).toBeCloseTo(0.5)
    expect(point.y).toBeCloseTo(0.05)
  })

  it('dreht im Uhrzeigersinn: theta = pi/2 zeigt nach rechts', () => {
    const point = sandPoint(Math.PI / 2, 1)
    expect(point.x).toBeCloseTo(0.95)
    expect(point.y).toBeCloseTo(0.5)
  })

  it('begrenzt rho auf 0..1', () => {
    expect(sandPoint(0, 5)).toEqual(sandPoint(0, 1))
    expect(sandPoint(1, -3)).toEqual(sandPoint(1, 0))
  })
})

describe('thrPointAt', () => {
  const points = [
    { theta: 0, rho: 0 },
    { theta: 2, rho: 1 },
  ]

  it('gibt die Endpunkte unveraendert zurueck', () => {
    expect(thrPointAt(points, 0)).toEqual(points[0])
    expect(thrPointAt(points, 1)).toEqual(points[1])
  })

  it('interpoliert zwischen zwei Punkten', () => {
    expect(thrPointAt(points, 0.5)).toEqual({ theta: 1, rho: 0.5 })
  })
})

describe('sampleThrPoints', () => {
  it('gibt kleine Listen unveraendert zurueck', () => {
    const points = [
      { theta: 0, rho: 0 },
      { theta: 1, rho: 0.5 },
    ]
    expect(sampleThrPoints(points, 10)).toBe(points)
  })

  it('behaelt Start- und Endpunkt beim Ausduennen', () => {
    const points = Array.from({ length: 100 }, (_, index) => ({ theta: index, rho: index / 100 }))
    const sampled = sampleThrPoints(points, 10)
    expect(sampled).toHaveLength(11)
    expect(sampled[0]).toEqual(points[0])
    expect(sampled[sampled.length - 1]).toEqual(points[points.length - 1])
  })
})

describe('Sand-Hoehenfeld', () => {
  it('startet eben', () => {
    const field = createSandField(16)
    expect(field.n).toBe(16)
    expect(Array.from(field.height).every((height) => height === 0.5)).toBe(true)
  })

  it('drueckt eine Furche ein und wirft daneben einen Wall auf', () => {
    const field = createSandField(48)
    // Zellmitte als Kugelposition, damit die Nachbarzellen exakt messbar sind.
    const center = 24.5 / 48
    stampBall(field, center, center, 0.05)

    // Mitte: deutlich tiefer als die Ebene.
    expect(field.height[24 * 48 + 24]).toBeLessThan(0.3)
    // Drei Zellen weiter: Wall ueber der Ebene.
    expect(field.height[24 * 48 + 27]).toBeGreaterThan(0.52)
    // Weit weg bleibt der Sand unberuehrt.
    expect(field.height[0]).toBe(0.5)
  })

  it('zieht beim Pfluegen eine zusammenhaengende Spur', () => {
    const field = createSandField(64)
    plowSegment(field, 0.25, 0.5, 0.75, 0.5, 0.04)

    // Mitte der Strecke ist eine Furche.
    expect(field.height[32 * 64 + 32]).toBeLessThan(0.35)
    // Der Wall liegt ober- und unterhalb der Linie.
    expect(field.height[35 * 64 + 32]).toBeGreaterThan(0.5)
    expect(field.height[28 * 64 + 32]).toBeGreaterThan(0.5)
  })

  it('saettigt den Wall nicht, wenn die Kugel lange auf einer Stelle bleibt', () => {
    const field = createSandField(48)
    const center = 24.5 / 48
    for (let index = 0; index < 120; index++) {
      stampBall(field, center, center, 0.05)
    }

    // Frueher wurde der Wall bei jedem Stempel addiert und lief gegen 1 -
    // bei langsamen Musterstellen entstand so ein hellgrauer Klecks.
    const maximum = Math.max(...field.height)
    expect(maximum).toBeGreaterThan(0.55)
    expect(maximum).toBeLessThan(0.7)
  })

  it('laesst den Wall ueber die Sand-Optik einstellen', () => {
    resetSandStyle()
    const center = 24.5 / 48
    const field = createSandField(48)
    stampBall(field, center, center, 0.05)
    const baseline = Math.max(...field.height)

    try {
      setSandStyle({ rimHeight: 0.16 })
      const taller = createSandField(48)
      stampBall(taller, center, center, 0.05)
      expect(Math.max(...taller.height)).toBeGreaterThan(baseline + 0.02)
    } finally {
      resetSandStyle()
    }
  })

  it('ebnet das Feld beim Zuruecksetzen wieder ein', () => {
    const field = createSandField(24)
    stampBall(field, 0.5, 0.5, 0.1)
    resetSandField(field)
    expect(Array.from(field.height).every((height) => height === 0.5)).toBe(true)
  })

  it('pfluegt eine Polarkurve bis zum Fortschritt', () => {
    const field = createSandField(64)
    const points = [
      { theta: 0, rho: 1 },
      { theta: Math.PI / 2, rho: 0.6 },
      { theta: Math.PI, rho: 0.3 },
    ]
    plowFraction(field, points, 0, 1, 0.04)
    // Die erste Haelfte hat eine Furche erzeugt, die zweite noch nicht.
    expect(field.height.some((height) => height < 0.4)).toBe(true)
  })

  it('rendert ein RGBA-Bild in der Feldgroesse', () => {
    const field = createSandField(20)
    stampBall(field, 0.5, 0.5, 0.1)
    const pixels = renderSandField(field)
    expect(pixels).toHaveLength(20 * 20 * 4)
    expect(pixels[3]).toBe(255)
    // Die Furche ist dunkler als eine unberuehrte Ecke.
    expect(pixels[(10 * 20 + 10) * 4]).toBeLessThan(pixels[0])
  })
})
