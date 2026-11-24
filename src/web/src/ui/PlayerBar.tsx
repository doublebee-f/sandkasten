// Immer sichtbare Player-Leiste am unteren Rand (Spotify-Stil).
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerBar.svelte
// Uebernommen: feste Leiste oberhalb der Navigation, Fortschrittsbalken,
// Mini-Cover, Titel/Playlist-Zeile, Play/Pause und Queue-Knopf.
// Angepasst: React; arbeitet direkt mit /sand_status und den /sand_*-Routen.
// Die Leiste bleibt jetzt immer sichtbar (auch ohne laufendes Muster), damit
// der untere Rand wie bei einem Musikplayer das aktuelle Muster anzeigt.
// Erweitert (Eigenentwicklung): Shuffle und 3-Stufen-Wiederholung (`ST-026`).

import { useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { useSmoothProgress } from '../hooks/useSmoothProgress'
import { RepeatIcon, ShuffleIcon } from './PlayerModeIcons'
import { PatternThumb } from './PatternThumb'
import { PlayerModal } from './PlayerModal'
import { playlistLabel, repeatLabel } from './playerModes'
import { usePlayerModes } from './usePlayerModes'

interface PlayerBarProps {
  client: TableClient
  status: SandStatus | null
  refresh: () => void
}

/** Dateiname aus einem Firmware-Pfad wie /sd/patterns/spirale.thr machen. */
function displayName(path: string): string {
  if (!path) return ''
  const name = path.split('/').filter(Boolean).pop() ?? path
  return name.replace(/\.thr$/i, '')
}

function formatSeconds(total: number): string {
  if (!Number.isFinite(total) || total < 0) return '0:00'
  const minutes = Math.floor(total / 60)
  const seconds = Math.floor(total % 60)
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

/**
 * Gesamtlaufzeit aus den **rohen** Werten einer Statusabfrage schätzen.
 *
 * Frueher wurde hier der geglaettete Fortschritt aus `useSmoothProgress`
 * benutzt. Der wird alle 100 ms neu berechnet, `elapsed` kommt aber nur einmal
 * pro Sekunde aus der Firmware. Die Division liess die angezeigte Zeit dadurch
 * mehrmals pro Sekunde springen. Beide Werte stammen jetzt aus demselben
 * Sample und die Zahl aendert sich nur mit dem naechsten Status (1 Hz).
 */
export function estimateTotalSeconds(status: SandStatus | null): number {
  if (!status || status.progress <= 0 || status.elapsed <= 0) return 0
  const fraction = Math.max(0, Math.min(1, status.progress))
  return status.elapsed / fraction
}

export function PlayerBar({ client, status, refresh }: PlayerBarProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<'player' | null>(null)

  const file = status?.file ?? ''
  const title = file ? displayName(file) : 'Kein Muster'
  const running = Boolean(status?.running)
  const held = status?.state === 'Hold'
  const playlist = status?.playlist
  // Weicher Fortschritt (zwischen den Abfragen hochgerechnet).
  const progress = useSmoothProgress(status)
  const elapsed = status?.elapsed ?? 0
  const total = estimateTotalSeconds(status)
  const nextName = playlist?.active ? displayName(playlist.next) : ''
  const modes = usePlayerModes(client, status)

  const subtitle = error
    ? error
    : !status
      ? 'Nicht verbunden'
      : playlist?.active
        ? `${playlistLabel(playlist.name)} · ${status.progress < 0 ? 'Clear-Muster' : `${Math.round(progress)} %`}`
        : file
          ? `${held ? 'Pausiert' : running ? 'Läuft' : 'Bereit'} · ${status.progress < 0 ? 'Clear-Muster' : `${formatSeconds(elapsed)} / ${total > 0 ? formatSeconds(total) : '–:––'}`}`
          : 'Bereit für ein Muster'

  async function act(label: string, action: () => Promise<unknown>) {
    setBusy(label)
    setError(null)
    try {
      await action()
      refresh()
    } catch (err) {
      setError(`${label}: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="player-bar">
        <div className="player-bar__inner">
          <div className="player-progress" aria-hidden="true">
            <div className="player-progress__fill" style={{ width: `${progress}%` }} />
          </div>

          <div className="player-body">
            <button
              type="button"
              className="player-cover-button"
              onClick={() => setModal('player')}
              aria-label="Player öffnen"
            >
              {file ? (
                <PatternThumb client={client} path={file} label={`Muster ${title}`} size={44} />
              ) : (
                <span className="player-cover" aria-hidden="true" />
              )}
              <span className="player-info">
                <span className="player-title">{title}</span>
                <span className={`player-subtitle${error ? ' player-subtitle--error' : ''}`}>{subtitle}</span>
              </span>
            </button>

            <div className="player-actions">
              <button
                type="button"
                className="icon-button"
                aria-label="Zufallsmuster starten"
                title="Zufall aus allen Mustern"
                disabled={busy !== null}
                onClick={() => void act('Zufallsmuster', modes.shuffle)}
              >
                <ShuffleIcon />
              </button>

              <button
                type="button"
                className="icon-button"
                aria-label="Nächstes Muster"
                title={nextName ? `Nächstes: ${nextName}` : 'Kein nächstes Muster'}
                disabled={busy !== null || !playlist?.active}
                onClick={() => void act('Nächstes Muster', () => client.skipPlaylist())}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M16 5h2v14h-2zM6 5v14l9-7-9-7Z" />
                </svg>
              </button>

              <button
                type="button"
                className="icon-button"
                aria-label={held ? 'Weiter' : 'Pause'}
                title={held ? 'Weiter' : 'Pause'}
                disabled={busy !== null || (!running && !held)}
                onClick={() => void act(held ? 'Weiter' : 'Pause', () => (held ? client.resume() : client.pause()))}
              >
                {held || !running ? (
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="m8 5 11 7-11 7V5Z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                className={`icon-button${modes.repeat !== 'off' ? ' icon-button--active' : ''}`}
                aria-label={`Wiederholung: ${repeatLabel(modes.repeat)}`}
                aria-pressed={modes.repeat !== 'off'}
                title={`Wiederholung: ${repeatLabel(modes.repeat)}`}
                disabled={busy !== null}
                onClick={() => void act('Wiederholung', modes.cycleRepeat)}
              >
                <RepeatIcon mode={modes.repeat} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {modal && (
        <PlayerModal
          client={client}
          status={status}
          refresh={refresh}
          modes={modes}
          onClose={() => setModal(null)}
        />
      )}
    </>
  )
}
