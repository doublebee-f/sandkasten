// Verbindungseinstellungen der Web-App.
//
// Zwei Betriebsarten, weil der Tisch im Betrieb anders erreichbar ist als im
// Dev-Server:
//  - "mock":    gleiche Origin, Vite-Mock (Entwicklung ohne Board)
//  - "direct":  direkte Board-URL (im SD-Build z. B. http://192.168.0.1)

export type ConnectionMode = 'mock' | 'direct'

export interface ConnectionSettings {
  mode: ConnectionMode
  /** Nur bei mode = "direct" benutzt. */
  url: string
}

const STORAGE_KEY = 'sandtable.connection.v1'

export const DEFAULT_SETTINGS: ConnectionSettings = {
  mode: 'mock',
  url: 'http://192.168.0.1',
}

/** Basis-URL fuer den TableClient (ohne abschliessenden Slash). */
export function baseUrlFor(settings: ConnectionSettings): string {
  switch (settings.mode) {
    case 'mock':
      return ''
    case 'direct':
      return settings.url.trim()
  }
}

function isConnectionMode(value: unknown): value is ConnectionMode {
  return value === 'mock' || value === 'direct'
}

/**
 * Einstellungen aus localStorage lesen; bei Unsinn die Defaults nehmen.
 * Ein alter "proxy"-Modus oder ein gespeichertes API-Passwort wird verworfen:
 * beide Optionen gibt es in der App nicht mehr (Entscheidung Nr. 19).
 */
export function loadSettings(): ConnectionSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_SETTINGS

    const candidate = parsed as Partial<Record<keyof ConnectionSettings, unknown>>
    return {
      mode: isConnectionMode(candidate.mode) ? candidate.mode : DEFAULT_SETTINGS.mode,
      url: typeof candidate.url === 'string' ? candidate.url : DEFAULT_SETTINGS.url,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: ConnectionSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Privater Modus o. ae.: Einstellungen gehen beim Neuladen verloren, mehr nicht.
  }
}
