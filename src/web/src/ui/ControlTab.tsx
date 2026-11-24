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
import type { NumericSandStyleKey, SandStyle } from './sandStyle'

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

/** Zustandsfarbe des Statuspunkts in der Live-Anzeige. */
function stateTone(state: string): string {
  if (state === 'Idle') return 'idle'
  if (state === 'Hold') return 'hold'
  if (state === 'Alarm' || state === 'ConfigAlarm') return 'alarm'
  if (state === 'Run' || state === 'Cycle' || state === 'Home' || state === 'Jog') return 'busy'
  return 'offline'
}

/** Regler der Sand-Optik (nur Anzeige, keine Firmware-Parameter). */
const SAND_CONTROLS: Array<{ key: NumericSandStyleKey; label: string; hint: string }> = [
  { key: 'grooveDepth', label: 'Rillentiefe', hint: 'Wie tief die Kugel den Sand eindrückt.' },
  { key: 'grooveStrength', label: 'Rillenstärke', hint: 'Wie schnell eine Stelle ihre Endtiefe erreicht.' },
  { key: 'rimHeight', label: 'Wallhöhe', hint: 'Wie hoch der Sand neben der Furche liegt.' },
  { key: 'rimWidth', label: 'Wallbreite', hint: 'Wie weit der Wall nach aussen reicht.' },
  { key: 'ballRadius', label: 'Kugelgröße', hint: 'Breite von Furche und Wall zusammen.' },
  { key: 'contrast', label: 'Relief-Kontrast', hint: 'Stärke der Schattierung im Sand.' },
]

function formatSandValue(key: NumericSandStyleKey, value: number): string {
  if (key === 'ballRadius') return `${value.toFixed(2)}×`
  if (key === 'grooveDepth') return `${Math.round(value * 100)} %`
  if (key === 'contrast') return value.toFixed(1)
  return value.toFixed(key === 'rimHeight' ? 3 : 2)
}

export function ControlTab({ client, status, error, lastUpdated, refresh }: ControlTabProps) {
  const { busy, message, run, setMessage } = useTableAction(refresh)
  const [ledOpen, setLedOpen] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  // Die Sand-Optik steht direkt neben der Anzeige und ist standardmaessig offen.
  const [sandOpen, setSandOpen] = useState(true)
  const [feed, setFeed] = useState(500)
  const pendingFeed = useRef<number | null>(null)
  const feedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const state = status?.state ?? (error ? 'Offline' : 'Verbinde …')
  const online = Boolean(status) && !error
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

  function closeStatusSheet() {
    if (feedTimer.current) {
      clearTimeout(feedTimer.current)
      feedTimer.current = null
    }
    if (pendingFeed.current !== null) void commitFeed(pendingFeed.current)
    setStatusOpen(false)
  }

  function changeSandValue<K extends keyof SandStyle>(key: K, value: SandStyle[K]) {
    setSandStyle({ [key]: value } as Pick<SandStyle, K>)
  }

  return (
    <section className="tab-panel" aria-label="Steuerung">
      {/* Anzeige und Regler stehen in einem Raster: so bleibt das Sandbett
          zusammen mit seinen Parametern sichtbar, ohne ein Modal zu oeffnen. */}
      <div className="sandbed-layout">
        <div className="sandbed-card">
          {/* Der Verbindungspunkt sitzt jetzt in der Live-Anzeige statt in einer
              eigenen Kopfzeile. Nur bei Auffälligkeiten steht ein Text dabei. */}
          <span
            className={`status-dot status-dot--${online ? stateTone(state) : 'offline'}`}
            title={state}
            role="status"
            aria-label={`Status: ${state}`}
          >
            {state !== 'Idle' && state !== 'Run' && <span className="status-dot__label">{state}</span>}
          </span>
          <SandBed
            theta={status?.theta}
            rho={status?.rho}
            running={active}
            held={held}
            filename={status?.file}
            client={client}
            progress={progressPercent / 100}
            debug={sandStyle.showPosition}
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
              aria-label={sandOpen ? 'Sand-Optik ausblenden' : 'Sand-Optik einblenden'}
              aria-expanded={sandOpen}
              aria-controls="sandbed-controls"
              title="Sand-Optik"
              onClick={() => setSandOpen((open) => !open)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 7h10M18 7h2M4 17h2M10 17h10" strokeLinecap="round" />
                <circle cx="16" cy="7" r="2" />
                <circle cx="8" cy="17" r="2" />
              </svg>
            </button>
          </div>
        </div>

        {/* Inline-Panel statt Modal: die Regler bleiben neben dem Sandbett
            sichtbar. Der Regler-Knopf in der Anzeige blendet es ein/aus. */}
        {sandOpen && (
          <aside className="sandbed-controls" id="sandbed-controls" aria-label="Sand-Optik">
            <div className="sandbed-controls__head">
              <h3>Sand-Optik</h3>
              <button
                type="button"
                className="icon-button"
                aria-label="Sand-Optik ausblenden"
                title="Ausblenden"
                onClick={() => setSandOpen(false)}
              >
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

            <button
              type="button"
              className={`touch-button ${sandStyle.showPosition ? 'touch-button--primary' : ''}`}
              aria-pressed={sandStyle.showPosition}
              onClick={() => changeSandValue('showPosition', !sandStyle.showPosition)}
            >
              Position anzeigen: {sandStyle.showPosition ? 'Ein' : 'Aus'}
            </button>
            <p className="hint">
              Zeigt die gemeldete Kugelposition (blau) und die aus der Musterdatei
              abgeleitete Position (gelb). Weichen beide ab, stimmen Datei und
              Tisch nicht überein oder der Nullpunkt muss nachgezogen werden.
            </p>
            <button
              type="button"
              className={`touch-button ${sandStyle.highResolution ? 'touch-button--primary' : ''}`}
              aria-pressed={sandStyle.highResolution}
              onClick={() => changeSandValue('highResolution', !sandStyle.highResolution)}
            >
              Hohe Auflösung: {sandStyle.highResolution ? 'Ein' : 'Aus'}
            </button>
            <p className="hint">
              Zeichnet das laufende Sandbett mit der Auflösung der statischen
              Vorschau und dünneren Linien. Braucht deutlich mehr Rechenzeit je
              Frame – auf schwachen Geräten kann die Animation ruckeln.
            </p>
            <button type="button" className="touch-button" onClick={resetSandStyle}>
              Werkseinstellung
            </button>
          </aside>
        )}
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
          title={active || held ? 'Home (stoppt das Muster)' : 'Home'}
          disabled={busy !== null || !status}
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

      {/* Status liegt im Blatt hinter dem "i"-Knopf in der Anzeige. */}
      {statusOpen && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeStatusSheet()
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
                onClick={closeStatusSheet}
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

                {/* Feed gehoert zu den Feineinstellungen hinter dem "i". */}
                <div className="status-feed">
                  <div className="field__row">
                    <span className="hint">Feed</span>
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
                  <p className="hint">Gilt sofort für die laufende Bewegung.</p>
                </div>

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

      {ledOpen && (
        <LedEditor client={client} status={status} onClose={() => setLedOpen(false)} onChanged={refresh} />
      )}

    </section>
  )
}
