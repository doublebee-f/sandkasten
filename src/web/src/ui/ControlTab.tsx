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
import { SandPreview } from './SandPreview'
import { Toggle } from './Toggle'
import {
  activeSandPreset,
  applySandPreset,
  resetSandStyle,
  SAND_PRESETS,
  SAND_STYLE_RANGES,
  setSandStyle,
} from './sandStyle'
import type { EnumSandStyleKey, NumericSandStyleKey, SandStyle } from './sandStyle'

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

/** Beschriftung und Erklärung aller Regler der Sand-Optik (nur Anzeige). */
const SAND_CONTROL_LABELS: Record<NumericSandStyleKey, { label: string; hint: string }> = {
  grooveDepth: { label: 'Rillentiefe', hint: 'Wie tief die Kugel den Sand eindrückt.' },
  grooveStrength: { label: 'Rillenstärke', hint: 'Wie schnell eine Stelle ihre Endtiefe erreicht.' },
  grooveEdge: { label: 'Furchenrand', hint: 'Weicher oder schärferer Übergang in die Ebene.' },
  rimHeight: { label: 'Wallhöhe', hint: 'Wie hoch der Sand neben der Furche liegt.' },
  rimWidth: { label: 'Wallbreite', hint: 'Wie weit der Wall nach aussen reicht.' },
  rimStrength: { label: 'Wall-Stärke', hint: 'Eigene Geschwindigkeit des Walls, unabhängig von der Furche.' },
  ballRadius: { label: 'Kugelgröße', hint: 'Breite von Furche und Wall zusammen.' },
  ballShadow: { label: 'Kugelschatten', hint: 'Stärke des Kontaktschattens unter der Kugel.' },
  liveLineFactor: { label: 'Live-Linienbreite', hint: 'Dickere oder feinere Spur im laufenden Sandbett.' },
  followTau: { label: 'Kugel-Nachlauf', hint: 'Wie weich die Kugel dem gemeldeten Fortschritt folgt.' },
  relaxation: { label: 'Rückfederung', hint: 'Opt-in: alte Furchen verblassen langsam statt zu bleiben.' },
  previewLineFactor: { label: 'Vorschau-Linienbreite', hint: 'Feinere oder kräftigere Linien in Bildern und Kacheln.' },
  previewSupersample: { label: 'Vorschau-Überabtastung', hint: 'Mehr Zellen für feine Linien – kostet Zeit und Speicher.' },
  previewFieldMax: { label: 'Vorschau-Feldmaximum', hint: 'Obergrenze der Feldkante statischer Bilder.' },
  contrast: { label: 'Relief-Kontrast', hint: 'Stärke der Schattierung im Sand.' },
  colorGain: { label: 'Farbsättigung', hint: 'Kräftigere oder blassere Sandtöne.' },
  toneGamma: { label: 'Tonwert-Gamma', hint: 'Tiefen oder helle Flächen betonen.' },
  grainStrength: { label: 'Kornstärke', hint: 'Feine Sandtextur; 0 ergibt eine glatte Fläche.' },
  lightAngle: { label: 'Lichtrichtung', hint: 'Wandert das Licht, ändert sich der Relief-Eindruck.' },
  vignetteStrength: { label: 'Randabdunklung', hint: 'Tiefe am Rand; 0 ergibt eine flache Fläche.' },
}

/** Gruppen halten die viele Regler übersichtlich; die ersten zwei sind offen. */
const SAND_GROUPS: Array<{ title: string; hint: string; keys: NumericSandStyleKey[] }> = [
  {
    title: 'Furche & Wall',
    hint: 'Form der Spur. Diese Werte bestimmen, wie plastisch eine Furche wirkt.',
    keys: ['grooveDepth', 'grooveStrength', 'grooveEdge', 'rimHeight', 'rimWidth', 'rimStrength'],
  },
  {
    title: 'Farbe & Relief',
    hint: 'Farbrampe, Korn und Beleuchtung – der schnellste Weg zu einem neuen Stil.',
    keys: ['contrast', 'colorGain', 'toneGamma', 'grainStrength', 'lightAngle', 'vignetteStrength'],
  },
  {
    title: 'Kugel & Bewegung',
    hint: 'Marker und Feintuning des laufenden Sandbetts.',
    keys: ['ballRadius', 'ballShadow', 'liveLineFactor', 'followTau', 'relaxation'],
  },
  {
    title: 'Statische Vorschau',
    hint: 'Nur für Kacheln, Studio-Vorschau und das PNG auf der SD-Karte.',
    keys: ['previewLineFactor', 'previewSupersample', 'previewFieldMax'],
  },
]

/** Auswahlfelder für Werte mit festen Möglichkeiten. */
const SAND_SELECTS: Array<{
  key: EnumSandStyleKey
  label: string
  hint: string
  options: Array<{ value: string; label: string }>
}> = [
  {
    key: 'palette',
    label: 'Sandfarbe',
    hint: 'Warm, neutral, hell oder dunkel.',
    options: [
      { value: 'warm', label: 'Warm (Original)' },
      { value: 'neutral', label: 'Neutral' },
      { value: 'hell', label: 'Hell' },
      { value: 'dunkel', label: 'Dunkel' },
    ],
  },
  {
    key: 'rimProfile',
    label: 'Wall-Profil',
    hint: 'Sinusförmig, flaches Plateau oder spitze Kante.',
    options: [
      { value: 'sinus', label: 'Sinus' },
      { value: 'flach', label: 'Flach' },
      { value: 'spitz', label: 'Spitz' },
    ],
  },
  {
    key: 'ballStyle',
    label: 'Kugel-Darstellung',
    hint: 'Metallisch, flach oder ganz ohne Marker.',
    options: [
      { value: 'metall', label: 'Metall' },
      { value: 'flach', label: 'Flach' },
      { value: 'aus', label: 'Aus' },
    ],
  },
  {
    key: 'smoothingQuality',
    label: 'Skalierungsqualität',
    hint: 'Weiche oder kantigere Verkleinerung der Vorschau.',
    options: [
      { value: 'low', label: 'Schnell' },
      { value: 'medium', label: 'Mittel' },
      { value: 'high', label: 'Weich' },
    ],
  },
]

function formatSandValue(key: NumericSandStyleKey, value: number): string {
  if (key === 'grooveDepth' || key === 'vignetteStrength') return `${Math.round(value * 100)} %`
  if (key === 'lightAngle') return `${Math.round(value)}°`
  if (key === 'previewSupersample') return `${value}×`
  if (key === 'previewFieldMax') return `${value} px`
  if (key === 'contrast') return value.toFixed(1)
  if (key === 'rimHeight' || key === 'relaxation') return value.toFixed(3)
  if (key === 'followTau') return `${value.toFixed(2)} s`
  return value.toFixed(2)
}

/**
 * Kleine Beispielspirale fuer die Stilprobe.
 *
 * Eigenentwicklung (keine Portierung): Ohne laufendes Muster ist das Live-Bett
 * eine ebene Fläche, auf der Formregler wie Rillentiefe oder Wallhöhe nichts zu
 * sehen haben. Die Probe zeigt dieselben Werte an einer festen Spur, damit jede
 * Einstellung sofort sichtbar wird. Die Punkte folgen der Firmware-Konvention
 * (theta nach oben, rho 0..1) und werden von `SandPreview` wie eine echte Datei
 * gezeichnet.
 */
const STYLE_SAMPLE_POINTS = Array.from({ length: 260 }, (_, index) => {
  const t = index / 259
  return { theta: t * Math.PI * 6, rho: 0.04 + t * 0.9 }
})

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

  /** Enum-Auswahl: der Wert kommt aus <select> und ist dort immer eine Zeichenkette. */
  function changeSandEnum(key: EnumSandStyleKey, value: string) {
    setSandStyle({ [key]: value } as Partial<SandStyle>)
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

            {/* Stilprobe: Eine feste Spur macht auch Formwerte sichtbar, wenn
                gerade kein Muster läuft. SandPreview hängt am selben Store wie
                die Regler und zeichnet bei jeder Änderung neu. */}
            <div className="sand-style-probe">
              <div className="sand-style-probe__canvas">
                <SandPreview points={STYLE_SAMPLE_POINTS} label="Stilprobe der Sand-Optik" />
              </div>
              <small>
                <strong>Stilprobe</strong>
                <br />
                Hier siehst du jede Änderung sofort – auch ohne laufendes Muster.
              </small>
            </div>

            <div className="sand-presets" role="group" aria-label="Sand-Stil-Presets">
              {SAND_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`sand-preset${activeSandPreset() === preset.id ? ' sand-preset--on' : ''}`}
                  aria-pressed={activeSandPreset() === preset.id}
                  title={preset.hint}
                  onClick={() => applySandPreset(preset.id)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="hint">
              Presets setzen die Stilwerte auf einmal. Danach lassen sich einzelne Regler weiter anpassen.
            </p>

            <div className="sand-selects">
              {SAND_SELECTS.map((select) => (
                <label className="field" key={select.key}>
                  <span>{select.label}</span>
                  <select
                    value={String(sandStyle[select.key])}
                    onChange={(event) => changeSandEnum(select.key, event.target.value)}
                  >
                    {select.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <small>{select.hint}</small>
                </label>
              ))}
            </div>

            {SAND_GROUPS.map((group, index) => (
              <details className="sand-group" key={group.title} open={index < 2}>
                <summary>{group.title}</summary>
                <p className="hint">{group.hint}</p>
                {group.keys.map((key) => {
                  const range = SAND_STYLE_RANGES[key]
                  const { label, hint } = SAND_CONTROL_LABELS[key]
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
              </details>
            ))}

            <div className="sand-switches">
              <Toggle
                checked={sandStyle.showPosition}
                onChange={(checked) => changeSandValue('showPosition', checked)}
                label="Position anzeigen"
                description="Gemeldete Position blau, Dateiposition gelb – Abweichung zeigt Kalibrierungsbedarf."
              />
              <Toggle
                checked={sandStyle.highResolution}
                onChange={(checked) => changeSandValue('highResolution', checked)}
                label="Hohe Auflösung"
                description="Live-Bett mit Vorschau-Auflösung zeichnen; kostet deutlich mehr Rechenzeit."
              />
            </div>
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
