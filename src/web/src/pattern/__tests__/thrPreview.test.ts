// Tests fuer die Muster-Vorschau (`.thr` -> SVG-Pfad).
//
// Warum: Die Mini-Vorschaubilder in der Playlist sollen genau das zeigen,
// was der Tisch spaeter zieht. Ein Fehler in der Polar-Rechnung macht aus
// jedem Muster ein unerkennbares Kratzbild - das faellt sonst nur auf dem
// Tisch auf, nicht in der App.

import { describe, expect, it } from 'vitest'
import {
  cartesianToPolarPoints,
  cartesianToSvgPath,
  parseThr,
  thrToSvgPath,
  THUMB_CENTER,
  THUMB_RADIUS,
} from '../thrPreview'

/** Punkte eines SVG-Pfads ("M10 20 L30 40") als Zahlenpaare. */
function pathPoints(path: string): Array<[number, number]> {
  return path
    .replace(/^M/, '')
    .split(' L')
    .map((part) => part.split(' ').map(Number) as [number, number])
}

describe('parseThr', () => {
  it('liest theta/rho-Paare und ignoriert Kommentare', () => {
    const text = ['# Kommentar', '', '0.00000 0.00000', '1.57080 0.50000', '# noch mehr', '3.14159 1.00000'].join('\n')
    const points = parseThr(text)
    expect(points).toHaveLength(3)
    expect(points[0]).toEqual({ theta: 0, rho: 0 })
    expect(points[1].theta).toBeCloseTo(1.5708, 5)
    expect(points[2].rho).toBeCloseTo(1, 5)
  })

  it('verwirft unbrauchbare Zeilen', () => {
    const points = parseThr('kaputt\n1.0\n2.0 0.5\ntext 0.2\n')
    expect(points).toHaveLength(1)
    expect(points[0]).toEqual({ theta: 2, rho: 0.5 })
  })

  it('liefert fuer eine leere Datei keine Punkte', () => {
    expect(parseThr('')).toEqual([])
    expect(parseThr('# nur ein Kommentar\n')).toEqual([])
  })
})

describe('thrToSvgPath', () => {
  it('legt den Mittelpunkt in die Mitte der Vorschau', () => {
    const path = thrToSvgPath([{ theta: 0, rho: 0 }])
    const points = pathPoints(path)
    expect(points).toHaveLength(1)
    expect(points[0][0]).toBeCloseTo(THUMB_CENTER, 1)
    expect(points[0][1]).toBeCloseTo(THUMB_CENTER, 1)
  })

  it('zeichnet theta = 0 nach oben (Firmware-Konvention)', () => {
    const path = thrToSvgPath([{ theta: 0, rho: 1 }])
    const points = pathPoints(path)
    expect(points[0][0]).toBeCloseTo(THUMB_CENTER, 1)
    expect(points[0][1]).toBeCloseTo(THUMB_CENTER - THUMB_RADIUS, 1)
  })

  it('haelt alle Punkte innerhalb der Scheibe', () => {
    const points = Array.from({ length: 200 }, (_, index) => ({
      theta: (index / 200) * Math.PI * 4,
      rho: (index % 7) / 7,
    }))
    const path = thrToSvgPath(points)
    for (const [x, y] of pathPoints(path)) {
      expect(Math.hypot(x - THUMB_CENTER, y - THUMB_CENTER)).toBeLessThanOrEqual(THUMB_RADIUS + 0.2)
    }
  })

  it('begrenzt die Punktzahl', () => {
    const points = Array.from({ length: 5000 }, (_, index) => ({ theta: index * 0.01, rho: 0.5 }))
    const path = thrToSvgPath(points, { maxPoints: 100 })
    expect(pathPoints(path).length).toBeLessThanOrEqual(120)
  })
})

describe('cartesianToPolarPoints', () => {
  it('haelt theta ueber die +-pi-Grenze hinaus kumuliert', () => {
    // Ein Kreis rueckwaerts: reines atan2 wuerde bei -pi/pi um 2pi springen
    // und das Live-Sandbett beim Interpolieren quer durch die Mitte ziehen.
    const circle = Array.from({ length: 12 }, (_, index) => {
      const angle = Math.PI + (index / 11) * 2 * Math.PI
      return { x: Math.cos(angle), y: Math.sin(angle) }
    })

    const points = cartesianToPolarPoints(circle, 1)

    for (let index = 1; index < points.length; index++) {
      expect(Math.abs(points[index].theta - points[index - 1].theta)).toBeLessThan(Math.PI)
    }
    expect(Math.abs(points[points.length - 1].theta - points[0].theta)).toBeGreaterThan(6)
  })

  it('entspricht der Winkelkonvention des exports', () => {
    // Die Punkte, die das Studio direkt nach dem Upload in den Cache schreibt,
    // muessen dieselbe Form ergeben wie die spaeter von der SD gelesene Datei.
    const vertices = Array.from({ length: 40 }, (_, index) => {
      const angle = index * 0.4
      const radius = 10 + index * 2
      // Firmware-Konvention: theta = atan2(x, y), theta = 0 zeigt nach oben.
      return { x: radius * Math.sin(angle), y: radius * Math.cos(angle) }
    })
    const points = cartesianToPolarPoints(vertices, 100)

    for (let index = 1; index < points.length; index++) {
      expect(points[index].theta).toBeGreaterThan(points[index - 1].theta)
      expect(points[index].rho).toBeGreaterThan(points[index - 1].rho)
    }
  })
})

describe('cartesianToSvgPath', () => {
  it('bildet Tischkoordinaten auf dieselbe Scheibe ab wie die Polarform', () => {
    const maxRadius = 250
    const cartesian = cartesianToSvgPath([{ x: 100, y: 0 }], maxRadius)
    const polar = thrToSvgPath([{ theta: Math.atan2(100, 0), rho: 100 / maxRadius }])

    const a = pathPoints(cartesian)[0]
    const b = pathPoints(polar)[0]
    expect(a[0]).toBeCloseTo(b[0], 1)
    expect(a[1]).toBeCloseTo(b[1], 1)
  })

  it('zeichnet nach oben gespiegelt (Tisch-Y waechst nach oben)', () => {
    const points = pathPoints(cartesianToSvgPath([{ x: 0, y: 250 }], 250))
    expect(points[0][1]).toBeCloseTo(THUMB_CENTER - THUMB_RADIUS, 1)
  })

  it('liefert fuer leere Eingaben keinen Pfad', () => {
    expect(cartesianToSvgPath([], 250)).toBe('')
    expect(cartesianToSvgPath([{ x: 1, y: 1 }], 0)).toBe('')
  })
})
