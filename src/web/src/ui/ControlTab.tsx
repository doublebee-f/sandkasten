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
import { useSandStyle } from '../hooks/useSandStyle'
import { useTableAction } from '../hooks/useTableAction'
import { useSmoothProgress } from '../hooks/useSmoothProgress'
import { LedEditor } from './LedEditor'
import { effectLabel } from './ledOptions'
import { SandBed } from './SandBed'
import { resetSandStyle, SAND_STYLE_RANGES, setSandStyle } from './sandStyle'
import type { SandStyle } from './sandStyle'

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

/** Regler der Sand-Optik (nur Anzeige, keine Firmware-Parameter). */
const SAND_CONTROLS: Array<{ key: keyof SandStyle; label: string; hint: string }> = [
  { key: 'grooveDepth', label: 'Rillentiefe', hint: 'Wie tief die Kugel den Sand eindrückt.' },
  { key: 'grooveStrength', label: 'Rillenstärke', hint: 'Wie schnell eine Stelle ihre Endtiefe erreicht.' },
  { key: 'rimHeight', label: 'Wallhöhe', hint: 'Wie hoch der Sand neben der Furche liegt.' },
  { key: 'rimWidth', label: 'Wallbreite', hint: 'Wie weit der Wall nach aussen reicht.' },
  { key: 'ballRadius', label: 'Kugelgröße', hint: 'Breite von Furche und Wall zusammen.' },
  { key: 'contrast', label: 'Relief-Kontrast', hint: 'Stärke der Schattierung im Sand.' },
]

function formatSandValue(key: keyof SandStyle, value: number): string {
  if (key === 'ballRadius') return `${value.toFixed(2)}×`
  if (key === 'grooveDepth') return `${Math.round(value * 100)} %`
  if (key === 'contrast') return value.toFixed(1)
  return value.toFixed(key === 'rimHeight' ? 3 : 2)
}

export function ControlTab({ client, status, error, lastUpdated, refresh }: ControlTabProps) {
  const { busy, message, run, setMessage } = useTableAction(refresh)
  const [speedModalOpen, setSpeedModalOpen] = useState(false)
  const [ledOpen, setLedOpen] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [sandOpen, setSandOpen] = useState(false)
  const [feed, setFeed] = useState(500)
  const pendingFeed = useRef<number | null>(null)
  const feedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const state = status?.state ?? 'Offline'
  const held = state === 'Hold'
  const active = Boolean(status?.running)
  // Weicher Fortschritt: der Balken springt nicht mehr im Sekundentakt.
  const progressPercent = useSmoothProgress(status)
  const sandStyle = useSandStyle()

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

  function changeSandValue<K extends keyof SandStyle>(key: K, value: number) {
    setSandStyle({ [key]: value } as Pick<SandStyle, K>)
  }

  return (
    <section className="tab-panel" aria-label="Steuerung">
      <div className="sandbed-card">
        <SandBed
          theta={status?.theta}
          rho={status?.rho}
          running={active}
          held={held}
          filename={status?.file}
          client={client}
          progress={progressPercent / 100}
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
        {/* Status und LED stecken in der Anzeige - so bleibt der Bildschirm
            frei von Kacheln. */}
        <div className="sandbed-card__actions">
          <button
            type="button"
            className="icon-button"
            aria-label="Status anzeigen"
            title="Status"
            onClick={() => setStatusOpen(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5M12 7.6v.6" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="LED-Steuerung öffnen"
            title="LED"
            onClick={() => setLedOpen(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path
                d="M9 18h6M10 21h4M8.5 14.5a6 6 0 1 1 7 0c-.9.7-1.5 1.5-1.5 2.5h-4c0-1-.6-1.8-1.5-2.5Z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M12 3v1M4.9 5.9l.7.7M19.1 5.9l-.7.7" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Sand-Optik einstellen"
            title="Sand-Optik"
            onClick={() => setSandOpen(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 7h10M18 7h2M4 17h2M10 17h10" strokeLinecap="round" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="8" cy="17" r="2" />
            </svg>
          </button>
        </div>
      </div>

      {/* Transport-Leiste wie beim Kassettenrecorder: nur Symbole. */}
      <div className="transport">
        <button
          type="button"
          className="transport__key transport__key--play"
          aria-label={held ? 'Weiter' : 'Pause'}
          title={held ? 'Weiter' : 'Pause'}
          disabled={busy !== null || !status?.running}
          onClick={() =>
            void run(held ? 'Weiter' : 'Pause', () => (held ? client.resume() : client.pause()))
          }
        >
          {held ? (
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
          className="transport__key transport__key--stop"
          aria-label="Stop"
          title="Stop"
          disabled={busy !== null || !status}
          onClick={() => void run('Stop', () => client.stop())}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="6" width="12" height="12" rx="2" />
          </svg>
        </button>
        <button
          type="button"
          className="transport__key"
          aria-label="Homing"
          title="Home"
          disabled={busy !== null || !status || active}
          onClick={() => void run('Homing', () => client.home())}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 11.5 12 4l8 7.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M6.5 10.5V20h11v-9.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button
          type="button"
          className="transport__key"
          aria-label="Unlock"
          title="Unlock"
          disabled={busy !== null || !status}
          onClick={() => void run('Unlock', () => client.command('$X'))}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="5" y="10" width="14" height="10" rx="2.5" />
            <path d="M8 10V7.5a4 4 0 0 1 7.5-2" strokeLinecap="round" />
          </svg>
        </button>
        <button
          type="button"
          className="transport__key"
          aria-label="Status neu laden"
          title="Neu laden"
          disabled={busy !== null}
          onClick={() => {
            setMessage('Status aktualisiert')
            refresh()
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M20 12a8 8 0 1 1-2.6-5.9" strokeLinecap="round" />
            <path d="M20 4v4h-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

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

      {/* Status liegt im Blatt hinter dem "i"-Knopf in der Anzeige. */}
      {statusOpen && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setStatusOpen(false)
          }}
        >
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Status des Tisches"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sheet__grip" aria-hidden="true" />
            <div className="sheet__head">
              <h3>Status</h3>
              <button
                type="button"
                className="icon-button"
                aria-label="Schließen"
                onClick={() => setStatusOpen(false)}
              >
                ✕
              </button>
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
                  <dd>{status.progress < 0 ? 'Clear-Muster' : `${progressPercent.toFixed(1)} %`}</dd>
                  <dt>Laufzeit</dt>
                  <dd>{formatSeconds(status.elapsed)}</dd>
                  <dt>Feed</dt>
                  <dd>
                    {status.feed} mm/min ({status.feed_override} %)
                  </dd>
                  <dt>LED</dt>
                  <dd>
                    {effectLabel(status.led.effect)} · {Math.round((status.led.brightness / 255) * 100)} %
                  </dd>
                  <dt>SD-Karte</dt>
                  <dd>{status.sd_ok ? 'erkannt' : 'fehlt'}</dd>
                </dl>

                <div
                  className="progress-track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progressPercent)}
                >
                  <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
                </div>

                {status.playlist.active && (
                  <p className="notice notice--info">
                    Playlist <strong>{status.playlist.name}</strong>: {status.playlist.index + 1}/
                    {status.playlist.total}
                    {status.playlist.next ? ` · als Nächstes ${status.playlist.next}` : ''}
                  </p>
                )}

                {!status.sd_ok && (
                  <p className="notice notice--error">Keine SD-Karte erkannt – Muster und Playlists fehlen.</p>
                )}
                {status.heap_largest < 20_000 && (
                  <p className="notice notice--error">
                    Wenig Heap ({status.heap_largest} Byte größter Block) – Polling wird gedrosselt.
                  </p>
                )}

                <p className="hint">
                  Zuletzt aktualisiert:{' '}
                  {lastUpdated ? new Date(lastUpdated).toLocaleTimeString('de-DE') : 'warte …'}
                </p>
              </>
            )}

            {message && <p className="notice notice--ok">{message}</p>}
            {error && <p className="notice notice--error">{error}</p>}
          </div>
        </div>
      )}

      {sandOpen && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSandOpen(false)
          }}
        >
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Sand-Optik"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sheet__grip" aria-hidden="true" />
            <div className="sheet__head">
              <h3>Sand-Optik</h3>
              <button type="button" className="icon-button" aria-label="Schließen" onClick={() => setSandOpen(false)}>
                ✕
              </button>
            </div>

            <p className="hint">Nur für die Anzeige – der Tisch zeichnet unverändert weiter.</p>

            {SAND_CONTROLS.map(({ key, label, hint }) => {
              const range = SAND_STYLE_RANGES[key]
              return (
                <div className="sand-setting" key={key}>
                  <div className="sand-setting__row">
                    <span>
                      <strong>{label}</strong>
                      <small>{hint}</small>
                    </span>
                    <span className="sand-setting__value">{formatSandValue(key, sandStyle[key])}</span>
                  </div>
                  <input
                    className="range"
                    type="range"
                    min={range.min}
                    max={range.max}
                    step={range.step}
                    value={sandStyle[key]}
                    aria-label={label}
                    onChange={(event) => changeSandValue(key, Number(event.target.value))}
                  />
                </div>
              )
            })}

            <button type="button" className="touch-button" onClick={resetSandStyle}>
              Werkseinstellung
            </button>
            <button type="button" className="touch-button touch-button--primary" onClick={() => setSandOpen(false)}>
              Fertig
            </button>
          </div>
        </div>
      )}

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
