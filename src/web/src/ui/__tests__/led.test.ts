// Tests fuer den LED-Editor: Effektliste, Paletten und die Vorschau.
//
// Warum: Die App muss exakt die Effekte und Paletten anbieten, die die
// Firmware kennt - sonst wird ein Effekt abgelehnt (400) oder bleibt ohne
// Wirkung. Und die Vorschau darf nie NaN erzeugen, sonst bleibt der Ring
// schwarz.

import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { TableClient } from '../../api/TableClient'
import type { SandStatus } from '../../api/types'
import { LedEditor } from '../LedEditor'
import {
  LED_EFFECTS,
  LED_HOOK_OPTIONS,
  LED_PALETTES,
  effectLabel,
  findEffect,
  findPalette,
  hookEffectLabel,
  normalizeHex,
} from '../ledOptions'
import { effectSnapshot, hexToRgb, ledColor, ledColors, paletteSample } from '../ledPreview'

/** Effekt-IDs laut Firmware (src/firmware/FluidNC/src/Leds.h). */
const FIRMWARE_EFFECTS = [
  'off', 'static', 'rainbow', 'breathe', 'colorloop', 'theater', 'scan', 'running', 'sine',
  'gradient', 'sinelon', 'twinkle', 'sparkle', 'fire', 'candle', 'meteor', 'bouncing',
  'wipe', 'dualscan', 'juggle', 'multicomet', 'glitter', 'dissolve', 'ripple', 'drip',
  'lightning', 'fireworks', 'plasma', 'heartbeat', 'strobe', 'police', 'chase', 'railway',
  'pacifica', 'aurora', 'pride', 'colorwaves', 'bpm', 'ball',
]

/** Paletten-IDs laut Firmware. */
const FIRMWARE_PALETTES = ['rainbow', 'ocean', 'lava', 'forest', 'party', 'cloud', 'heat', 'sunset']

describe('LED-Optionen', () => {
  it('bietet genau die Effekte der Firmware', () => {
    expect(LED_EFFECTS.map((effect) => effect.id)).toEqual(FIRMWARE_EFFECTS)
  })

  it('bietet genau die Paletten der Firmware', () => {
    expect(LED_PALETTES.map((palette) => palette.id)).toEqual(FIRMWARE_PALETTES)
  })

  it('bietet fuer die Zustands-Hooks "none" und alle Effekte', () => {
    expect(LED_HOOK_OPTIONS[0]).toEqual({ id: 'none', label: 'Kein Wechsel (manuell)' })
    expect(LED_HOOK_OPTIONS.slice(1).map((option) => option.id)).toEqual(FIRMWARE_EFFECTS)
    expect(hookEffectLabel('none')).toBe('Kein Wechsel (manuell)')
    expect(hookEffectLabel('fire')).toBe('Feuer')
    expect(hookEffectLabel('unbekannt')).toBe('unbekannt')
  })

  it('beschreibt jeden Effekt und vergibt eindeutige IDs', () => {
    const ids = new Set<string>()
    for (const effect of LED_EFFECTS) {
      expect(effect.description.length).toBeGreaterThan(4)
      expect(ids.has(effect.id)).toBe(false)
      ids.add(effect.id)
    }
  })

  it('nutzt fuer jede Palette 16 gueltige Farben', () => {
    for (const palette of LED_PALETTES) {
      expect(palette.colors).toHaveLength(16)
      for (const color of palette.colors) {
        expect(color).toMatch(/^#[0-9A-F]{6}$/)
      }
    }
  })

  it('faellt fuer unbekannte IDs auf einen sicheren Wert zurueck', () => {
    expect(findEffect('gibt-es-nicht').id).toBe('off')
    expect(findPalette('gibt-es-nicht').id).toBe('rainbow')
  })

  it('zeigt bei unbekannten Effekten die Roh-ID statt "Aus"', () => {
    // Eine neuere Firmware kann Effekte kennen, die die App noch nicht hat.
    expect(effectLabel('neuer-effekt')).toBe('neuer-effekt')
    expect(effectLabel('rainbow')).toBe('Regenbogen')
  })

  it('normalisiert Hex-Farben', () => {
    expect(normalizeHex('#ffb060')).toBe('#FFB060')
    expect(normalizeHex('f60')).toBe('#FF6600')
    expect(normalizeHex('quatsch')).toBe('#FFD749')
  })

  it('kennzeichnet die Farbquelle der Effekte', () => {
    expect(findEffect('off').colorSource).toBe('none')
    expect(findEffect('static').colorSource).toBe('color')
    expect(findEffect('gradient').colorSource).toBe('both')
    expect(findEffect('rainbow').colorSource).toBe('palette')
  })
})

describe('LED-Vorschau', () => {
  const base = {
    effect: 'rainbow',
    palette: 'rainbow',
    color: '#FFB060',
    color2: '#0040FF',
    brightness: 255,
    speed: 128,
    intensity: 128,
    count: 30,
    time: 1.5,
  }

  it('liefert fuer jeden Effekt endliche Farben', () => {
    for (const effect of LED_EFFECTS) {
      for (let index = 0; index < 12; index++) {
        const color = ledColor({ ...base, effect: effect.id, time: index * 0.37 }, index)
        expect(Number.isFinite(color[0])).toBe(true)
        expect(Number.isFinite(color[1])).toBe(true)
        expect(Number.isFinite(color[2])).toBe(true)
        expect(color.every((part) => part >= 0 && part <= 255)).toBe(true)
      }
    }
  })

  it('zeichnet bei "Aus" nichts', () => {
    const colors = ledColors({ ...base, effect: 'off' })
    expect(colors).toHaveLength(30)
    expect(new Set(colors).size).toBe(1)
    expect(colors[0]).toBe('rgb(0, 0, 0)')
  })

  it('zeichnet bei "Statisch" ueberall dieselbe Farbe', () => {
    const colors = ledColors({ ...base, effect: 'static' })
    expect(new Set(colors).size).toBe(1)
    expect(colors[0]).toBe('rgb(255, 176, 96)')
  })

  it('rechnet die Master-Helligkeit ein', () => {
    const hell = ledColors({ ...base, effect: 'static', brightness: 255 })
    const dunkel = ledColors({ ...base, effect: 'static', brightness: 0 })
    expect(hell[0]).toBe('rgb(255, 176, 96)')
    expect(dunkel[0]).toBe('rgb(0, 0, 0)')
  })

  it('macht den Helligkeitsregler im Ring sichtbar', () => {
    // Der grosse Ring nutzt jetzt die eingestellte Helligkeit; nur die
    // kleinen Listenvorschauen bleiben immer hell.
    const kanaele = (farbe: string) => farbe.match(/\d+/g)?.map(Number) ?? []
    const leise = kanaele(ledColors({ ...base, effect: 'static', brightness: 40 })[0])
    const laut = kanaele(ledColors({ ...base, effect: 'static', brightness: 200 })[0])
    expect(laut[0]).toBeGreaterThan(leise[0])
    expect(laut[1]).toBeGreaterThan(leise[1])
    expect(laut[2]).toBeGreaterThan(leise[2])
  })

  it('nutzt bei "Regenbogen" mehrere Farben aus der Palette', () => {
    const colors = ledColors({ ...base, effect: 'rainbow' })
    expect(new Set(colors).size).toBeGreaterThan(5)
  })

  it('mischt bei "Verlauf" die beiden Farben', () => {
    const colors = ledColors({ ...base, effect: 'gradient' })
    const distinct = new Set(colors)
    expect(distinct.size).toBeGreaterThan(3)

    // Der Verlauf muss beide Farben enthalten: einmal warm (Rotanteil
    // dominiert), einmal kalt (Blauanteil dominiert).
    const channels = [...distinct].map((value) => value.match(/\d+/g)?.map(Number) ?? [0, 0, 0])
    expect(channels.some(([r, , b]) => r > b)).toBe(true)
    expect(channels.some(([r, , b]) => b > r)).toBe(true)
  })

  it('liefert aus jeder Palette endliche Farben', () => {
    for (const palette of LED_PALETTES) {
      const color = paletteSample(palette.id, 0.37)
      expect(color.every((part) => Number.isFinite(part) && part >= 0 && part <= 255)).toBe(true)
    }
  })

  it('liest Hex-Farben', () => {
    expect(hexToRgb('#FFD749')).toEqual([255, 215, 73])
    expect(hexToRgb('unbrauchbar')).toEqual([255, 215, 73])
  })

  it('erzeugt fuer jeden Effekt ein Standbild', () => {
    for (const effect of LED_EFFECTS) {
      const snapshot = effectSnapshot(effect, 'rainbow', 16)
      expect(snapshot).toHaveLength(16)
      expect(snapshot.every((value) => /^rgb\(\d+, \d+, \d+\)$/.test(value))).toBe(true)
    }
  })
})

describe('LED-Editor-Oberflaeche', () => {
  const client = {
    settings: async () => ({
      'LED/Effect': 'rainbow',
      'LED/Palette': 'ocean',
      'LED/RunEffect': 'none',
      'LED/IdleEffect': 'off',
      'LED/Brightness': '80',
    }),
    setLed: async () => 'ok',
  } as unknown as TableClient

  const status = {
    state: 'Idle',
    led: { effect: 'rainbow', active: 'off', brightness: 80, rgbw: false, override: 'idle' },
  } as unknown as SandStatus

  it('zeigt die Effektliste mit Live-Vorschau und den gewaehlten Effekt zuerst', () => {
    const html = renderToString(createElement(LedEditor, { client, status, onClose: () => {}, onChanged: () => {} }))
    expect(html).toContain('Feineinstellungen öffnen')
    expect(html).toContain('modal--wide')
    expect(html).toContain('led-library__list')
    expect(html).toContain('led-effect__preview')
    expect(html).toContain('>Regler<')
    expect(html).toContain('Regenbogen')
    expect(html.indexOf('led-effect--on')).toBeLessThan(html.indexOf('>Aus<'))
    // Keine Textinfos in der Vorschau, keine Toast-Meldungen, kein offenes
    // Feineinstellungs-Modal und keine Bedien-Anleitungen.
    expect(html).not.toContain('Aktuell')
    expect(html).not.toContain('übernommen')
    expect(html).not.toContain('LED-Feineinstellungen')
    expect(html).not.toContain('led-hook-card')
    expect(html).not.toContain('Antippten zum Ansehen')
    expect(html).not.toContain('led-details__group')
  })

  /** Editor mit einem anderen Start-Effekt rendern (SSR: Effekte wirken sofort). */
  function renderWithEffect(effectId: string): string {
    const withEffect = { ...status, led: { ...status.led, effect: effectId } } as SandStatus
    return renderToString(
      createElement(LedEditor, { client, status: withEffect, onClose: () => {}, onChanged: () => {} }),
    )
  }

  it('zeigt bei Einfarb-Effekten keinen Paletten-Tab, sondern den Farb-Button', () => {
    const html = renderWithEffect('static')
    expect(html).toContain('led-color-button')
    expect(html).toContain('Farbe wählen')
    expect(html).toContain('#FFB060')
    expect(html).not.toContain('>Paletten<')
    // Das Farb-Modal ist geschlossen, bis der Button angetippt wird.
    expect(html).not.toContain('type="color"')
  })

  it('zeigt den Paletten-Tab nur bei Effekten mit Palette', () => {
    const html = renderWithEffect('rainbow')
    expect(html).toContain('>Paletten<')
    expect(html).not.toContain('led-color-button')
  })
})
