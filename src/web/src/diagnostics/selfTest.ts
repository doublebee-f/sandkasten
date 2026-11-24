// Selbsttest der Web-App fuer den Testbereich in den Einstellungen.
//
// Eigenentwicklung: Die Pruefungen laufen komplett im Browser und brauchen
// kein Board. Sie decken die Wege ab, die im Betrieb schiefgehen koennen:
// Musterformat, Vorschau-Rechnung, Statusvertrag und lokaler Speicher.
// Der Hardware-Teil liegt in `ui/TestPanel.tsx` und nutzt die echte API.

import type { Vertex } from '../pattern/geometry'
import { exportThetaRho } from '../pattern/thetaRho'
import { parseThr, thrToSvgPath } from '../pattern/thrPreview'
import type { SandStatus } from '../api/types'

export interface SelfTestResult {
  id: string
  label: string
  ok: boolean
  detail: string
}

/** Zielpfad des kleinen Testmusters auf der SD-Karte. */
export const TEST_PATTERN_PATH = '/patterns/selbsttest.thr'

/** Dateiname (für die Loesch-Funktion der Firmware). */
export const TEST_PATTERN_FILE = 'selbsttest.thr'

/**
 * Erzeugt eine kleine Spirale im `.thr`-Format.
 *
 * Die Punkte liegen bereits normiert vor (maxRadius = 1), damit das Muster
 * unabhaengig von der spaeteren Tischgroesse gueltig bleibt. Der Export nutzt
 * exakt denselben Code wie das Musterstudio - der Test prueft also den
 * echten Erzeugungspfad, nicht eine Kopie.
 */
export function makeTestPattern(): string {
  const spiral: Vertex[] = []
  for (let index = 0; index <= 120; index++) {
    const t = index / 120
    const angle = t * Math.PI * 6
    const radius = 0.15 + t * 0.7
    spiral.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius })
  }
  return exportThetaRho({ layers: [spiral], maxRadius: 1, name: 'Selbsttest' }).text
}

/** Pflichtfelder des Status-JSON (docs/firmware/API.md, `$Sand/Status`). */
const STATUS_FIELDS = [
  'state',
  'theta',
  'rho',
  'feed',
  'running',
  'progress',
  'playlist',
  'led',
  'sd_ok',
  'heap',
  'fw',
  'mcu',
  'time',
] as const

/**
 * Fuehrt alle App-Selbsttests aus.
 *
 * `status` darf null sein: dann schlaegt nur der Vertragstest fehl, die
 * reinen Browser-Tests laufen weiter. So ist der Bereich auch ohne Board
 * (Mock-Modus) sinnvoll nutzbar.
 */
export function runAppSelfTests(status: SandStatus | null, baseUrl: string): SelfTestResult[] {
  const results: SelfTestResult[] = []

  // 1. Mustererzeugung und .thr-Format.
  try {
    const text = makeTestPattern()
    const lines = text.split('\n').filter((line) => line.trim() && !line.startsWith('#'))
    const points = parseThr(text)
    const valid =
      lines.length > 20 &&
      points.length === lines.length &&
      points.every(
        (point) =>
          Number.isFinite(point.theta) &&
          Number.isFinite(point.rho) &&
          point.rho >= 0 &&
          point.rho <= 1,
      )
    results.push({
      id: 'thr',
      label: 'Mustererzeugung & .thr-Format',
      ok: valid,
      detail: valid ? `${points.length} Punkte, rho im gueltigen Bereich` : 'Ungueltige Koordinaten',
    })
  } catch (error) {
    results.push({
      id: 'thr',
      label: 'Mustererzeugung & .thr-Format',
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    })
  }

  // 2. Vorschau-Rechnung (dieselbe Funktion wie in Bibliothek und Player).
  try {
    const path = thrToSvgPath(parseThr(makeTestPattern()))
    const ok = path.startsWith('M') && path.length > 50 && !path.includes('NaN')
    results.push({
      id: 'preview',
      label: 'Polar-Vorschau',
      ok,
      detail: ok ? `${path.length} Zeichen SVG-Pfad` : 'Pfad konnte nicht gebaut werden',
    })
  } catch (error) {
    results.push({
      id: 'preview',
      label: 'Polar-Vorschau',
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    })
  }

  // 3. Statusvertrag der Firmware.
  const missing = status ? STATUS_FIELDS.filter((field) => !(field in status)) : [...STATUS_FIELDS]
  results.push({
    id: 'contract',
    label: 'Statusvertrag /sand_status',
    ok: missing.length === 0,
    detail:
      missing.length === 0
        ? `Alle ${STATUS_FIELDS.length} Pflichtfelder vorhanden`
        : status
          ? `Fehlt: ${missing.join(', ')}`
          : 'Kein Status empfangen - Verbindung pruefen',
  })

  // 4. Lokaler Speicher (Studio-Zustand und Verbindungseinstellungen).
  try {
    if (typeof localStorage === 'undefined') {
      results.push({
        id: 'storage',
        label: 'Browser-Speicher',
        ok: true,
        detail: 'Nicht verfuegbar (kein Browser-Kontext)',
      })
    } else {
      const key = 'sandtisch-selbsttest'
      localStorage.setItem(key, '1')
      const ok = localStorage.getItem(key) === '1'
      localStorage.removeItem(key)
      results.push({
        id: 'storage',
        label: 'Browser-Speicher',
        ok,
        detail: ok ? 'localStorage beschreibbar' : 'localStorage nicht beschreibbar',
      })
    }
  } catch (error) {
    results.push({
      id: 'storage',
      label: 'Browser-Speicher',
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    })
  }

  // 5. Verbindungsziel (nur Information, kein Fehler bei leerer URL =
  //    gleiche Origin, z. B. Build auf der SD).
  results.push({
    id: 'target',
    label: 'Verbindungsziel',
    ok: true,
    detail: baseUrl || 'gleiche Origin (Build auf der SD)',
  })

  return results
}
