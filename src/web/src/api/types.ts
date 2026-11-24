// Typen fuer den HTTP-Vertrag des Sandtischs.
// Quelle: docs/PROJEKT.md, Teil A, Abschnitt 2.2 (Routen) und 2.3 (Status-JSON);
//         original-source/dune-weaver-firmware/API.md.

/** Maschinenzustand laut FluidNC (`state` in /sand_status). */
export type TableState =
  | 'Idle'
  | 'Run'
  | 'Hold'
  | 'Alarm'
  | 'Home'
  | 'Jog'
  | 'ConfigAlarm'
  | 'Cycle'
  | (string & {})

export interface PlaylistStatus {
  active: boolean
  index: number
  total: number
  name: string
  /** Verlaessliche "als Naechstes"-Anzeige (bei Shuffle stimmt die Dateireihenfolge nicht). */
  next: string
  last: string
  clearing: boolean
  quiet: boolean
  /** Restzeit einer Pause zwischen zwei Mustern (Sekunden). */
  pause_remaining?: number
  /** Laenge der konfigurierten Pause (Sekunden). */
  pause_total?: number
}

export interface LedStatus {
  /** Gewuenschter Effekt. */
  effect: string
  /** Tatsaechlich angezeigter Effekt. */
  active: string
  /** Wirksame Helligkeit 0..255 (Poti > Live-Vorgabe > $LED/Brightness). */
  brightness: number
  rgbw: boolean
  /** Quelle einer Live-Vorgabe, falls die Firmware sie meldet. */
  override?: string
}

/**
 * `/sand_settings` liefert **alle** Einstellungen als String-Map
 * (z. B. `"LED/Color": "FFB060"`). Numerische Werte castet die App selbst.
 * Quelle: SandApi.cpp, `settingsJson()`.
 */
export type SandSettings = Record<string, string>

/**
 * Parameter fuer `/sand_led`. Alle Felder sind optional; die Firmware wendet
 * nur die uebergebenen Schluessel an (Live, ohne Flash-Schreiben).
 * Quelle: WebServer.cpp, `handleSandLed()`.
 */
export interface LedParams {
  effect?: string
  palette?: string
  /** Primaerfarbe als `RRGGBB` (ohne `#`). */
  color?: string
  /** Zweitfarbe als `RRGGBB` (ohne `#`). */
  color2?: string
  /** 0..255 */
  brightness?: number
  /** 1..255 */
  speed?: number
  /** 0..255 */
  intensity?: number
  /** Zustands-Hook waehrend Run/Jog/Home: `none` oder ein Effektname. */
  runeffect?: string
  /** Zustands-Hook waehrend Idle/Hold: `none` oder ein Effektname. */
  idleeffect?: string
  direction?: number | string
  align?: string
  size?: number
  bg?: string
  fgbright?: number
  bgbright?: number
}

export interface TimeStatus {
  epoch: number
  synced: boolean
  local: string
  tz: string
}

/** Antwort von `GET /sand_coredump` (nur Diagnose, siehe API.md). */
export interface CoredumpInfo {
  present: boolean
  task?: string
  pc?: string
  backtrace?: string[]
  bt_corrupted?: boolean
  elf_sha256?: string
}

export interface SandStatus {
  state: TableState
  kinematics: string
  theta: number
  rho: number
  feed: number
  feed_override: number
  running: boolean
  /** Aktuelle Datei inkl. `/sd/`-Praefix, z. B. `/sd/patterns/star.thr`. */
  file: string
  /** 0..1, `-1` waehrend eines Clear-Musters. */
  progress: number
  elapsed: number
  playlist: PlaylistStatus
  led: LedStatus
  sd_ok: boolean
  last_reset: string
  uptime: number
  heap: number
  heap_min: number
  heap_largest: number
  fw: string
  mcu: string
  mac: string
  hostname: string
  time: TimeStatus
}

/** Antwort von `/upload` (Dateioperationen). */
export interface UploadResponse {
  status: string
  files?: Array<{ name: string; size: number }>
  path?: string
  total?: string
  used?: string
  occupation?: number
  error?: { code: string; message: string }
}
