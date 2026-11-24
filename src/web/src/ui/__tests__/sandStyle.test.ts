// Tests fuer den zentralen Sand-Stil (Eigenentwicklung, siehe `sandStyle.ts`).
//
// Der Store liegt im Browser und wird von mehreren Ansichten gleichzeitig
// gelesen. Deshalb muessen Defaults, Grenzen, Presets und das Laden alter
// Datensaetze stimmen - sonst zeigt die Kachel ploetzlich eine andere Sandfarbe
// als das Live-Bett.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SandPalette, SandRimProfile, SandStyle } from '../sandStyle'

/** Kleiner localStorage-Ersatz; `raw()` macht den geschriebenen Wert pruefbar. */
function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, String(value))
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
    clear: () => data.clear(),
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    get length() {
      return data.size
    },
    raw: () => Object.fromEntries(data),
  }
}

/**
 * Jeder Test bekommt einen frischen Store. Das Modul liest localStorage naemlich
 * beim Import, deshalb ist `resetModules()` hier wichtig.
 */
async function fresh(initial: Record<string, string> = {}) {
  vi.resetModules()
  const store = fakeStorage(initial)
  vi.stubGlobal('localStorage', store)
  const style = await import('../sandStyle')
  return { style, store }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('Sand-Stil', () => {
  it('startet mit dem unveraenderten Aussehen und dem Warm-Preset', async () => {
    const { style } = await fresh()

    expect(style.getSandStyle()).toEqual(style.DEFAULT_SAND_STYLE)
    expect(style.activeSandPreset()).toBe('warm')
  })

  it('begrenzt Zahlenwerte und ersetzt ungueltige Auswahlen', async () => {
    const { style } = await fresh()

    style.setSandStyle({
      grooveDepth: 99,
      rimHeight: -1,
      palette: 'gold' as SandPalette,
      rimProfile: 'eckig' as SandRimProfile,
      showPosition: 1 as unknown as boolean,
    })

    expect(style.getSandStyle().grooveDepth).toBe(style.SAND_STYLE_RANGES.grooveDepth.max)
    expect(style.getSandStyle().rimHeight).toBe(style.SAND_STYLE_RANGES.rimHeight.min)
    expect(style.getSandStyle().palette).toBe('warm')
    expect(style.getSandStyle().rimProfile).toBe('sinus')
    expect(style.getSandStyle().showPosition).toBe(false)
  })

  it('ignoriert unbekannte Schluessel alter oder fremder Datensaetze', async () => {
    const { style } = await fresh()

    style.setSandStyle({ unbekannt: 42 } as Partial<SandStyle>)

    expect(style.getSandStyle()).toEqual(style.DEFAULT_SAND_STYLE)
  })

  it('speichert Aenderungen im Browser', async () => {
    const { style, store } = await fresh()

    style.setSandStyle({ palette: 'hell', lightAngle: 90 })

    const saved = JSON.parse(store.raw()['sandtisch.sand-style.v1'] as string)
    expect(saved.palette).toBe('hell')
    expect(saved.lightAngle).toBe(90)
  })

  it('ergaenzt fehlende Felder alter Datensaetze mit Defaults', async () => {
    const old = JSON.stringify({ grooveDepth: 0.3, palette: 'dunkel', showPosition: true })
    const { style } = await fresh({ 'sandtisch.sand-style.v1': old })

    expect(style.getSandStyle().grooveDepth).toBe(0.3)
    expect(style.getSandStyle().palette).toBe('dunkel')
    expect(style.getSandStyle().showPosition).toBe(true)
    expect(style.getSandStyle().ballStyle).toBe(style.DEFAULT_SAND_STYLE.ballStyle)
  })

  it('faellt bei ungueltigem JSON auf die Werkseinstellung zurueck', async () => {
    const { style } = await fresh({ 'sandtisch.sand-style.v1': '{kein json' })

    expect(style.getSandStyle()).toEqual(style.DEFAULT_SAND_STYLE)
  })

  it('wendet Presets an und erkennt einzelne Aenderungen', async () => {
    const { style } = await fresh()

    style.applySandPreset('neutral')
    expect(style.activeSandPreset()).toBe('neutral')
    expect(style.getSandStyle().palette).toBe('neutral')

    style.setSandStyle({ colorGain: 1.4 })
    expect(style.activeSandPreset()).toBeNull()

    style.applySandPreset('gibt-es-nicht')
    expect(style.activeSandPreset()).toBeNull()

    style.resetSandStyle()
    expect(style.activeSandPreset()).toBe('warm')
  })

  it('benachrichtigt Abonnenten nur solange sie angemeldet sind', async () => {
    const { style } = await fresh()
    let changes = 0
    const unsubscribe = style.subscribeSandStyle(() => {
      changes += 1
    })

    style.setSandStyle({ contrast: 2 })
    unsubscribe()
    style.setSandStyle({ contrast: 1.8 })

    expect(changes).toBe(1)
  })
})
