// Tests fuer das Sand-Relief und die Polar-Rechnung des Sandbetts.
//
// Warum: Die Furche muss exakt derselben Polar-Konvention folgen wie die
// Firmware, sonst laeuft die angezeigte Kugel spiegelverkehrt zum Tisch.
// Ausserdem darf das Hoehenfeld beim Pfluegen nur lokal veraendern und muss
// sich beim Musterwechsel vollstaendig einebnen lassen.

import { afterEach, describe, expect, it } from 'vitest'
import { sampleThrPoints } from '../../pattern/thrPreview'
import {
  ballPixelRadius,
  createSandField,
  drawPositionDebug,
  drawSteelBall,
  fieldResolution,
  livePlowRadius,
  plowFraction,
  plowSegment,
  previewFieldResolution,
  previewPlowRadius,
  relaxSandField,
  renderSandField,
  resetSandField,
  sandPoint,
  stampBall,
  thrPointAt,
} from '../sandRender'
import { resetSandStyle, setSandStyle } from '../sandStyle'

// Jeder Test soll mit der Werkseinstellung starten, auch wenn er den Stil
// zwischendurch aendert (Presets und Regler sind ein gemeinsamer Store).
afterEach(() => resetSandStyle())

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

  it('wirft den Wall seitlich zur Bewegung auf, nicht davor', () => {
    const field = createSandField(64)
    // Kugel laeuft von links nach rechts auf y = 0,5.
    plowSegment(field, 0.4, 0.5, 0.6, 0.5, 0.03)

    // Seitlich der Spur liegt Sand ueber der Ebene ...
    expect(field.height[35 * 64 + 32]).toBeGreaterThan(0.5)
    expect(field.height[28 * 64 + 32]).toBeGreaterThan(0.5)
    // ... vor dem Streckenende und hinter dem Streckenanfang bleibt es eben.
    expect(field.height[32 * 64 + 50]).toBe(0.5)
    expect(field.height[32 * 64 + 14]).toBe(0.5)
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

  it('nutzt die warme Sandpalette aus sand.html statt Neutralgrau', () => {
    const pixels = renderSandField(createSandField(20))
    // Unberuehrte Ebene: rot > gruen > blau und deutlich sandfarben.
    expect(pixels[0]).toBeGreaterThan(pixels[1])
    expect(pixels[1]).toBeGreaterThan(pixels[2])
    expect(pixels[0]).toBeGreaterThan(150)
    expect(pixels[2]).toBeLessThan(180)
  })
})

describe('drawPositionDebug', () => {
  /** Minimaler Canvas-Ersatz: zeichnet nur, was fuer den Test zaehlt. */
  function fakeContext() {
    const calls: string[] = []
    const ctx = {
      save: () => calls.push('save'),
      restore: () => calls.push('restore'),
      beginPath: () => undefined,
      arc: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      stroke: () => calls.push('stroke'),
      fillRect: () => calls.push('fillRect'),
      fillText: (text: string) => calls.push(`text:${text}`),
      measureText: (text: string) => ({ width: text.length * 8 }),
      setLineDash: () => undefined,
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
    }
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
  }

  it('beschriftet gemeldete und abgeleitete Position', () => {
    const { ctx, calls } = fakeContext()
    drawPositionDebug(ctx, 200, { x: 0.4, y: 0.5 }, { x: 0.5, y: 0.5 })
    expect(calls).toContain('text:Status θ/ρ')
    expect(calls).toContain('text:Datei')
    expect(calls.filter((call) => call === 'stroke').length).toBeGreaterThan(2)
  })

  it('zeichnet nichts ohne Positionen', () => {
    const { ctx, calls } = fakeContext()
    drawPositionDebug(ctx, 200, null, null)
    expect(calls).toEqual([])
  })
})

describe('Supersampling der statischen Vorschau', () => {
  it('rechnet das Hoehenfeld mit doppelter Zielkante', () => {
    expect(previewFieldResolution(512)).toBe(1024)
    expect(previewFieldResolution(40)).toBe(80)
    expect(previewFieldResolution(100000)).toBe(1024) // Speicher-Deckel
  })

  it('macht die Linien deutlich duenner als die alten Mindestradien', () => {
    resetSandStyle()
    const radius = previewPlowRadius(1024)
    expect(radius).toBeCloseTo(0.006)
    expect(radius).toBeLessThan(0.028)
    // Mindestens 1,6 Zellen, damit die Stempel keine Luecken hinterlassen.
    expect(radius * 1024).toBeGreaterThanOrEqual(1.6)
  })

  it('bietet dem Live-Bett dieselbe Aufloesung nur auf Wunsch an', () => {
    resetSandStyle()
    expect(fieldResolution(600)).toBe(220) // Standard: flüssige Frames
    expect(fieldResolution(600, true)).toBe(previewFieldResolution(600))
    expect(livePlowRadius(220)).toBeGreaterThan(livePlowRadius(1024, true))
  })

  it('haelt zwei eng benachbarte Spuren im feinen Feld getrennt', () => {
    resetSandStyle()
    const n = 1024
    const field = createSandField(n)
    const radius = previewPlowRadius(n)
    // Zwei waagerechte Linien mit 16 Zellen Abstand (ca. 0,0156 normiert).
    const upper = 512.5 / n
    const lower = 528.5 / n
    plowSegment(field, 0.2, upper, 0.8, upper, radius)
    plowSegment(field, 0.2, lower, 0.8, lower, radius)

    // Beide Furchen sind dunkel ...
    expect(field.height[512 * n + 512]).toBeLessThan(0.35)
    expect(field.height[528 * n + 528]).toBeLessThan(0.35)
    // ... dazwischen liegt Sand (beim alten Radius 0.028 waere es eine Furche).
    expect(field.height[520 * n + 520]).toBeGreaterThan(0.5)
  })

  it('laesst Ueberabtastung und Feldmaximum einstellen', () => {
    resetSandStyle()
    expect(previewFieldResolution(500)).toBe(1000)

    setSandStyle({ previewSupersample: 1 })
    expect(previewFieldResolution(500)).toBe(500)

    setSandStyle({ previewSupersample: 3, previewFieldMax: 512 })
    expect(previewFieldResolution(500)).toBe(512)
  })

  it('skaliert Linienbreiten von Live-Bett und Vorschau getrennt', () => {
    resetSandStyle()
    const preview = previewPlowRadius(1024)
    const live = livePlowRadius(220)

    setSandStyle({ previewLineFactor: 2, liveLineFactor: 0.5 })

    expect(previewPlowRadius(1024)).toBeCloseTo(preview * 2)
    expect(livePlowRadius(220)).toBeCloseTo(live * 0.5)
  })
})

describe('Feineinstellungen des Sand-Stils', () => {
  it('laesst die Staerke des Sandkorns einstellen', () => {
    expect(Array.from(createSandField(24).grain).some((value) => value !== 0)).toBe(true)

    setSandStyle({ grainStrength: 0 })
    expect(Array.from(createSandField(24).grain).every((value) => value === 0)).toBe(true)
  })

  it('aendert die Sandfarbe ueber die Palette', () => {
    setSandStyle({ grainStrength: 0 })
    const warm = renderSandField(createSandField(16))
    setSandStyle({ grainStrength: 0, palette: 'neutral' })
    const neutral = renderSandField(createSandField(16))

    expect(Array.from(warm.slice(0, 3))).not.toEqual(Array.from(neutral.slice(0, 3)))
  })

  it('wendet Farbsaettigung und Tonwertkurve auf das Bild an', () => {
    const spread = (pixels: Uint8ClampedArray): number =>
      Math.max(pixels[0], pixels[1], pixels[2]) - Math.min(pixels[0], pixels[1], pixels[2])

    setSandStyle({ grainStrength: 0, colorGain: 0.5 })
    const pale = renderSandField(createSandField(16))
    setSandStyle({ grainStrength: 0, colorGain: 1.5 })
    const rich = renderSandField(createSandField(16))
    expect(spread(rich)).toBeGreaterThan(spread(pale))

    setSandStyle({ grainStrength: 0, toneGamma: 1 })
    const normal = renderSandField(createSandField(16))
    setSandStyle({ grainStrength: 0, toneGamma: 0.6 })
    const lifted = renderSandField(createSandField(16))
    expect(lifted[0]).toBeGreaterThan(normal[0])
  })

  it('wandert die Relief-Schattierung mit der Lichtrichtung', () => {
    const shadeAt = (angle: number): number => {
      setSandStyle({ grainStrength: 0, lightAngle: angle })
      const field = createSandField(16)
      // Eine einzelne Vertiefung: bei Licht von oben links liegt sie im Schatten.
      field.height[4 * 16 + 4] = 0.2
      return renderSandField(field)[(4 * 16 + 4) * 4]
    }

    expect(shadeAt(315)).toBeLessThan(shadeAt(135))
  })

  it('aendert Furchenrand und Wallprofil die Form der Spur', () => {
    const center = 24.5 / 48
    const heightAt = (patch: Parameters<typeof setSandStyle>[0]): number => {
      setSandStyle(patch)
      const field = createSandField(48)
      stampBall(field, center, center, 0.05)
      return field.height[24 * 48 + 26]
    }

    expect(heightAt({ grooveEdge: 0.3 })).toBeGreaterThan(heightAt({ grooveEdge: 0 }))

    const rimHeight = (profile: 'sinus' | 'spitz'): number => {
      setSandStyle({ rimProfile: profile })
      const field = createSandField(48)
      stampBall(field, center, center, 0.05)
      return field.height[24 * 48 + 28]
    }
    expect(rimHeight('sinus')).toBeGreaterThan(rimHeight('spitz'))
  })

  it('loest den Wall unabhaengig von der Furchenstaerke ein', () => {
    const center = 24.5 / 48
    const heightAt = (rimStrength: number): number => {
      setSandStyle({ rimStrength })
      const field = createSandField(48)
      stampBall(field, center, center, 0.05)
      return field.height[24 * 48 + 28]
    }

    expect(heightAt(1)).toBeGreaterThan(heightAt(0.1))
  })

  it('laesst alte Furchen nur mit eingeschalteter Rueckfederung verblassen', () => {
    setSandStyle({ relaxation: 0 })
    const field = createSandField(32)
    stampBall(field, 16.5 / 32, 16.5 / 32, 0.06)
    const before = field.height[16 * 32 + 16]

    expect(relaxSandField(field, 1)).toBe(false)
    setSandStyle({ relaxation: 0.02 })
    expect(relaxSandField(field, 1)).toBe(true)

    const after = field.height[16 * 32 + 16]
    expect(after).toBeGreaterThan(before)
    expect(after).toBeLessThan(0.5)
  })
})

describe('Kugel-Darstellung', () => {
  /** Minimaler Canvas-Ersatz: zeichnet nur, was fuer den Stil entscheidend ist. */
  function fakeBallContext() {
    const calls: string[] = []
    const ctx = {
      beginPath: () => undefined,
      ellipse: () => calls.push('ellipse'),
      arc: () => calls.push('arc'),
      fill: () => calls.push('fill'),
      stroke: () => calls.push('stroke'),
      createRadialGradient: () => {
        calls.push('gradient')
        return { addColorStop: () => undefined }
      },
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
    }
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
  }

  it('folgt der gewaehlten Kugelgroesse und Zeichenart', () => {
    const radius = ballPixelRadius(1000)
    setSandStyle({ ballRadius: 2 })
    expect(ballPixelRadius(1000)).toBeCloseTo(radius * 2)
    resetSandStyle()

    const off = fakeBallContext()
    setSandStyle({ ballStyle: 'aus' })
    drawSteelBall(off.ctx, 50, 50, 10)
    expect(off.calls).toEqual([])

    const flat = fakeBallContext()
    setSandStyle({ ballStyle: 'flach' })
    drawSteelBall(flat.ctx, 50, 50, 10)
    expect(flat.calls).not.toContain('gradient')
    expect(flat.calls).toContain('stroke')

    const metal = fakeBallContext()
    resetSandStyle()
    drawSteelBall(metal.ctx, 50, 50, 10)
    expect(metal.calls).toContain('gradient')
    expect(metal.calls).toContain('ellipse')
  })
})
