// React-Hook für Shuffle und Wiederholung im Player.
//
// Eigenentwicklung (keine Portierung). Der Hook hält nur den gewählten Modus
// im Browser; die eigentliche Wiederholung läuft als ganz normale Playlist-
// Datei in der Firmware (siehe `playerModes.ts`). Der Statuspoll muss dadurch
// nicht für die Wiedergabelogik missbraucht werden.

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
  /** Zufälliges Muster aus dem Katalog starten. */
  shuffle: () => Promise<void>
  /** Modus weiterschalten: aus -> aktuelles Muster -> ganze Liste -> aus. */
  cycleRepeat: () => Promise<void>
}

/**
 * Shuffle- und Wiederholungsaktionen des Players.
 *
 * `status` wird nur als Quelle für Dateiname und aktive Playlist genutzt; der
 * Modus bleibt eine bewusste Benutzerwahl und wird nicht durch einen einzelnen
 * Statuspoll überschrieben.
 */
export function usePlayerModes(client: TableClient, status: SandStatus | null): PlayerModes {
  const initial = useRef<RepeatState | null>(null)
  if (initial.current === null) {
    const stored = readRepeatState()
    const active = status?.playlist?.active ? status.playlist.name : ''
    // Beim Neuladen soll eine gerade laufende Player-Playlist den Knopf noch
    // zeigen, wie sie gestartet wurde.
    initial.current = active && stored.mode === 'off'
      ? { mode: repeatModeForPlaylist(active), source: stored.source }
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

  /** Temporäre Playlist schreiben und über die bestehende Route starten. */
  const startLoop = useCallback(
    async (mode: Extract<RepeatMode, 'one' | 'all'>, content: string, source?: string) => {
      const file = repeatPlaylistFile(mode)
      await client.upload(`/playlists/${file}`, content)
      await client.runPlaylist(file)
      apply({ mode, source })
    },
    [client, apply],
  )

  const shuffle = useCallback(async () => {
    const patterns = await loadPatterns()
    const pick = pickRandomPattern(patterns, status?.file ?? '')
    if (!pick) throw new Error('Keine Muster auf der SD-Karte')
    // Shuffle ist bewusst einfach: ein zufälliges Muster, einmal. Ein aktiver
    // Wiederholmodus wird dafür zurückgesetzt, damit der Knopf nicht "one"
    // anzeigt, während ein Einzellauf ohne Loop läuft.
    await client.run(runPath(pick))
    apply({ mode: 'off' })
  }, [client, status?.file, loadPatterns, apply])

  const cycleRepeat = useCallback(async () => {
    const current = stateRef.current
    const next = nextRepeatMode(current.mode)
    const source = current.source ?? sourceFromStatus()

    if (next === 'off') {
      const file = playlistPath(status?.file ?? '')
      if (!file) throw new Error('Kein Muster aktiv')
      if (source) {
        const original = await client.fetchFile(`/playlists/${source}`).catch(() => null)
        if (original) {
          const content = withRepeatDirective(original, false)
          await client.upload(`/playlists/${repeatPlaylistFile('off')}`, content)
          await client.runPlaylist(repeatPlaylistFile('off'))
          apply({ mode: 'off' })
          return
        }
      }
      await client.run(runPath(file))
      apply({ mode: 'off' })
      return
    }

    let original: string | null = null
    if (next === 'all' && source) {
      original = await client.fetchFile(`/playlists/${source}`).catch(() => null)
    }
    const patterns = next === 'all' && !original ? await loadPatterns() : []
    const content = repeatPlaylistContent(
      next,
      status?.file ?? patterns[0] ?? '',
      patterns,
      original,
    )
    if (!content) throw new Error(next === 'one' ? 'Kein Muster aktiv' : 'Keine Muster auf der SD-Karte')
    await startLoop(next, content, source)
  }, [client, status?.file, sourceFromStatus, loadPatterns, startLoop, apply])

  return { repeat: state.mode, shuffle, cycleRepeat }
}
