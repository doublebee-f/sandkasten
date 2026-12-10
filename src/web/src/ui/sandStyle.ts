// Einstellungen fuer die Optik des Sandbettes.
//
// Quelle der uebernommenen Werte: original-source/sand.html, Klasse
// `SisyphusBallLoader` (Abschnitt „5. MAGNETKUGEL-FURCHE“, ca. Zeile 1000-1147)
// aus dem Repository `sand.html`: Farbrampe, Wallform und Rueckfederung.
// Eigenentwicklung ist der Store selbst: Die Werte waren ursprünglich fest im
// Relief-Renderer verdrahtet. Beim Testen sehr langsamer Musterabschnitte hat
// sich gezeigt, dass vor allem Wallhoehe und Kugelradius den Eindruck stark
// beeinflussen. Die Werte liegen deshalb zentral und koennen im Dialog in den
// Einstellungen ueber Regler und Presets angepasst werden.
//
// Die Einstellungen bleiben im Browser (localStorage), nicht auf dem ESP32:
// Sie betreffen nur die Anzeige, nicht die Bewegung des Tisches. Der Store
// bleibt bewusst flach; neue Werte wirken automatisch auf Live-Bett und
// statische Vorschauen, sofern sie im gemeinsamen Renderer gelesen werden.
//
// Die Presets bündeln nur bereits vorhandene Werte - es gibt keinen zweiten
// versteckten Zustand. Wer ein Preset anpasst, sieht danach "kein Preset" aktiv.

/** Farbabstimmung der Sandflaeche. */
export type SandPalette = 'warm' | 'neutral' | 'hell' | 'dunkel'
/** Profil des aufgeworfenen Walls quer zur Spur. */
export type SandRimProfile = 'sinus' | 'flach' | 'spitz'
/** Darstellung der Kugel in Live-Bett und statischer Vorschau. */
export type SandBallStyle = 'metall' | 'flach' | 'aus'
/** Qualitaet der schrittweisen Verkleinerung statischer Bilder. */
export type SandSmoothingQuality = 'low' | 'medium' | 'high'

/** Alle einstellbaren Werte der Sand-Optik. */
export interface SandStyle {
  /** Tiefe der Furche relativ zur ebenen Sandflaeche (0.5 - target). */
  grooveDepth: number
  /** Wie stark eine einzelne Kugelstelle in den Sand greift (0..1). */
  grooveStrength: number
  /** Hoehe des aufgeworfenen Walls ueber der Ebene. */
  rimHeight: number
  /** Aeusserer Radius des Walls im Verhaeltnis zum Kugelradius. */
  rimWidth: number
  /** Kugel-/Furchenradius als Faktor des Standardwerts. */
  ballRadius: number
  /** Verstaerkung der Relief-Schattierung. */
  contrast: number
  /** Gemeldete und aus der Datei abgeleitete Kugelposition einblenden. */
  showPosition: boolean
  /**
   * Live-Sandbett mit hoher Feldauflösung zeichnen (wie die statische
   * Vorschau). Kostet deutlich mehr Rechenzeit pro Frame - nur bewusst
   * einschalten, auf schwachen Geraeten kann die Animation ruckeln.
   */
  highResolution: boolean

  // --- Stil, Farbe und Licht -------------------------------------------------
  /** Farbpalette; `warm` entspricht dem bisherigen sand.html-Look. */
  palette: SandPalette
  /** Farbsättigung: 1 = unverändert, kleiner = blasser, größer = kräftiger. */
  colorGain: number
  /** Tonwertkurve: <1 hebt Tiefen, >1 zeichnet dunkle Furchen stärker. */
  toneGamma: number
  /** Stärke des statischen Sandkorns; 0 = glatte Fläche. */
  grainStrength: number
  /** Lichtrichtung in Grad; 315° entspricht dem bisherigen Licht oben links. */
  lightAngle: number
  /** Randabdunklung der runden Sandfläche; 0 = flache Fläche. */
  vignetteStrength: number

  // --- Furche, Wall und Kugel ----------------------------------------------
  /** Furchenrand-Anstieg (0 = harte Kante, 0.3 = sehr weicher Rand). */
  grooveEdge: number
  /** separate Stärke des Walls, unabhängig von der Furchengeschwindigkeit. */
  rimStrength: number
  /** Form des Walls quer zur Spur. */
  rimProfile: SandRimProfile
  /** Kugelzeichnung; `aus` entfernt den Marker komplett. */
  ballStyle: SandBallStyle
  /** Stärke des Kontaktschattens unter der Kugel. */
  ballShadow: number

  // --- Ansichtsspezifische Feineinstellungen -------------------------------
  /** Linienbreite des laufenden Sandbetts. */
  liveLineFactor: number
  /** Zeitkonstante des weichen Kugel-Nachlaufs in Sekunden. */
  followTau: number
  /** Rückfederung alter Spuren (opt-in; 0 = Furche bleibt dauerhaft). */
  relaxation: number
  /** Linienbreite statischer Vorschauen und des SD-PNGs. */
  previewLineFactor: number
  /** Überabtastung statischer Vorschauen. */
  previewSupersample: number
  /** Obergrenze der Feldkantenlange statischer Vorschauen. */
  previewFieldMax: number
  /** Qualität der Herunterskalierung auf die Zielgröße. */
  smoothingQuality: SandSmoothingQuality
}

/** Nur die Zahlenwerte haben Regler; Schalter und Auswahlen sind getrennt. */
export type BooleanSandStyleKey = 'showPosition' | 'highResolution'
export type EnumSandStyleKey = 'palette' | 'rimProfile' | 'ballStyle' | 'smoothingQuality'
export type NumericSandStyleKey = Exclude<
  keyof SandStyle,
  BooleanSandStyleKey | EnumSandStyleKey
>

/** Werkseinstellung: entspricht dem bisherigen Aussehen. */
export const DEFAULT_SAND_STYLE: SandStyle = {
  grooveDepth: 0.42, // 0.5 - 0.08 (frueher GROOVE_TARGET)
  grooveStrength: 0.65,
  rimHeight: 0.085,
  rimWidth: 1.85,
  ballRadius: 1,
  contrast: 1.6,
  showPosition: false,
  highResolution: false,
  palette: 'warm',
  colorGain: 1,
  toneGamma: 1,
  grainStrength: 0.14,
  lightAngle: 315,
  vignetteStrength: 0.22,
  grooveEdge: 0.15,
  rimStrength: 0.65,
  rimProfile: 'sinus',
  ballStyle: 'metall',
  ballShadow: 0.5,
  liveLineFactor: 1,
  followTau: 0.06,
  relaxation: 0,
  previewLineFactor: 1,
  previewSupersample: 2,
  previewFieldMax: 1024,
  smoothingQuality: 'high',
}

/** Gueltige Bereiche und Schritte fuer die Regler in der Oberflaeche. */
export const SAND_STYLE_RANGES: Record<NumericSandStyleKey, { min: number; max: number; step: number }> = {
  grooveDepth: { min: 0.25, max: 0.48, step: 0.01 },
  grooveStrength: { min: 0.1, max: 1, step: 0.05 },
  rimHeight: { min: 0.02, max: 0.2, step: 0.005 },
  rimWidth: { min: 1.2, max: 3, step: 0.05 },
  ballRadius: { min: 0.6, max: 2, step: 0.05 },
  contrast: { min: 0.6, max: 2.6, step: 0.1 },
  colorGain: { min: 0.5, max: 1.5, step: 0.05 },
  toneGamma: { min: 0.5, max: 2, step: 0.05 },
  grainStrength: { min: 0, max: 0.3, step: 0.01 },
  lightAngle: { min: 0, max: 360, step: 5 },
  vignetteStrength: { min: 0, max: 0.5, step: 0.01 },
  grooveEdge: { min: 0, max: 0.3, step: 0.01 },
  rimStrength: { min: 0.1, max: 1, step: 0.05 },
  ballShadow: { min: 0, max: 0.8, step: 0.05 },
  liveLineFactor: { min: 0.5, max: 2, step: 0.05 },
  followTau: { min: 0.02, max: 0.3, step: 0.01 },
  relaxation: { min: 0, max: 0.02, step: 0.001 },
  previewLineFactor: { min: 0.5, max: 2, step: 0.05 },
  previewSupersample: { min: 1, max: 3, step: 1 },
  previewFieldMax: { min: 512, max: 1536, step: 256 },
}

/** Schnellwahl fuer die Stilrichtung; jeder Eintrag ist ein Wertebundel. */
export interface SandPreset {
  id: string
  label: string
  hint: string
  patch: Partial<SandStyle>
}

export const SAND_PRESETS: SandPreset[] = [
  {
    id: 'warm',
    label: 'Warm',
    hint: 'Der bisherige Sandton mit weichem Relief.',
    patch: {
      palette: 'warm',
      colorGain: 1,
      toneGamma: 1,
      grainStrength: 0.14,
      lightAngle: 315,
      vignetteStrength: 0.22,
      contrast: 1.6,
      grooveDepth: 0.42,
      grooveEdge: 0.15,
      rimHeight: 0.085,
      rimWidth: 1.85,
      rimProfile: 'sinus',
      ballRadius: 1,
      ballStyle: 'metall',
      ballShadow: 0.5,
    },
  },
  {
    id: 'neutral',
    label: 'Neutral',
    hint: 'Grauer Quarz, ruhiger Kontrast, weniger Vignette.',
    patch: {
      palette: 'neutral',
      colorGain: 1.1,
      toneGamma: 0.9,
      grainStrength: 0.06,
      lightAngle: 315,
      vignetteStrength: 0.12,
      contrast: 1.35,
      grooveDepth: 0.4,
      grooveEdge: 0.12,
      rimHeight: 0.07,
      rimWidth: 1.8,
      rimProfile: 'flach',
      ballRadius: 0.95,
      ballStyle: 'flach',
      ballShadow: 0.35,
    },
  },
  {
    id: 'kontrast',
    label: 'Kontrastreich',
    hint: 'Tiefe Furchen, hoher Wall und kräftige Schatten.',
    patch: {
      palette: 'dunkel',
      colorGain: 1.25,
      toneGamma: 1.4,
      grainStrength: 0.1,
      lightAngle: 315,
      vignetteStrength: 0.34,
      contrast: 2.2,
      grooveDepth: 0.46,
      grooveEdge: 0.08,
      rimHeight: 0.14,
      rimWidth: 2.1,
      rimProfile: 'spitz',
      ballRadius: 1.1,
      ballStyle: 'metall',
      ballShadow: 0.65,
    },
  },
  {
    id: 'feinsand',
    label: 'Feinsand',
    hint: 'Helles Korn, feine Linien und starke Überabtastung.',
    patch: {
      palette: 'hell',
      colorGain: 0.9,
      toneGamma: 0.8,
      grainStrength: 0.22,
      lightAngle: 315,
      vignetteStrength: 0.1,
      contrast: 1.4,
      grooveDepth: 0.38,
      grooveEdge: 0.18,
      rimHeight: 0.06,
      rimWidth: 1.55,
      rimProfile: 'sinus',
      ballRadius: 0.85,
      ballStyle: 'aus',
      ballShadow: 0.25,
      previewLineFactor: 0.8,
      previewSupersample: 3,
    },
  },
]

const STORAGE_KEY = 'sandtisch.sand-style.v1'

type Listener = () => void
const listeners = new Set<Listener>()

const clamp = (value: unknown, key: NumericSandStyleKey): number => {
  const range = SAND_STYLE_RANGES[key]
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return DEFAULT_SAND_STYLE[key]
  return Math.max(range.min, Math.min(range.max, parsed))
}

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback

function normalize(value: Partial<SandStyle> | null | undefined): SandStyle {
  return {
    grooveDepth: clamp(value?.grooveDepth, 'grooveDepth'),
    grooveStrength: clamp(value?.grooveStrength, 'grooveStrength'),
    rimHeight: clamp(value?.rimHeight, 'rimHeight'),
    rimWidth: clamp(value?.rimWidth, 'rimWidth'),
    ballRadius: clamp(value?.ballRadius, 'ballRadius'),
    contrast: clamp(value?.contrast, 'contrast'),
    showPosition: value?.showPosition === true,
    highResolution: value?.highResolution === true,
    palette: oneOf(value?.palette, ['warm', 'neutral', 'hell', 'dunkel'] as const, 'warm'),
    colorGain: clamp(value?.colorGain, 'colorGain'),
    toneGamma: clamp(value?.toneGamma, 'toneGamma'),
    grainStrength: clamp(value?.grainStrength, 'grainStrength'),
    lightAngle: clamp(value?.lightAngle, 'lightAngle'),
    vignetteStrength: clamp(value?.vignetteStrength, 'vignetteStrength'),
    grooveEdge: clamp(value?.grooveEdge, 'grooveEdge'),
    rimStrength: clamp(value?.rimStrength, 'rimStrength'),
    rimProfile: oneOf(value?.rimProfile, ['sinus', 'flach', 'spitz'] as const, 'sinus'),
    ballStyle: oneOf(value?.ballStyle, ['metall', 'flach', 'aus'] as const, 'metall'),
    ballShadow: clamp(value?.ballShadow, 'ballShadow'),
    liveLineFactor: clamp(value?.liveLineFactor, 'liveLineFactor'),
    followTau: clamp(value?.followTau, 'followTau'),
    relaxation: clamp(value?.relaxation, 'relaxation'),
    previewLineFactor: clamp(value?.previewLineFactor, 'previewLineFactor'),
    previewSupersample: clamp(value?.previewSupersample, 'previewSupersample'),
    previewFieldMax: clamp(value?.previewFieldMax, 'previewFieldMax'),
    smoothingQuality: oneOf(value?.smoothingQuality, ['low', 'medium', 'high'] as const, 'high'),
  }
}

function load(): SandStyle {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_SAND_STYLE }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SAND_STYLE }
    // Alte Datensätze haben weniger Felder; normalize() ergänzt die Defaults.
    return normalize(JSON.parse(raw) as Partial<SandStyle>)
  } catch {
    // Ungueltige oder nicht lesbare Daten: lieber die Werkseinstellung nehmen.
    return { ...DEFAULT_SAND_STYLE }
  }
}

let current: SandStyle = load()

/** Aktuell gueltige Sand-Optik (auch aus dem Renderer ohne React lesbar). */
export function getSandStyle(): SandStyle {
  return current
}

/** Werte aendern, im Browser merken und alle Ansichten benachrichtigen. */
export function setSandStyle(patch: Partial<SandStyle>): void {
  current = normalize({ ...current, ...patch })
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
    } catch {
      // Privater Modus oder voller Speicher: die Werte gelten dann nur bis zum
      // Neuladen, die App bleibt aber benutzbar.
    }
  }
  for (const listener of listeners) listener()
}

/** Werkseinstellung wiederherstellen. */
export function resetSandStyle(): void {
  setSandStyle(DEFAULT_SAND_STYLE)
}

/** Preset anwenden (nur die Werte des Bundels ändern sich). */
export function applySandPreset(id: string): void {
  const preset = SAND_PRESETS.find((entry) => entry.id === id)
  if (preset) setSandStyle(preset.patch)
}

/** ID des aktiven Presets oder `null`, wenn einzelne Werte abweichen. */
export function activeSandPreset(): string | null {
  return (
    SAND_PRESETS.find((preset) =>
      (Object.keys(preset.patch) as Array<keyof SandStyle>).every(
        (key) => preset.patch[key] === current[key],
      ),
    )?.id ?? null
  )
}

/** Aenderungen abonnieren (React-Hook und Canvas-Ansichten). */
export function subscribeSandStyle(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
