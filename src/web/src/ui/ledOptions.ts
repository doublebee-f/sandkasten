// LED-Auswahllisten und Farbhilfen fuer den Editor.
//
// Quelle: src/firmware/FluidNC/src/Leds.cpp (Effekt- und Paletten-IDs)
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte (Vorschau-Paletten)
// Uebernommen: Reihenfolge und Namen der Effekte/Paletten der Firmware.
// Angepasst: deutsche Beschriftungen; die Vorschau nutzt unsere Akzentfarbe
// als Grundton, damit die Oberflaeche bei einer Akzentfarbe bleibt.

export interface LedOption {
  id: string
  label: string
}

/** Effekte in der stabilen Reihenfolge der Firmware (IDs stehen in Leds.cpp). */
export const LED_EFFECTS: LedOption[] = [
  { id: 'off', label: 'Aus' },
  { id: 'static', label: 'Statisch' },
  { id: 'rainbow', label: 'Regenbogen' },
  { id: 'breathe', label: 'Atmen' },
  { id: 'colorloop', label: 'Farbkreis' },
  { id: 'theater', label: 'Theater' },
  { id: 'scan', label: 'Scan' },
  { id: 'running', label: 'Lauflicht' },
  { id: 'sine', label: 'Welle' },
  { id: 'gradient', label: 'Verlauf' },
  { id: 'sinelon', label: 'Pendel' },
  { id: 'twinkle', label: 'Funkeln' },
  { id: 'sparkle', label: 'Glitzer' },
  { id: 'fire', label: 'Feuer' },
  { id: 'candle', label: 'Kerze' },
  { id: 'meteor', label: 'Meteor' },
  { id: 'bouncing', label: 'Springen' },
  { id: 'wipe', label: 'Wischen' },
  { id: 'dualscan', label: 'Doppel-Scan' },
  { id: 'juggle', label: 'Jonglieren' },
  { id: 'multicomet', label: 'Kometen' },
  { id: 'glitter', label: 'Glitter' },
  { id: 'dissolve', label: 'Auflösen' },
  { id: 'ripple', label: 'Wellen' },
  { id: 'drip', label: 'Tropfen' },
  { id: 'lightning', label: 'Blitz' },
  { id: 'fireworks', label: 'Feuerwerk' },
  { id: 'plasma', label: 'Plasma' },
  { id: 'heartbeat', label: 'Herzschlag' },
  { id: 'strobe', label: 'Stroboskop' },
  { id: 'police', label: 'Polizei' },
  { id: 'chase', label: 'Verfolgung' },
  { id: 'railway', label: 'Eisenbahn' },
  { id: 'pacifica', label: 'Pacifica' },
  { id: 'aurora', label: 'Polarlicht' },
  { id: 'pride', label: 'Pride' },
  { id: 'colorwaves', label: 'Farbwellen' },
  { id: 'bpm', label: 'BPM' },
  { id: 'ball', label: 'Kugel' },
]

/** Paletten der Firmware (Leds.cpp, `ledPalettes`). */
export const LED_PALETTES: LedOption[] = [
  { id: 'rainbow', label: 'Regenbogen' },
  { id: 'ocean', label: 'Ozean' },
  { id: 'lava', label: 'Lava' },
  { id: 'forest', label: 'Wald' },
  { id: 'party', label: 'Party' },
  { id: 'cloud', label: 'Wolke' },
  { id: 'heat', label: 'Glut' },
  { id: 'sunset', label: 'Sonnenuntergang' },
]

/** Vorschaufarben je Palette (nur fuer die Oberflaeche, nicht Firmware-Daten). */
const PALETTE_COLORS: Record<string, string[]> = {
  rainbow: ['#FF5B42', '#FFD749', '#30D158', '#64D2FF', '#BF5AF2'],
  ocean: ['#00C7BE', '#64D2FF', '#0A84FF', '#5E5CE6'],
  lava: ['#FF375F', '#FF9F0A', '#FFD60A', '#FF453A'],
  forest: ['#30D158', '#00C7BE', '#A3E635', '#65A30D'],
  party: ['#FF2D55', '#AF52DE', '#5856D6', '#5E5CE6'],
  cloud: ['#F2F2F7', '#C7C7CC', '#8E8E93', '#636366'],
  heat: ['#FFD60A', '#FF9F0A', '#FF453A', '#FF375F'],
  sunset: ['#FF9F0A', '#FF375F', '#BF5AF2', '#5E5CE6'],
}

const FALLBACK_COLORS = ['#FFD749', '#FFB060', '#FF5B42', '#802C62']

export function paletteColors(palette: string): string[] {
  return PALETTE_COLORS[palette] ?? FALLBACK_COLORS
}

/**
 * Farbe auf `RRGGBB` normalisieren (die Firmware erwartet Hex ohne `#`).
 * Ungueltige Eingaben fallen auf `fallback` zurueck.
 */
export function normalizeHex(value: string, fallback = '#FFD749'): string {
  const raw = value.trim().replace(/^#/, '')
  const expanded = raw.length === 3 ? raw.split('').map((part) => part + part).join('') : raw
  return /^[0-9a-fA-F]{6}$/.test(expanded) ? `#${expanded.toUpperCase()}` : fallback
}
