// Zusatzsteuerung des Players: Zufallsmuster und Wiederholung.
//
// Eigenentwicklung (keine Portierung). Die Firmware kennt für Einzelläufe
// keinen Loop: `$Sand/Run` erzeugt bewusst eine künstliche Ein-Element-Queue
// und beendet sie nach einem Muster (Playlist.cpp, loadSingle()). Für "Aktuelles
// wiederholen" legen wir deshalb eine ganz normale Playlist-Datei mit
// `# mode=loop` auf die SD und starten sie über `$Playlist/Run`. Das Format
// bleibt exakt das bestehende (`PlaylistParse.cpp`) - nur der Inhalt wird erzeugt.
//
// Quelle des Formats:
//   original-source/dune-weaver-firmware/FluidNC/src/PlaylistParse.cpp
//   original-source/dune-weaver-firmware/FluidNC/src/Playlist.cpp

import {
  buildPlaylistContent,
  DEFAULT_PLAYLIST_SETTINGS,
} from './PlaylistDialog'

/** Wiederholungsmodus des Players. */
export type RepeatMode = 'off' | 'one' | 'all'

/** Queued state, der im Browser ueberlebt, wenn der Player neu geoeffnet wird. */
export interface RepeatState {
  mode: RepeatMode
  /** Urspruengliche Playlist, damit "aus" sie wiederherstellen kann. */
  source?: string
  /** Shuffle ist ein eigener Toggle und schaltet Repeat nicht mehr ab. */
  shuffle?: boolean
  /** Vom Player gewaehltes Muster, das die Wiederholung weiterverwendet. */
  pick?: string
}

/** interne Playlist-Dateien; mit Unterstrich, damit sie oben einsortiert werden. */
const ONE_FILE = '_player_one.txt'
const ALL_FILE = '_player_all.txt'
const ONCE_FILE = '_player_once.txt'
const STORAGE_KEY = 'sandtisch.player.repeat'

/** Alle gueltigen Modi in der Reihenfolge des Buttons. */
export const REPEAT_ORDER: RepeatMode[] = ['off', 'one', 'all']

/** Kurze Beschriftung des aktuellen Wiederholungsmodus. */
export function repeatLabel(mode: RepeatMode): string {
  if (mode === 'one') return 'Aktuelles Muster'
  if (mode === 'all') return 'Ganze Liste'
  return 'Aus'
}

/** Naechster Modus beim Tippen auf den Wiederholungs-Knopf. */
export function nextRepeatMode(mode: RepeatMode): RepeatMode {
  const index = REPEAT_ORDER.indexOf(mode)
  return REPEAT_ORDER[(index + 1) % REPEAT_ORDER.length] ?? 'off'
}

/** Endung entfernen - die Firmware meldet den Namen mal mit, mal ohne `.txt`. */
function stem(name: string): string {
  return name.replace(/\.txt$/i, '').toLowerCase()
}

/** Erzeugte Dateien erkennen, damit der Status den Modus nicht überschreibt. */
export function repeatModeForPlaylist(name: string): RepeatMode {
  const base = stem(name.split('/').filter(Boolean).pop() ?? '')
  if (base === stem(ONE_FILE)) return 'one'
  if (base === stem(ALL_FILE)) return 'all'
  return 'off'
}

/** Ob eine Playlist vom Player erzeugt wurde und nicht in Listen gehört. */
export function isSystemPlaylist(name: string): boolean {
  return /^_player_(one|all|once)\.txt$/i.test(name)
}

/** Anzeigename: interne Namen bekommen eine verstaendliche Beschriftung. */
export function playlistLabel(name: string): string {
  const detected = repeatModeForPlaylist(name)
  if (detected === 'one') return 'Aktuelles Muster'
  if (detected === 'all') return 'Alle Muster'
  const base = name.split('/').filter(Boolean).pop() ?? ''
  const bare = base.replace(/\.[^.]+$/, '')
  if (stem(bare) === stem(ONCE_FILE)) return 'Einmal'
  return bare
}

/** `/sd/patterns/x.thr` -> `/patterns/x.thr` (Pfad in Playlist-Dateien). */
export function playlistPath(path: string): string {
  const clean = path.trim().replace(/^\/sd(?=\/)/, '')
  if (!clean) return ''
  return clean.startsWith('/') ? clean : `/patterns/${clean}`
}

/** `$Sand/Run` erwartet den Pfad ohne `/sd`-Praefix. */
export function runPath(path: string): string {
  return playlistPath(path)
}

/** Playlist-Dateiname mit Endung, wie sie die Firmware auf der SD ablegt. */
export function playlistFile(name: string): string {
  const clean = name.trim().replace(/\.txt$/i, '')
  return `${clean}.txt`
}

/** Zufaelliges Muster aus dem Katalog - das aktuelle moeglichst vermeiden. */
export function pickRandomPattern(patterns: string[], current = ''): string | null {
  const usable = patterns
    .map(playlistPath)
    .filter((path) => /\.thr$/i.test(path))
  if (usable.length === 0) return null
  const others = current ? usable.filter((path) => path !== playlistPath(current)) : usable
  const pool = others.length > 0 ? others : usable
  return pool[Math.floor(Math.random() * pool.length)] ?? null
}

/**
 * Direktiven einer bestehenden Playlist auf den gewuenschten Modus setzen.
 *
 * `repeat` und `mode` werden entfernt und durch eine eindeutige Zeile ersetzt;
 * Pause, Clear und die Musterzeilen bleiben unverändert. Der Parser der
 * Firmware liest Direktiven nur vor dem ersten Muster.
 */
export function withRepeatDirective(content: string, loop: boolean, shuffle = false): string {
  const lines = content.split(/\r?\n/)
  const firstPattern = lines.findIndex((line) => {
    const text = line.trim()
    return text.length > 0 && !text.startsWith('#')
  })
  const end = firstPattern < 0 ? lines.length : firstPattern
  const header = lines
    .slice(0, end)
    .filter((line) => !/^\s*#\s*(repeat|mode|shuffle)\s*=/i.test(line))
    .filter((line) => line.trim().length > 0)
  const items = lines
    .slice(end)
    .map((line) => line.split('#')[0].trim())
    .filter((line) => line.length > 0)
  // `# shuffle=on` ist die Firmware-Direktive fuer gemischte Reihenfolge.
  // Sie wird nur geschrieben, wenn Shuffle aktiv ist; sonst bleibt die
  // bestehende Zeile einfach weg (wie bisher bei repeat/mode).
  return [...header, `# mode=${loop ? 'loop' : 'single'}`, ...(shuffle ? ['# shuffle=on'] : []), ...items]
    .join('\n') + '\n'
}

/** Inhalt der temporären Playlist für den gewünschten Wiederholungsmodus. */
export function repeatPlaylistContent(
  mode: 'one' | 'all',
  current: string,
  patterns: string[],
  original?: string | null,
  shuffle = false,
): string {
  const currentPath = playlistPath(current)
  if (mode === 'one') {
    return currentPath
      ? buildPlaylistContent([currentPath], { ...DEFAULT_PLAYLIST_SETTINGS, repeat: true, shuffle })
      : ''
  }
  if (original) return withRepeatDirective(original, true, shuffle)
  return buildPlaylistContent(
    patterns.map(playlistPath).filter((path) => /\.thr$/i.test(path)),
    { ...DEFAULT_PLAYLIST_SETTINGS, repeat: true, shuffle },
  )
}

/** Wiederholzustand aus dem Browser lesen (auch ohne `window` testbar). */
export function readRepeatState(): RepeatState {
  if (typeof window === 'undefined') return { mode: 'off' }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { mode: 'off' }
    const parsed = JSON.parse(raw) as Partial<RepeatState>
    const mode = REPEAT_ORDER.includes(parsed.mode as RepeatMode)
      ? (parsed.mode as RepeatMode)
      : 'off'
    return {
      mode,
      source: typeof parsed.source === 'string' ? parsed.source : undefined,
      shuffle: parsed.shuffle === true,
      pick: typeof parsed.pick === 'string' ? parsed.pick : undefined,
    }
  } catch {
    return { mode: 'off' }
  }
}

/** Wiederholzustand im Browser speichern. */
export function writeRepeatState(state: RepeatState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Privater Modus oder voller Speicher: der Player bleibt ohne Dauerzustand nutzbar.
  }
}

/** Dateiname der temporären Playlist für einen Modus. */
export function repeatPlaylistFile(mode: 'one' | 'all' | 'off'): string {
  if (mode === 'one') return ONE_FILE
  if (mode === 'all') return ALL_FILE
  return ONCE_FILE
}
