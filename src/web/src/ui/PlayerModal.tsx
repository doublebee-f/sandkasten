// Grosse Player-Ansicht im Spotify-Stil.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerModal.svelte
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerControls.svelte
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerQueue.svelte
// Uebernommen: grosse Cover-Flaeche, Titel/Playlist-Zeile, Fortschritt,
// runde Transport-Knoepfe und Queue-Ansicht mit aktuellem und naechstem Muster.
// Angepasst: React; das Cover zeigt dasselbe Vorschaubild wie die
// Musterliste (SD-PNG oder statisches Relief) - keine Live-Kugel. Die
// Live-Anzeige bleibt im Steuerungs-Tab. Die Firmware liefert keinen echten
// Suchlauf und kein "vorheriges" Muster, daher gibt es Stop/Weiter statt eines
// vorgetaeuschten Zurueckspulens.
// Erweitert (Eigenentwicklung): Shuffle als eigener Toggle und Wiederholung
// wie in der Leiste, beide gleichzeitig aktivierbar (`ST-026`, `ST-035`).

import { useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { useTableAction } from '../hooks/useTableAction'
import { useSmoothProgress } from '../hooks/useSmoothProgress'
import { RepeatIcon, ShuffleIcon } from './PlayerModeIcons'
import { PatternThumb } from './PatternThumb'
import { playlistLabel, repeatLabel } from './playerModes'
import type { PlayerModes } from './usePlayerModes'
import { StartSheet } from './StartSheet'

interface PlayerModalProps {
  client: TableClient
  status: SandStatus | null
  refresh: () => void
  /** Shuffle und Wiederholung kommen aus der Player-Leiste. */
  modes: PlayerModes
  onClose: () => void
}

/** Dateiname aus einem Firmware-Pfad wie /sd/patterns/spirale.thr machen. */
function displayName(path: string): string {
  if (!path) return ''
  const name = path.split('/').filter(Boolean).pop() ?? path
  return name.replace(/\.thr$/i, '')
}

/** `/sd/patterns/x.thr` -> `/patterns/x.thr` (Pfad fuer $Sand/Run). */
function runPath(file: string): string {
  if (!file) return ''
  return file.replace(/^\/sd(?=\/)/, '')
}

function formatSeconds(total: number): string {
  if (!Number.isFinite(total) || total < 0) return '0:00'
  const minutes = Math.floor(total / 60)
  const seconds = Math.floor(total % 60)
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export function PlayerModal({ client, status, refresh, modes, onClose }: PlayerModalProps) {
  const [showQueue, setShowQueue] = useState(false)
  /** Blatt "Was abspielen?" – jetzt hier neben der Queue statt in der Leiste. */
  const [startOpen, setStartOpen] = useState(false)
  const { busy, message, run } = useTableAction(refresh)

  const file = status?.file ?? ''
  const title = file ? displayName(file) : 'Kein Muster'
  const running = Boolean(status?.running)
  const held = status?.state === 'Hold'
  const playlist = status?.playlist
  const category = playlist?.active ? `Playlist ${playlistLabel(playlist.name)}` : 'Polar Sandbox'

  // Weicher Fortschritt (zwischen den Abfragen hochgerechnet).
  const progress = useSmoothProgress(status) / 100
  const elapsed = status?.elapsed ?? 0
  const total = progress > 0.005 ? elapsed / progress : 0

  const nextName = playlist?.active ? displayName(playlist.next) : ''

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal player-modal" role="dialog" aria-modal="true" aria-labelledby="player-title">
        <div className="player-modal__head">
          <div>
            <p className="eyebrow">{showQueue ? 'Queue' : 'Now playing'}</p>
            <p className="player-modal__category">{category}</p>
          </div>
          <button type="button" className="icon-button" aria-label="Player schließen" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {showQueue ? (
          <section className="queue" aria-label="Wiedergabeliste">
            <div>
              <p className="eyebrow">Wiedergabe</p>
              <h3 className="player-modal__title">Queue</h3>
            </div>

            <button
              type="button"
              className="queue-item queue-item--current"
              disabled={busy !== null || (!running && !held)}
              onClick={() => void run(held ? 'Weiter' : 'Pause', () => (held ? client.resume() : client.pause()))}
            >
              <span className="queue-item__icon" aria-hidden="true">
                ▶
              </span>
              <span className="queue-item__text">
                <span className="queue-item__eyebrow">Aktuelles Muster</span>
                <strong>{title}</strong>
              </span>
              <span className="queue-item__meta">{held ? 'Pausiert' : running ? 'Läuft' : 'Bereit'}</span>
            </button>

            <div className="queue-next">
              <p className="tile__label">Danach</p>
              {nextName ? (
                <button
                  type="button"
                  className="queue-item"
                  disabled={busy !== null}
                  onClick={() => void run('Nächstes Muster', () => client.skipPlaylist())}
                >
                  <span className="queue-item__icon queue-item__icon--next" aria-hidden="true">
                    +
                  </span>
                  <span className="queue-item__text">
                    <strong>{nextName}</strong>
                    <span className="queue-item__eyebrow">
                      Platz {playlist ? playlist.index + 2 : 2} von {playlist?.total ?? 0}
                    </span>
                  </span>
                  <span className="queue-item__meta">Start</span>
                </button>
              ) : (
                <p className="queue-empty">
                  {playlist?.active
                    ? `Letztes Muster der Playlist${playlist.last ? ` (vorher: ${displayName(playlist.last)})` : ''}.`
                    : 'Keine Playlist aktiv – ein einzelnes Muster hat kein Danach.'}
                </p>
              )}
            </div>

            {playlist?.active && (
              <button
                type="button"
                className="touch-button touch-button--danger"
                disabled={busy !== null}
                onClick={() => void run('Playlist stoppen', () => client.stopPlaylist())}
              >
                ■ Playlist stoppen
              </button>
            )}

            <button type="button" className="touch-button" onClick={() => setShowQueue(false)}>
              Zurück zum Player
            </button>
          </section>
        ) : (
          <section className="player-modal__body">
            <div className="player-cover-large">
              {file ? (
                <PatternThumb
                  client={client}
                  path={file}
                  label={`Vorschaubild ${title}`}
                  className="player-cover-large__thumb"
                />
              ) : (
                <div className="player-cover-large__empty" aria-hidden="true" />
              )}
            </div>

            <div className="player-modal__meta">
              <h2 id="player-title" className="player-modal__title">
                {title}
              </h2>
              <p className="player-modal__subtitle">
                {playlist?.active
                  ? `${playlistLabel(playlist.name)} · Muster ${playlist.index + 1} von ${playlist.total}`
                  : 'Polar Sandbox'}
                {nextName ? ` · Als Nächstes ${nextName}` : ''}
              </p>
            </div>

            <div className="player-modal__progress">
              <div
                className="progress-track progress-track--large"
                role="progressbar"
                aria-label="Fortschritt des Musters"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
              >
                <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
              </div>
              <div className="player-modal__times">
                <span>{status?.progress !== undefined && status.progress < 0 ? 'Clear-Muster' : formatSeconds(elapsed)}</span>
                <span>{Math.round(progress * 100)} %</span>
                <span>{total > 0 ? formatSeconds(total) : '–:––'}</span>
              </div>
            </div>

            <div className="player-transport">
              <button
                type="button"
                className={`icon-button icon-button--large${modes.shuffleOn ? ' icon-button--active' : ''}`}
                aria-label="Zufallswiedergabe"
                aria-pressed={modes.shuffleOn}
                title={modes.shuffleOn ? 'Zufall ausschalten' : 'Zufall einschalten'}
                disabled={busy !== null}
                onClick={() => void run('Zufall', modes.toggleShuffle)}
              >
                <ShuffleIcon />
              </button>

              <button
                type="button"
                className="icon-button icon-button--large"
                title="Stop"
                aria-label="Stop"
                disabled={busy !== null || !status}
                onClick={() => void run('Stop', () => client.stop())}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
              </button>

              <button
                type="button"
                className="player-transport__play"
                aria-label={held ? 'Weiter' : running ? 'Pause' : 'Abspielen'}
                disabled={busy !== null || !status || (!running && !held && !file)}
                onClick={() =>
                  void run(held ? 'Weiter' : running ? 'Pause' : 'Abspielen', () => {
                    if (held) return client.resume()
                    if (running) return client.pause()
                    return client.run(runPath(file))
                  })
                }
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
                className="icon-button icon-button--large"
                title="Nächstes Muster"
                aria-label="Nächstes Muster"
                disabled={busy !== null || !nextName}
                onClick={() => void run('Nächstes Muster', () => client.skipPlaylist())}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M16 5h2v14h-2zM6 5v14l9-7-9-7Z" />
                </svg>
              </button>

              <button
                type="button"
                className={`icon-button icon-button--large${modes.repeat !== 'off' ? ' icon-button--active' : ''}`}
                aria-label={`Wiederholung: ${repeatLabel(modes.repeat)}`}
                aria-pressed={modes.repeat !== 'off'}
                title={`Wiederholung: ${repeatLabel(modes.repeat)}`}
                disabled={busy !== null}
                onClick={() => void run('Wiederholung', modes.cycleRepeat)}
              >
                <RepeatIcon mode={modes.repeat} />
              </button>
            </div>

            <div className="player-modal__footer">
              <button type="button" className="touch-button" onClick={() => setStartOpen(true)}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                </svg>
                Was abspielen
              </button>
              <button type="button" className="touch-button" onClick={() => setShowQueue(true)}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M4 6h16M4 12h10M4 18h7M17 16v5m-2.5-2.5h5" strokeLinecap="round" />
                </svg>
                Queue
                {nextName && <span className="player-modal__queue-hint">· {nextName}</span>}
              </button>
            </div>
          </section>
        )}

        {message && <p className={`notice ${message.includes(': ok') ? 'notice--ok' : 'notice--error'}`}>{message}</p>}
      </div>

      {startOpen && (
        <StartSheet
          client={client}
          onClose={() => setStartOpen(false)}
          onStarted={() => {
            refresh()
            onClose()
          }}
        />
      )}
    </div>
  )
}
