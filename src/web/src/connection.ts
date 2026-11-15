// Verbindungseinstellungen der Web-App.
//
// Drei Betriebsarten, weil der Tisch im Betrieb anders erreichbar ist als im
// Dev-Server:
//  - "mock":    gleiche Origin, Vite-Mock (Entwicklung ohne Board)
//  - "proxy":   gleiche Origin unter /table, Vite-Proxy auf VITE_TABLE_URL
//               (noetig, weil der ESP32 keine CORS-Header sendet, PROJEKT.md 2.6)
//  - "direct":  direkte Board-URL (z. B. spaeter, wenn die App vom Tisch selbst
//               oder aus einem anderen Hosting geladen wird)

export type ConnectionMode = 'mock' | 'proxy' | 'direct'

export interface ConnectionSettings {
  mode: ConnectionMode
  /** Nur bei mode = "direct" benutzt. */
  url: string
  /** Optionales API-Passwort ($Sand/Password); leer = kein Header. */
  apiKey: string
}

const STORAGE_KEY = 'sandtable.connection.v1'

export const DEFAULT_SETTINGS: ConnectionSettings = {
  mode: 'mock',
  url: 'http://192.168.0.1',
  apiKey: '',
}

/** Basis-URL fuer den TableClient (ohne abschliessenden Slash). */
export function baseUrlFor(settings: ConnectionSettings): string {
  switch (settings.mode) {
    case 'mock':
      return ''
    case 'proxy':
      return '/table'
    case 'direct':
      return settings.url.trim()
  }
}

function isConnectionMode(value: unknown): value is ConnectionMode {
  return value === 'mock' || value === 'proxy' || value === 'direct'
}

/** Einstellungen aus localStorage lesen; bei Unsinn die Defaults nehmen. */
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
      apiKey: typeof candidate.apiKey === 'string' ? candidate.apiKey : DEFAULT_SETTINGS.apiKey,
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
