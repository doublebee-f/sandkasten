// Steuerungs-Tab: Live-Sandbett, Geschwindigkeit, LED-Editor und die wichtigsten Befehle.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte
// Uebernommen: Sandbett-Karte mit θ/ρ-Anzeige, Speed-Kachel mit Modal, grosse
// Touch-Knoepfe, Status-/Fortschrittsbereich, LED-Kachel mit Modal.
// Angepasst: React statt Svelte; nur die in unserer Firmware vorhandenen
// /sand_*-Routen. Der LED-Editor ist als eigenes Modal ausgelagert
// (LedEditor.tsx) und arbeitet direkt gegen /sand_led.

import { useEffect, useRef, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { useTableAction } from '../hooks/useTableAction'
import { LedEditor } from './LedEditor'
import { SandBed } from './SandBed'

interface ControlTabProps {
  client: TableClient
  status: SandStatus | null
  error: string | null
  lastUpdated: number | null
  refresh: () => void
}

function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60)
  const seconds = Math.floor(total % 60)
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function stateTone(state: string): string {
  if (state === 'Idle') return 'idle'
  if (state === 'Hold') return 'hold'
  if (state === 'Alarm' || state === 'ConfigAlarm') return 'alarm'
  if (state === 'Run' || state === 'Cycle' || state === 'Home' || state === 'Jog') return 'busy'
  return 'offline'
}

export function ControlTab({ client, status, error, lastUpdated, refresh }: ControlTabProps) {
  const { busy, message, run, setMessage } = useTableAction(refresh)
  const [speedModalOpen, setSpeedModalOpen] = useState(false)
  const [ledOpen, setLedOpen] = useState(false)
  const [feed, setFeed] = useState(500)
  const pendingFeed = useRef<number | null>(null)
  const feedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const state = status?.state ?? 'Offline'
  const held = state === 'Hold'
  const active = Boolean(status?.running)
  const progress = status?.progress ?? 0
  const progressPercent = progress < 0 ? 0 : Math.max(0, Math.min(1, progress)) * 100

  // Status-Feed uebernehmen, solange der Nutzer nicht gerade am Regler zieht.
  useEffect(() => {
    if (!status) return
    if (pendingFeed.current !== null) {
      if (status.feed === pendingFeed.current) pendingFeed.current = null
      return
    }
    if (status.feed > 0) setFeed(status.feed)
  }, [status?.feed])

  // Beim Verlassen des Tabs/Unmounts den letzten Reglerwert noch senden.
  useEffect(
    () => () => {
      if (feedTimer.current) clearTimeout(feedTimer.current)
    },
    [],
  )

  async function commitFeed(value: number) {
    try {
      await client.setFeed(value)
      refresh()
    } catch (err) {
      pendingFeed.current = null
      setFeed(status?.feed ?? value)
      setMessage(`Geschwindigkeit: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  function changeFeed(value: number) {
    setFeed(value)
    pendingFeed.current = value
    if (feedTimer.current) clearTimeout(feedTimer.current)
    feedTimer.current = setTimeout(() => {
      feedTimer.current = null
      if (pendingFeed.current !== null) void commitFeed(pendingFeed.current)
    }, 250)
  }

  function closeSpeedModal() {
    if (feedTimer.current) {
      clearTimeout(feedTimer.current)
      feedTimer.current = null
    }
    if (pendingFeed.current !== null) void commitFeed(pendingFeed.current)
    setSpeedModalOpen(false)
  }

  return (
    <section className="tab-panel" aria-labelledby="control-title">
      <div className="control-topline">
        <div>
          <p className="eyebrow">Steuerung</p>
          <h2 id="control-title" className="panel-title">
            Tisch im Blick
          </h2>
        </div>
        <span className={`status-pill status-pill--${stateTone(state)}`}>{state}</span>
      </div>

      <div className="sandbed-card">
        <SandBed
          theta={status?.theta}
          rho={status?.rho}
          running={active}
          filename={status?.file}
        />
        <div className="metric-stack">
          <div className="metric">
            <p>θ</p>
            <strong>{status ? status.theta.toFixed(2) : '—'}</strong>
          </div>
          <div className="metric">
            <p>ρ</p>
            <strong>{status ? status.rho.toFixed(3) : '—'}</strong>
          </div>
        </div>
      </div>

      <div className="tile-grid">
        <button
          type="button"
          className="tile tile--button"
          onClick={() => setSpeedModalOpen(true)}
          aria-label="Geschwindigkeit einstellen"
        >
          <span className="tile__label">Feed</span>
          <span className="tile__value">
            {feed}
            <small>mm/min</small>
          </span>
          <span className="tile__hint">Einstellen</span>
        </button>

        <div className="tile">
          <span className="tile__label">Fortschritt</span>
          <span className="tile__value">{progress < 0 ? 'Clear' : `${progressPercent.toFixed(0)} %`}</span>
          <span className="tile__meta">{status ? formatSeconds(status.elapsed) : '—'}</span>
        </div>
      </div>

      <button
        type="button"
        className="tile tile--button led-tile"
        onClick={() => setLedOpen(true)}
        aria-label="LED-Steuerung öffnen"
      >
        <span className="tile__label">LED</span>
        <span className="tile__value led-tile__value">
          <span className="led-tile__dot" aria-hidden="true" />
          {status?.led.effect || '–'}
        </span>
        <span className="tile__hint">Farbe, Effekt & Helligkeit</span>
      </button>

      <div className="control-grid control-grid--two">
        <button
          type="button"
          className="touch-button touch-button--primary"
          disabled={busy !== null || !status?.running}
          onClick={() =>
            void run(held ? 'Weiter' : 'Pause', () => (held ? client.resume() : client.pause()))
          }
        >
          {held ? '▶ Weiter' : '❚❚ Pause'}
        </button>
        <button
          type="button"
          className="touch-button touch-button--danger"
          disabled={busy !== null || !status}
          onClick={() => void run('Stop', () => client.stop())}
        >
          ■ Stop
        </button>
      </div>

      <div className="control-grid control-grid--three">
        <button
          type="button"
          className="touch-button"
          disabled={busy !== null || !status || active}
          onClick={() => void run('Homing', () => client.home())}
        >
          ⌂ Home
        </button>
        <button
          type="button"
          className="touch-button"
          disabled={busy !== null || !status}
          onClick={() => void run('Unlock', () => client.command('$X'))}
        >
          Unlock
        </button>
        <button
          type="button"
          className="touch-button"
          disabled={busy !== null}
          onClick={() => {
            setMessage('Status aktualisiert')
            refresh()
          }}
        >
          ⟳ Neu laden
        </button>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Status</p>
            <h2 className="panel-title">Details</h2>
          </div>
          <span className="chip">
            {lastUpdated ? new Date(lastUpdated).toLocaleTimeString('de-DE') : 'warte …'}
          </span>
        </div>

        {!status && !error && <p className="hint">Noch keine Antwort vom Tisch.</p>}

        {status && (
          <>
            <dl className="facts">
              <dt>Datei</dt>
              <dd>
                <code>{status.file || '–'}</code>
              </dd>
              <dt>Fortschritt</dt>
              <dd>{progress < 0 ? 'Clear-Muster' : `${progressPercent.toFixed(1)} %`}</dd>
              <dt>Laufzeit</dt>
              <dd>{formatSeconds(status.elapsed)}</dd>
              <dt>Feed</dt>
              <dd>
                {status.feed} mm/min ({status.feed_override} %)
              </dd>
              <dt>LED</dt>
              <dd>
                {status.led.effect || '–'} · {Math.round((status.led.brightness / 255) * 100)} %
              </dd>
              <dt>SD-Karte</dt>
              <dd>{status.sd_ok ? 'erkannt' : 'fehlt'}</dd>
            </dl>

            <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPercent)}>
              <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
            </div>

            {status.playlist.active && (
              <p className="notice notice--info">
                Playlist <strong>{status.playlist.name}</strong>: {status.playlist.index + 1}/{status.playlist.total}
                {status.playlist.next ? ` · als Nächstes ${status.playlist.next}` : ''}
              </p>
            )}

            {!status.sd_ok && <p className="notice notice--error">Keine SD-Karte erkannt – Muster und Playlists fehlen.</p>}
            {status.heap_largest < 20_000 && (
              <p className="notice notice--error">
                Wenig Heap ({status.heap_largest} Byte größter Block) – Polling wird gedrosselt.
              </p>
            )}
          </>
        )}

        {message && <p className={`notice ${message.includes(': ok') ? 'notice--ok' : 'notice--error'}`}>{message}</p>}
        {error && <p className="notice notice--error">{error}</p>}
      </div>

      {ledOpen && (
        <LedEditor client={client} status={status} onClose={() => setLedOpen(false)} onChanged={refresh} />
      )}

      {speedModalOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeSpeedModal()
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="speed-title">
            <div className="modal__head">
              <div>
                <p className="eyebrow">Motorsteuerung</p>
                <h2 id="speed-title" className="modal__title">
                  Geschwindigkeit
                </h2>
              </div>
              <button type="button" className="icon-button" aria-label="Geschwindigkeit schließen" onClick={closeSpeedModal}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="modal__body">
              <div className="field__row">
                <span className="hint">Feedrate</span>
                <strong className="speed-value">{feed} mm/min</strong>
              </div>
              <input
                className="range"
                type="range"
                min={50}
                max={1500}
                step={50}
                value={feed}
                aria-label="Feedrate in mm pro Minute"
                onChange={(event) => changeFeed(Number(event.target.value))}
              />
              <div className="range-labels">
                <span>Langsam</span>
                <span>Schnell</span>
              </div>
              <button type="button" className="touch-button touch-button--primary" onClick={closeSpeedModal}>
                Übernehmen
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
