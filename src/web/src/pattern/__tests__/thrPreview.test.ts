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
  interpolateThrRange,
  nearestThrIndex,
  parseThr,
  parseThrIndexed,
  pointIndexForProgress,
  sampleThrIndexed,
  statusIndexOffset,
  thrIndexForStatus,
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

describe('parseThrIndexed', () => {
  it('merkt die Byte-Position nach jeder Punktzeile (CRLF, Kommentare, Umlaut)', () => {
    const lines = ['# Kommentar', '0 0', '1.57080 0.5', '# spätter', '3.14159 1', '']
    const text = lines.join('\r\n')
    const index = parseThrIndexed(text)
    const encoder = new TextEncoder()
    const bytesThrough = (count: number) => encoder.encode(lines.slice(0, count).join('\r\n') + (count < lines.length ? '\r\n' : '')).length

    expect(index.points).toHaveLength(3)
    expect(index.offsets[0]).toBe(bytesThrough(2))
    expect(index.offsets[1]).toBe(bytesThrough(3))
    expect(index.offsets[2]).toBe(bytesThrough(5))
    expect(index.totalBytes).toBe(encoder.encode(text).length)
  })

  it('zaehlt das Zeilenende der letzten Zeile nur, wenn es da ist', () => {
    const withoutNewline = parseThrIndexed('0 0\n1 0.5')
    const withNewline = parseThrIndexed('0 0\n1 0.5\n')
    expect(withoutNewline.totalBytes).toBeLessThan(withNewline.totalBytes)
    expect(withNewline.totalBytes - withoutNewline.totalBytes).toBe(1)
  })
})

describe('pointIndexForProgress', () => {
  it('rechnet den byte-basierten Fortschritt auf Punktzeilen um', () => {
    const index = parseThrIndexed(['0 0', '1 0.5', '2 1'].join('\n'))
    expect(pointIndexForProgress(index, 0)).toBe(0)
    expect(pointIndexForProgress(index, 1)).toBe(2)
    const halfway = (index.offsets[0] + index.offsets[1]) / 2
    expect(pointIndexForProgress(index, halfway / index.totalBytes)).toBeCloseTo(0.5, 5)
  })

  it('laeuft nicht vor, wenn die erste Zeile sehr lang ist', () => {
    // Der naive Ansatz `progress * punktzahl` wuerde hier schon beim ersten
    // Byte-Offset bei Punkt 1 liegen, obwohl die Firmware noch Zeile 1 liest.
    const index = parseThrIndexed(['0 0', '100000.00000 0.5', '200000.00000 1'].join('\n'))
    expect(pointIndexForProgress(index, index.offsets[0] / index.totalBytes)).toBe(0)
  })

  it('behaelt Start- und Endpunkt beim Ausduennen', () => {
    const index = parseThrIndexed(
      Array.from({ length: 100 }, (_, number) => `${number} ${number / 100}`).join('\n'),
    )
    const sampled = sampleThrIndexed(index, 10)
    expect(sampled.offsets).toHaveLength(sampled.points.length)
    expect(sampled.offsets[0]).toBe(index.offsets[0])
    expect(sampled.offsets[sampled.offsets.length - 1]).toBe(index.offsets[index.offsets.length - 1])
    expect(sampled.totalBytes).toBe(index.totalBytes)
  })
})

describe('interpolateThrRange', () => {
  it('legt Zwischenpunkte auf den Armbogen statt auf die Sehne', () => {
    const points = [
      { theta: 0, rho: 1 },
      { theta: Math.PI / 2, rho: 1 },
    ]
    const curve = interpolateThrRange(points, 0, 1, { maxAngle: Math.PI / 64 })
    expect(curve.length).toBeGreaterThan(16)
    // Alle Punkte liegen auf dem Kreis; eine Sehne wuerde in der Mitte
    // deutlich weiter innen liegen.
    for (const point of curve) {
      expect(Math.hypot(point.rho * Math.sin(point.theta), -point.rho * Math.cos(point.theta)))
        .toBeCloseTo(1, 5)
    }
  })

  it('endet exakt bei einem gebrochenen Index', () => {
    const points = [
      { theta: 0, rho: 0 },
      { theta: 1, rho: 1 },
    ]
    const curve = interpolateThrRange(points, 0, 0.5)
    expect(curve[0]).toEqual(points[0])
    expect(curve[curve.length - 1].theta).toBeCloseTo(0.5, 6)
    expect(curve[curve.length - 1].rho).toBeCloseTo(0.5, 6)
  })
})

describe('nearestThrIndex', () => {
  it('findet die Position trotz auf 2pi normiertem Statuswinkel', () => {
    const points = Array.from({ length: 10 }, (_, index) => ({ theta: index * 0.2, rho: 0.5 }))
    const wrapped = [...points, { theta: 2 * Math.PI + 0.4, rho: 0.5 }]
    // Beide Punkte liegen bei theta = 0,4; der Hint entscheidet ueber den Umlauf.
    expect(nearestThrIndex(wrapped, 0.4, 0.5, wrapped.length - 1)).toBe(wrapped.length - 1)
  })

  it('verwirft eine Position, die nicht zur Datei passt', () => {
    const points = [{ theta: 0, rho: 0.2 }]
    expect(nearestThrIndex(points, 0, 1, 0)).toBeNull()
  })

  it('trifft auch zwischen zwei gespeicherten Punkten den Pfad', () => {
    const points = Array.from({ length: 10 }, (_, index) => ({ theta: index * 0.2, rho: 0.5 }))
    // Die Meldung liegt genau bei Index 3,4 - nicht auf einem Sample.
    expect(thrIndexForStatus(points, 0.68, 0.5, 3)).toBeCloseTo(3.4, 1)
  })

  it('vergleicht kumulierte Dateiwinkel modulo 2pi', () => {
    const points = Array.from({ length: 40 }, (_, index) => ({ theta: index * 0.2, rho: 0.4 }))
    const wrapped = points[35].theta % (2 * Math.PI)
    expect(thrIndexForStatus(points, wrapped, 0.4, 35)).toBeCloseTo(35, 1)
  })
})

describe('statusIndexOffset', () => {
  const points = Array.from({ length: 20 }, (_, index) => ({ theta: index * 0.2, rho: 0.5 }))

  it('uebernimmt einen stabilen Versatz weich statt sprunghaft', () => {
    // Die Meldung liegt bei Index 5,5, der Byte-Fortschritt erst bei 5.
    const first = statusIndexOffset(points, 1.1, 0.5, 5, 0)
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(0.5)
    const second = statusIndexOffset(points, 1.1, 0.5, 5, first)
    expect(second).toBeGreaterThan(first)
    expect(second).toBeLessThan(0.6)
  })

  it('laesst einen alten Versatz abklingen, wenn die Meldung nicht passt', () => {
    expect(statusIndexOffset(points, 0, 1, 5, 0.6)).toBeCloseTo(0.3, 5)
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
