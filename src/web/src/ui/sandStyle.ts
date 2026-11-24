// Einstellungen fuer die Optik des Sandbettes.
//
// Eigenentwicklung (keine Portierung): Die Werte waren bisher fest im
// Relief-Renderer verdrahtet. Beim Testen sehr langsamer Musterabschnitte hat
// sich gezeigt, dass vor allem Wallhoehe und Kugelradius den Eindruck stark
// beeinflussen. Die Werte liegen deshalb jetzt zentral und koennen in der
// Steuerung ueber Regler angepasst werden.
//
// Die Einstellungen bleiben im Browser (localStorage), nicht auf dem ESP32:
// Sie betreffen nur die Anzeige, nicht die Bewegung des Tisches.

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
}

/** Nur die Zahlenwerte haben Regler; die beiden Schalter sind Toggles. */
export type NumericSandStyleKey = Exclude<keyof SandStyle, 'showPosition' | 'highResolution'>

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
}

/** Gueltige Bereiche und Schritte fuer die Regler in der Oberflaeche. */
export const SAND_STYLE_RANGES: Record<NumericSandStyleKey, { min: number; max: number; step: number }> = {
  grooveDepth: { min: 0.25, max: 0.48, step: 0.01 },
  grooveStrength: { min: 0.1, max: 1, step: 0.05 },
  rimHeight: { min: 0.02, max: 0.2, step: 0.005 },
  rimWidth: { min: 1.2, max: 3, step: 0.05 },
  ballRadius: { min: 0.6, max: 2, step: 0.05 },
  contrast: { min: 0.6, max: 2.6, step: 0.1 },
}

const STORAGE_KEY = 'sandtisch.sand-style.v1'

type Listener = () => void
const listeners = new Set<Listener>()

function clamp(value: unknown, key: NumericSandStyleKey): number {
  const range = SAND_STYLE_RANGES[key]
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return DEFAULT_SAND_STYLE[key]
  return Math.max(range.min, Math.min(range.max, parsed))
}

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
  }
}

function load(): SandStyle {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_SAND_STYLE }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SAND_STYLE }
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

/** Aenderungen abonnieren (React-Hook und Canvas-Ansichten). */
export function subscribeSandStyle(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
