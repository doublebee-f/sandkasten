// Immer sichtbare Player-Leiste am unteren Rand (Spotify-Stil).
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerBar.svelte
// Uebernommen: feste Leiste oberhalb der Navigation, Fortschrittsbalken,
// Mini-Cover, Titel/Playlist-Zeile, Play/Pause und Queue-Knopf.
// Angepasst: React; arbeitet direkt mit /sand_status und den /sand_*-Routen.
// Die Leiste bleibt immer sichtbar, ist aber jetzt bewusst auf das Wesentliche
// reduziert: nur Cover (öffnet den großen Player) und Start/Pause. Shuffle,
// Skip, Wiederholung und alle Texte stehen im ausgeklappten PlayerModal
// (`ST-026`, `ST-035`).

import { useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { PatternThumb } from './PatternThumb'
import { PlayerModal } from './PlayerModal'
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
  const title = file ? displayName(file) : ''
  const running = Boolean(status?.running)
  const held = status?.state === 'Hold'
  // Die eingeklappte Leiste zeigt bewusst nur das Cover als Öffner und den
  // Start/Pause-Knopf. Shuffle, Skip, Wiederholung und alle Texte leben im
  // ausgeklappten Player (PlayerModal).
  const modes = usePlayerModes(client, status)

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

  // Bei stehendem Tisch gibt es nichts zu pausieren: Der Knopf oeffnet die
  // Musterauswahl im grossen Player, statt deaktiviert zu bleiben.
  const playLabel = held ? 'Weiter' : running ? 'Pause' : 'Abspielen'

  return (
    <>
      <div className="player-bar">
        <div className="player-bar__inner">
          <div className="player-body">
            {/* Nur das Cover bleibt als dezentaler Öffner für den großen Player. */}
            <button
              type="button"
              className="player-cover-button"
              onClick={() => setModal('player')}
              aria-label="Player öffnen"
            >
              {file ? (
                <PatternThumb client={client} path={file} label={`Muster ${title}`} size={40} />
              ) : (
                <span className="player-cover" aria-hidden="true" />
              )}
            </button>

            <div className="player-actions">
              <button
                type="button"
                className="icon-button player-play"
                aria-label={playLabel}
                title={error ?? playLabel}
                disabled={busy !== null}
                onClick={() => {
                  if (!held && !running) {
                    setModal('player')
                    return
                  }
                  void act(playLabel, () => (held ? client.resume() : client.pause()))
                }}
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
