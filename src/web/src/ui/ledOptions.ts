// LED-Auswahllisten, Beschreibungen und Farbhilfen fuer den Editor.
//
// Quelle: src/firmware/FluidNC/src/Leds.cpp (Effekt- und Paletten-IDs)
//         src/firmware/FluidNC/src/Leds.h (Bedeutung der $LED/...-Werte)
//         docs/firmware/COMMANDS.md (Tabelle: Wirkung, Farbquelle, Speed- und
//         Intensity-Bedeutung je Effekt; Paletten-Tabellen)
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte
// Uebernommen: Reihenfolge und Namen der Effekte/Paletten der Firmware sowie
// die Paletten-Farbtabellen (16 Stuetzstellen je Palette).
// Angepasst: deutsche Beschriftungen, deutsche Kurzbeschreibung je Effekt und
// die Angabe, welche Regler und Farben der Effekt ueberhaupt benutzt - die
// Firmware wertet zum Beispiel `Intensity` nur bei bestimmten Effekten aus.

export interface LedOption {
  id: string
  label: string
}

/** Woher ein Effekt seine Farbe nimmt. */
export type LedColorSource = 'none' | 'color' | 'color2' | 'both' | 'palette' | 'builtin'

export interface LedEffect extends LedOption {
  /** Kurzbeschreibung: was der Effekt tut (aus der Firmware-Tabelle). */
  description: string
  /** Farbquelle: bestimmt, welche Farbwähler sichtbar sind. */
  colorSource: LedColorSource
  /**
   * Bedeutung des Tempo-Reglers, wenn sie vom blossen Animations-Tempo
   * abweicht (z. B. "Funkelrate"). `undefined` = normales Tempo.
   */
  speedHint?: string
  /**
   * Bezeichnung des zweiten Reglers (WLED-Intensity). `undefined` = der
   * Effekt wertet ihn nicht aus, dann entfaellt der Regler.
   */
  intensityLabel?: string
}

/** Effekte in der stabilen Reihenfolge der Firmware (IDs stehen in Leds.cpp). */
export const LED_EFFECTS: LedEffect[] = [
  { id: 'off', label: 'Aus', description: 'Alle LEDs dunkel', colorSource: 'none' },
  { id: 'static', label: 'Statisch', description: 'Dauerhaft gleiche Farbe', colorSource: 'color' },
  {
    id: 'rainbow',
    label: 'Regenbogen',
    description: 'Farbkreis um den Ring, dreht sich',
    colorSource: 'palette',
    intensityLabel: 'Regenbogen-Größe',
  },
  { id: 'breathe', label: 'Atmen', description: 'Farbe pulsiert hell und dunkel', colorSource: 'color' },
  {
    id: 'colorloop',
    label: 'Farbkreis',
    description: 'Ein Farbton wandert durchs Farbrad',
    colorSource: 'palette',
    intensityLabel: 'Sättigung',
  },
  {
    id: 'theater',
    label: 'Theater',
    description: 'Laufband mit dunkler Lücke',
    colorSource: 'color',
    intensityLabel: 'Lückengröße',
  },
  {
    id: 'scan',
    label: 'Scan',
    description: 'Kurzer Balken pendelt hin und her',
    colorSource: 'color',
    intensityLabel: 'Breite des Balkens',
  },
  {
    id: 'running',
    label: 'Lauflicht',
    description: 'Sinuswellen wandern um den Ring',
    colorSource: 'color',
    intensityLabel: 'Breite der Wellen',
  },
  {
    id: 'sine',
    label: 'Welle',
    description: 'Bänder aus einer Farbe driften hin',
    colorSource: 'color',
    intensityLabel: 'Anzahl Bänder',
  },
  {
    id: 'gradient',
    label: 'Verlauf',
    description: 'Weicher Übergang zwischen zwei Farben',
    colorSource: 'both',
    intensityLabel: 'Breite des Übergangs',
  },
  {
    id: 'sinelon',
    label: 'Pendel',
    description: 'Punkt mit Schweif, Farbe wandert',
    colorSource: 'palette',
    intensityLabel: 'Länge des Schweifs',
  },
  {
    id: 'twinkle',
    label: 'Funkeln',
    description: 'Zufällige Pixel leuchten auf und verblassen',
    colorSource: 'palette',
    speedHint: 'Funkelrate',
    intensityLabel: 'Anzahl Funken',
  },
  {
    id: 'sparkle',
    label: 'Glitzer',
    description: 'Dunkle Basis mit einem weißen Funken',
    colorSource: 'color',
    speedHint: 'Sprung des Funkens',
  },
  {
    id: 'fire',
    label: 'Feuer',
    description: 'Flammen wandern mit Glutpalette',
    colorSource: 'builtin',
    speedHint: 'Abkühlzeit der Flamme',
    intensityLabel: 'Funkelrate',
  },
  {
    id: 'candle',
    label: 'Kerze',
    description: 'Warmes Flackern der ganzen Fläche',
    colorSource: 'color',
    speedHint: 'Flickern',
    intensityLabel: 'Tiefe des Flackerns',
  },
  {
    id: 'meteor',
    label: 'Meteor',
    description: 'Komet mit auslaufendem Schweif',
    colorSource: 'color',
    speedHint: 'Länge des Schweifs',
    intensityLabel: 'Länge des Schweifs',
  },
  {
    id: 'bouncing',
    label: 'Springen',
    description: 'Kugeln hüpfen unter Schwerkraft',
    colorSource: 'color',
    speedHint: 'Schwerkraft',
    intensityLabel: 'Anzahl Kugeln',
  },
  {
    id: 'wipe',
    label: 'Wischen',
    description: 'Farbkeile wischen sich abwechselnd ab',
    colorSource: 'both',
    intensityLabel: 'Weichheit der Kante',
  },
  {
    id: 'dualscan',
    label: 'Doppel-Scan',
    description: 'Zwei Balken, einer je Farbe',
    colorSource: 'both',
    intensityLabel: 'Breite der Balken',
  },
  {
    id: 'juggle',
    label: 'Jonglieren',
    description: 'Mehrere farbige Punkte mit Schweif',
    colorSource: 'palette',
    speedHint: 'Länge des Schweifs',
    intensityLabel: 'Länge des Schweifs',
  },
  {
    id: 'multicomet',
    label: 'Kometen',
    description: 'Mehrere Kometen mit various Tempo',
    colorSource: 'palette',
    intensityLabel: 'Ausblenden der Schweife',
  },
  {
    id: 'glitter',
    label: 'Glitter',
    description: 'Regenbogen mit weißen Funken',
    colorSource: 'palette',
    intensityLabel: 'Anzahl Funken',
  },
  {
    id: 'dissolve',
    label: 'Auflösen',
    description: 'Pixel wechseln zwischen zwei Farben',
    colorSource: 'both',
    speedHint: 'Wiederholungs-Tempo',
    intensityLabel: 'Auflöse-Tempo',
  },
  {
    id: 'ripple',
    label: 'Wellen',
    description: 'Kreise wachsen aus zufälligen Zentren',
    colorSource: 'palette',
    intensityLabel: 'Anzahl Ringe',
  },
  {
    id: 'drip',
    label: 'Tropfen',
    description: 'Tropfen fallen und spritzen umher',
    colorSource: 'color',
    speedHint: 'Schwerkraft',
    intensityLabel: 'Anzahl Tropfen',
  },
  {
    id: 'lightning',
    label: 'Blitz',
    description: 'Zufällige Blitze über dunklem Grund',
    colorSource: 'builtin',
    speedHint: 'Abstand der Blitze',
    intensityLabel: 'Anzahl Blitze',
  },
  {
    id: 'fireworks',
    label: 'Feuerwerk',
    description: 'Farbige Ausbrüche verblassen',
    colorSource: 'palette',
    intensityLabel: 'Häufigkeit',
  },
  {
    id: 'plasma',
    label: 'Plasma',
    description: 'Überlagerte Wellen durchs Farbrad',
    colorSource: 'palette',
    intensityLabel: 'Helligkeit der Wellen',
  },
  {
    id: 'heartbeat',
    label: 'Herzschlag',
    description: 'Doppel-Puls wie ein Herzschlag',
    colorSource: 'color',
    intensityLabel: 'Kürze der Schläge',
  },
  { id: 'strobe', label: 'Stroboskop', description: 'Kurze Blitze über den ganzen Ring', colorSource: 'color' },
  { id: 'police', label: 'Polizei', description: 'Abwechselnd rot und blau je Hälfte', colorSource: 'builtin' },
  {
    id: 'chase',
    label: 'Verfolgung',
    description: 'Heller Punkt läuft über dunklem Grund',
    colorSource: 'both',
    intensityLabel: 'Länge des Blocks',
  },
  {
    id: 'railway',
    label: 'Eisenbahn',
    description: 'Zwei Farben wechseln sich versetzt ab',
    colorSource: 'both',
    intensityLabel: 'Übergangs-Weichheit',
  },
  { id: 'pacifica', label: 'Pacifica', description: 'Geschichtete Ozeanwellen mit Gischt', colorSource: 'builtin', intensityLabel: 'Winkel der Wellen' },
  { id: 'aurora', label: 'Polarlicht', description: 'Driftende grüne und violette Schleier', colorSource: 'builtin', intensityLabel: 'Anzahl Schleier' },
  { id: 'pride', label: 'Pride', description: 'Fließender Regenbogen mit Helligkeitswellen', colorSource: 'builtin' },
  {
    id: 'colorwaves',
    label: 'Farbwellen',
    description: 'Wie Pride, aber aus der aktiven Palette',
    colorSource: 'palette',
    intensityLabel: 'Farbspanne',
  },
  { id: 'bpm', label: 'BPM', description: 'Paletten-Sweep im Takt', colorSource: 'palette' },
  {
    id: 'ball',
    label: 'Kugel',
    description: 'Weicher Fleck folgt dem Sandball',
    colorSource: 'both',
  },
]

export interface LedPalette extends LedOption {
  /** 16 Farbstuellen (wie in der Firmware). */
  colors: string[]
}

/** Paletten der Firmware (Leds.cpp, `palOcean` usw.). */
export const LED_PALETTES: LedPalette[] = [
  {
    id: 'rainbow',
    label: 'Regenbogen',
    colors: [
      '#FF0000', '#FF7F00', '#FFFF00', '#00FF00',
      '#0000FF', '#4B0082', '#9400D3', '#FF0000',
      '#FF7F00', '#FFFF00', '#00FF00', '#0000FF',
      '#4B0082', '#9400D3', '#FF0000', '#FF7F00',
    ],
  },
  {
    id: 'ocean',
    label: 'Ozean',
    colors: [
      '#191970', '#00008B', '#191970', '#000080',
      '#00008B', '#0000CD', '#2E8B57', '#008080',
      '#5F9EA0', '#0000FF', '#008B8B', '#6495ED',
      '#7FFFD4', '#2E8B57', '#00FFFF', '#87CEFA',
    ],
  },
  {
    id: 'lava',
    label: 'Lava',
    colors: [
      '#000000', '#800000', '#000000', '#800000',
      '#8B0000', '#800000', '#8B0000', '#8B0000',
      '#8B0000', '#8B0000', '#FF0000', '#FFA500',
      '#FFFFFF', '#FFA500', '#FF0000', '#8B0000',
    ],
  },
  {
    id: 'forest',
    label: 'Wald',
    colors: [
      '#006400', '#006400', '#556B2F', '#006400',
      '#008000', '#228B22', '#6B8E23', '#008000',
      '#2E8B57', '#66CDAA', '#32CD32', '#9ACD32',
      '#90EE90', '#7CFC00', '#66CDAA', '#228B22',
    ],
  },
  {
    id: 'party',
    label: 'Party',
    colors: [
      '#5500AB', '#84007C', '#B5004B', '#E5001B',
      '#E81700', '#B84700', '#AB7700', '#ABAB00',
      '#AB5500', '#DD2200', '#F2000E', '#C2003E',
      '#8F0071', '#5F00A1', '#2F00D0', '#0700E9',
    ],
  },
  {
    id: 'cloud',
    label: 'Wolke',
    colors: [
      '#0000FF', '#00008B', '#00008B', '#00008B',
      '#00008B', '#00008B', '#00008B', '#00008B',
      '#0000FF', '#00008B', '#87CEEB', '#87CEEB',
      '#ADD8E6', '#FFFFFF', '#ADD8E6', '#87CEEB',
    ],
  },
  {
    id: 'heat',
    label: 'Glut',
    colors: [
      '#000000', '#330000', '#660000', '#990000',
      '#CC0000', '#FF0000', '#FF3300', '#FF6600',
      '#FF9900', '#FFCC00', '#FFFF00', '#FFFF33',
      '#FFFF66', '#FFFF99', '#FFFFCC', '#FFFFFF',
    ],
  },
  {
    id: 'sunset',
    label: 'Sonnenuntergang',
    colors: [
      '#00008B', '#4B0082', '#800080', '#C71585',
      '#FF1493', '#FF4500', '#FF8C00', '#FFD700',
      '#FFA500', '#FF4500', '#C71585', '#800080',
      '#4B0082', '#191970', '#00008B', '#000033',
    ],
  },
]

/** Effekt nach ID suchen (mit Fallback auf "Aus"). */
export function findEffect(id: string): LedEffect {
  return LED_EFFECTS.find((option) => option.id === id) ?? LED_EFFECTS[0]
}

/**
 * Auswahl fuer die Zustands-Hooks (`$LED/RunEffect`, `$LED/IdleEffect`).
 *
 * Quelle: original-source/dune-weaver/frontend/src/pages/LEDPage.tsx
 *         ("While Playing" / "When Idle"), src/firmware/FluidNC/src/Leds.h
 *         (`EFFECT_NONE` = kein Hook). `none` heisst hier: der manuelle Effekt
 *         bleibt in diesem Zustand maßgeblich.
 */
export const LED_HOOK_OPTIONS: LedOption[] = [
  { id: 'none', label: 'Kein Wechsel (manuell)' },
  ...LED_EFFECTS.map((effect) => ({ id: effect.id, label: effect.label })),
]

/** Anzeigename eines Hook-Werts; unbekannte IDs bleiben sichtbar. */
export function hookEffectLabel(id: string): string {
  return LED_HOOK_OPTIONS.find((option) => option.id === id)?.label ?? id
}

/**
 * Anzeigename eines Effekts.
 *
 * Kennt die App den Effekt nicht (z. B. eine neuere Firmware), wird die
 * Roh-ID gezeigt statt "Aus" - sonst wuerde ein laufender Effekt falsch
 * angezeigt.
 */
export function effectLabel(id: string): string {
  return LED_EFFECTS.find((option) => option.id === id)?.label ?? id
}

/** Palette nach ID suchen (mit Fallback auf Regenbogen). */
export function findPalette(id: string): LedPalette {
  return LED_PALETTES.find((option) => option.id === id) ?? LED_PALETTES[0]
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
