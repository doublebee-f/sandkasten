// React-Hook für Shuffle und Wiederholung im Player.
//
// Eigenentwicklung (keine Portierung). Der Hook hält beide Modi unabhängig
// im Browser; die eigentliche Wiederholung läuft als ganz normale Playlist-
// Datei in der Firmware (siehe `playerModes.ts`). Shuffle schaltet Repeat
// nicht mehr ab: Ist „Endlos" aktiv, läuft auch der Zufallstreffer endlos
// weiter. Der Statuspoll muss dadurch nicht für die Wiedergabelogik
// missbraucht werden.

import { useCallback, useRef, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import {
  nextRepeatMode,
  pickRandomPattern,
  playlistFile,
  playlistPath,
  readRepeatState,
  repeatModeForPlaylist,
  repeatPlaylistContent,
  repeatPlaylistFile,
  runPath,
  withRepeatDirective,
  writeRepeatState,
} from './playerModes'
import type { RepeatMode, RepeatState } from './playerModes'

export interface PlayerModes {
  /** Aktuell gewählter Wiederholungsmodus. */
  repeat: RepeatMode
  /** Shuffle ist ein eigener Toggle und unabhängig von `repeat`. */
  shuffleOn: boolean
  /** Zufallswiedergabe ein-/ausschalten. */
  toggleShuffle: () => Promise<void>
  /** Modus weiterschalten: aus -> aktuelles Muster -> ganze Liste -> aus. */
  cycleRepeat: () => Promise<void>
}

/**
 * Shuffle- und Wiederholungsaktionen des Players.
 *
 * `status` wird nur als Quelle für Dateiname und aktive Playlist genutzt; die
 * Modi bleiben eine bewusste Benutzerwahl und werden nicht durch einen
 * einzelnen Statuspoll überschrieben.
 */
export function usePlayerModes(client: TableClient, status: SandStatus | null): PlayerModes {
  const initial = useRef<RepeatState | null>(null)
  if (initial.current === null) {
    const stored = readRepeatState()
    const active = status?.playlist?.active ? status.playlist.name : ''
    // Beim Neuladen soll eine gerade laufende Player-Playlist den Knopf noch
    // zeigen, wie sie gestartet wurde.
    initial.current = active && stored.mode === 'off'
      ? { ...stored, mode: repeatModeForPlaylist(active) }
      : stored
  }

  const [state, setState] = useState<RepeatState>(initial.current)
  const stateRef = useRef(state)

  const apply = useCallback((next: RepeatState) => {
    stateRef.current = next
    setState(next)
    writeRepeatState(next)
  }, [])

  /** Nur echte Playlists sind eine Quelle für "ganze Liste". */
  const sourceFromStatus = useCallback((): string | undefined => {
    if (!status?.playlist?.active) return undefined
    const name = status.playlist.name
    if (!name || repeatModeForPlaylist(name) !== 'off') return undefined
    return playlistFile(name)
  }, [status])

  const loadPatterns = useCallback(async (): Promise<string[]> => {
    const patterns = await client.patterns()
    return patterns.map(playlistPath).filter((path) => /\.thr$/i.test(path))
  }, [client])

  /**
   * Gemeinsamer Startweg für Shuffle und Wiederholung.
   *
   * `shuffle` wird in die temporäre Playlist geschrieben, damit die Firmware
   * die Reihenfolge selbst mischt. Bei `off` bleibt der alte Einzellauf -
   * außer wenn eine ursprüngliche Playlist wiederhergestellt wird.
   */
  const start = useCallback(
    async (mode: RepeatMode, current: string, source: string | undefined, shuffle: boolean) => {
      if (mode === 'off') {
        const file = playlistPath(current)
        if (!file) throw new Error('Kein Muster aktiv')
        if (source) {
          const original = await client.fetchFile(`/playlists/${source}`).catch(() => null)
          if (original) {
            const content = withRepeatDirective(original, false, shuffle)
            await client.upload(`/playlists/${repeatPlaylistFile('off')}`, content)
            await client.runPlaylist(repeatPlaylistFile('off'))
            return
          }
        }
        await client.run(runPath(file))
        return
      }

      let original: string | null = null
      if (mode === 'all' && source) {
        original = await client.fetchFile(`/playlists/${source}`).catch(() => null)
      }
      const patterns = mode === 'all' && !original ? await loadPatterns() : []
      const content = repeatPlaylistContent(mode, current, patterns, original, shuffle)
      if (!content) {
        throw new Error(mode === 'one' ? 'Kein Muster aktiv' : 'Keine Muster auf der SD-Karte')
      }
      const file = repeatPlaylistFile(mode)
      await client.upload(`/playlists/${file}`, content)
      await client.runPlaylist(file)
    },
    [client, loadPatterns],
  )

  /**
   * Shuffle-Toggle: ein zufälliges Muster wählen und mit dem aktuellen
   * Wiederholmodus starten. Bei Shuffle aus und Repeat aus läuft das gerade
   * gewählte Muster einfach weiter; bei aktivem Repeat wird die Playlist ohne
   * Misch-Direktive neu geschrieben.
   */
  const toggleShuffle = useCallback(async () => {
    const current = stateRef.current
    const shuffle = !current.shuffle
    let pick = current.pick || status?.file || ''

    if (shuffle) {
      const patterns = await loadPatterns()
      const chosen = pickRandomPattern(patterns, pick)
      if (!chosen) throw new Error('Keine Muster auf der SD-Karte')
      pick = chosen
    } else if (current.mode === 'off') {
      apply({ ...current, shuffle: false })
      return
    }

    await start(current.mode, pick, current.source, shuffle)
    apply({ ...current, shuffle, pick })
  }, [status?.file, loadPatterns, start, apply])

  /**
   * Repeat weitschalten. Bei aktivem Shuffle bleibt der Zufallstreffer das
   * „aktuelle Muster", statt plötzlich auf `status.file` zurückzufallen.
   */
  const cycleRepeat = useCallback(async () => {
    const current = stateRef.current
    const next = nextRepeatMode(current.mode)
    const source = current.source ?? sourceFromStatus()
    const selected = current.shuffle && current.pick
      ? current.pick
      : status?.file || current.pick || ''
    const shuffle = current.shuffle === true

    await start(next, selected, source, shuffle)
    apply({ ...current, mode: next, source, pick: selected || current.pick })
  }, [status?.file, sourceFromStatus, start, apply])

  return { repeat: state.mode, shuffleOn: state.shuffle === true, toggleShuffle, cycleRepeat }
}
