// Hardware- und App-Testbereich in den Einstellungen.
//
// Eigenentwicklung: Der Bereich bündelt die Diagnose-Routen der Firmware und
// die Bewegungs-/LED-/SD-Befehle, die fuer die Inbetriebnahme des echten
// Tisches gebraucht werden. Bewusst sind alle bewegenden Aktionen hinter
// einer eigenen Freigabe und dem Zustand `Idle` verriegelt: `soft_limits`
// ist aus, ein Crash-Home faehrt blind gegen den Anschlag und die Firmware
// kennt keine Not-Aus-Logik ueber die Steuerung.
//
// Vertrag: docs/firmware/API.md und docs/firmware/COMMANDS.md.

import { useEffect, useRef, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import type { ConnectionMode } from '../connection'
import { makeTestPattern, runAppSelfTests, TEST_PATTERN_FILE, TEST_PATTERN_PATH } from '../diagnostics/selfTest'
import type { SelfTestResult } from '../diagnostics/selfTest'
import { effectLabel } from './ledOptions'
import { Toggle } from './Toggle'

interface TestPanelProps {
  client: TableClient
  status: SandStatus | null
  error: string | null
  baseUrl: string
  mode: ConnectionMode
  refresh: () => void
}

interface LogEntry {
  id: number
  time: string
  group: string
  label: string
  ok: boolean
  detail: string
}

interface RouteCheck {
  route: string
  ms: number
  ok: boolean
  detail: string
}

interface LatencyResult {
  count: number
  min: number
  avg: number
  max: number
  failures: number
}

interface PotiResult {
  samples: number
  brightnessMin: number
  brightnessMax: number
  overrideMin: number
  overrideMax: number
}

interface SdCheck {
  patterns: number
  playlists: number
  clearFiles: string[]
}

type LogSource = 'bootlog' | 'log' | 'coredump'

const LOG_LABELS: Record<LogSource, string> = {
  bootlog: 'Boot-Log',
  log: 'Laufendes Log',
  coredump: 'Crash-Report',
}

/** Kurze Checkliste über dem eigentlichen Testbereich. */
const TEST_STEPS: Array<{ title: string; detail: string }> = [
  { title: 'Freigabe', detail: 'Sandbett leeren, Not-Aus erreichbar halten, dann Bewegung freigeben.' },
  { title: 'Verbindung', detail: 'Latenz und API-Routen prüfen, bevor mechanisch etwas passiert.' },
  { title: 'Homing', detail: 'Offset setzen, Referenzfahrt vorbereiten und θ/ρ danach ablesen.' },
  { title: 'LED & Potis', detail: 'Effekte ansehen und die beiden Potis 5 Sekunden beobachten.' },
  { title: 'SD-Karte', detail: 'Muster, Playlists und die drei Clear-Dateien kontrollieren.' },
  { title: 'Protokoll', detail: 'Selbsttest ausführen und das Ergebnis als Textdatei exportieren.' },
]

function timeNow(): string {
  return new Date().toLocaleTimeString('de-DE')
}

/** Anfrage mit Laufzeitmessung (nur fuer die Diagnose-Auswertung). */
async function timed<T>(action: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const start = performance.now()
  const value = await action()
  return { ms: Math.round(performance.now() - start), value }
}

function rangeText(min: number, max: number): string {
  return min === max ? String(min) : `${min} … ${max}`
}

export function TestPanel({ client, status, error, baseUrl, mode, refresh }: TestPanelProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [log, setLog] = useState<LogEntry[]>([])
  const [armed, setArmed] = useState(false)
  const [confirmHome, setConfirmHome] = useState(false)
  const [jogDistance, setJogDistance] = useState(1)
  const [jogFeed, setJogFeed] = useState(200)
  const [homingMode, setHomingMode] = useState('crash')
  const [thetaOffset, setThetaOffset] = useState(0)
  const [gotoTheta, setGotoTheta] = useState(0)
  const [gotoRho, setGotoRho] = useState(0)
  const [feed, setFeed] = useState(status?.feed ?? 500)
  const [brightness, setBrightness] = useState(status?.led.brightness ?? 128)
  const [latency, setLatency] = useState<LatencyResult | null>(null)
  const [routes, setRoutes] = useState<RouteCheck[]>([])
  const [poti, setPoti] = useState<PotiResult | null>(null)
  const [watching, setWatching] = useState(false)
  const [logSource, setLogSource] = useState<LogSource>('bootlog')
  const [logText, setLogText] = useState<string | null>(null)
  const [sdCheck, setSdCheck] = useState<SdCheck | null>(null)
  const [selfTests, setSelfTests] = useState<SelfTestResult[]>([])
  const sequence = useRef(0)
  const watchAbort = useRef(false)

  const state = status?.state ?? (error ? 'Offline' : 'Verbinde …')
  const online = Boolean(status) && !error
  const idle = status?.state === 'Idle'
  const canMove = online && idle && armed && busy === null
  const canUnlock = online && (idle || status?.state === 'Alarm') && busy === null

  useEffect(() => {
    if (status && status.feed > 0) setFeed(status.feed)
  }, [status?.feed])

  useEffect(() => {
    if (status) setBrightness(status.led.brightness)
  }, [status?.led.brightness])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const settings = await client.settings()
        if (cancelled) return
        if (settings['Sand/HomingMode']) setHomingMode(settings['Sand/HomingMode'])
        if (settings['Sand/ThetaOffset'] !== undefined) {
          setThetaOffset(Number(settings['Sand/ThetaOffset']) || 0)
        }
      } catch {
        // Kein Log-Eintrag: der Testbereich ist auch ohne Board nutzbar.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [client])

  useEffect(
    () => () => {
      watchAbort.current = true
    },
    [],
  )

  function addEntry(group: string, label: string, ok: boolean, detail: string) {
    sequence.current += 1
    setLog((previous) =>
      [
        { id: sequence.current, time: timeNow(), group, label, ok, detail },
        ...previous,
      ].slice(0, 100),
    )
  }

  /** Aktion ausfuehren und Ergebnis im Testprotokoll festhalten. */
  async function run(group: string, label: string, action: () => Promise<string>): Promise<boolean> {
    setBusy(label)
    try {
      const detail = await action()
      addEntry(group, label, true, detail)
      return true
    } catch (err) {
      addEntry(group, label, false, err instanceof Error ? err.message : String(err))
      return false
    } finally {
      setBusy(null)
      refresh()
    }
  }

  async function readHomingSettings(): Promise<string> {
    const settings = await client.settings()
    const currentMode = settings['Sand/HomingMode'] ?? 'unbekannt'
    const currentOffset = settings['Sand/ThetaOffset'] ?? 'unbekannt'
    if (currentMode !== 'unbekannt') setHomingMode(currentMode)
    if (currentOffset !== 'unbekannt') setThetaOffset(Number(currentOffset) || 0)
    return `Modus ${currentMode}, Theta-Offset ${currentOffset}°`
  }

  async function testLatency() {
    await run('Verbindung', 'Latenztest (10 Anfragen)', async () => {
      const values: number[] = []
      let failures = 0
      for (let index = 0; index < 10; index++) {
        try {
          const result = await timed(() => client.status())
          values.push(result.ms)
        } catch {
          failures += 1
        }
      }
      if (values.length === 0) throw new Error('Keine Antwort erhalten')
      const result: LatencyResult = {
        count: values.length,
        min: Math.min(...values),
        max: Math.max(...values),
        avg: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
        failures,
      }
      setLatency(result)
      return `${result.count}/10 Antworten, Ø ${result.avg} ms, ${result.failures} Fehler`
    })
  }

  async function testRoutes() {
    await run('Verbindung', 'API-Routen pruefen', async () => {
      const checks: Array<{ route: string; action: () => Promise<unknown> }> = [
        { route: '/sand_status', action: () => client.status() },
        { route: '/sand_settings', action: () => client.settings() },
        { route: '/sand_patterns', action: () => client.patterns() },
        { route: '/sand_playlists', action: () => client.playlists() },
        { route: '/sand_time', action: () => client.time() },
        { route: '/sand_bootlog', action: () => client.bootlog() },
        { route: '/sand_log', action: () => client.log() },
        { route: '/sand_coredump', action: () => client.coredump() },
      ]
      const results: RouteCheck[] = []
      for (const check of checks) {
        try {
          const result = await timed(check.action)
          results.push({ route: check.route, ms: result.ms, ok: true, detail: 'ok' })
        } catch (err) {
          results.push({
            route: check.route,
            ms: -1,
            ok: false,
            detail: err instanceof Error ? err.message : String(err),
          })
        }
      }
      setRoutes(results)
      const okCount = results.filter((result) => result.ok).length
      return `${okCount}/${results.length} Routen erreichbar`
    })
  }

  async function loadLog(source: LogSource) {
    await run('Protokoll', LOG_LABELS[source], async () => {
      const text =
        source === 'bootlog'
          ? await client.bootlog()
          : source === 'log'
            ? await client.log()
            : JSON.stringify(await client.coredump(), null, 2)
      setLogSource(source)
      setLogText(text || '(leer)')
      return `${text.length} Zeichen`
    })
  }

  async function copyLog() {
    if (!logText) return
    await run('Protokoll', 'Protokoll kopieren', async () => {
      if (typeof navigator === 'undefined' || !navigator.clipboard) {
        throw new Error('Zwischenablage nicht verfuegbar')
      }
      await navigator.clipboard.writeText(logText)
      return 'in Zwischenablage kopiert'
    })
  }

  async function checkSd() {
    await run('SD-Karte', 'SD-Inhalt pruefen', async () => {
      const [patterns, playlists] = await Promise.all([client.patterns(), client.playlists()])
      const names = patterns.map((path) => path.split('/').pop() ?? path)
      const required = ['clear_from_in.thr', 'clear_from_out.thr', 'clear_sideway.thr']
      const clearFiles = required.filter((name) => names.includes(name))
      setSdCheck({ patterns: patterns.length, playlists: playlists.length, clearFiles })
      const missing = required.filter((name) => !clearFiles.includes(name))
      return `${patterns.length} Muster, ${playlists.length} Playlists, Clear-Dateien: ${clearFiles.length}/3${
        missing.length ? ` (fehlt: ${missing.join(', ')})` : ''
      }`
    })
  }

  async function uploadTestPattern() {
    await run('SD-Karte', 'Testmuster hochladen', async () => {
      const answer = await client.upload(TEST_PATTERN_PATH, makeTestPattern())
      if (answer.error) throw new Error(answer.error.message)
      return TEST_PATTERN_PATH
    })
    await checkSd()
  }

  async function startTestPattern() {
    if (!canMove) return
    await run('Bewegung', 'Testmuster starten', async () => client.run(TEST_PATTERN_PATH, 'none'))
  }

  async function deleteTestPattern() {
    await run('SD-Karte', 'Testmuster loeschen', async () => {
      const answer = await client.deleteFile('/patterns', TEST_PATTERN_FILE)
      if (answer.error) throw new Error(answer.error.message)
      return TEST_PATTERN_FILE
    })
    await checkSd()
  }

  async function jog(axis: 'X' | 'Y', sign: number) {
    if (!canMove) return
    const distance = Math.abs(jogDistance)
    if (!(distance > 0) || !(jogFeed > 0)) {
      addEntry('Bewegung', 'Jog', false, 'Entfernung und Vorschub müssen größer als 0 sein')
      return
    }
    const signed = (sign * distance).toFixed(3)
    await run('Bewegung', `Jog ${axis}${signed}`, () => client.command(`$J=G91 ${axis}${signed} F${Math.round(jogFeed)}`))
  }

  async function gotoPosition(theta: number, rho: number) {
    if (!canMove) return
    await run('Bewegung', `Position θ=${theta.toFixed(2)} ρ=${rho.toFixed(2)}`, () =>
      client.goto(theta, rho),
    )
  }

  async function homeTable() {
    if (!canMove) return
    setConfirmHome(false)
    await run('Bewegung', 'Referenzfahrt', async () => {
      const answer = await client.home()
      return `${answer} – danach θ/ρ und Homing-Offset pruefen`
    })
  }

  async function watchPotis() {
    if (watching) return
    watchAbort.current = false
    setWatching(true)
    setPoti(null)
    const brightnessValues: number[] = []
    const overrideValues: number[] = []
    try {
      for (let index = 0; index < 35 && !watchAbort.current; index++) {
        const current = await client.status()
        brightnessValues.push(current.led?.brightness ?? 0)
        overrideValues.push(current.feed_override ?? 0)
        await new Promise((resolve) => setTimeout(resolve, 150))
      }
      const result: PotiResult = {
        samples: brightnessValues.length,
        brightnessMin: Math.min(...brightnessValues),
        brightnessMax: Math.max(...brightnessValues),
        overrideMin: Math.min(...overrideValues),
        overrideMax: Math.max(...overrideValues),
      }
      setPoti(result)
      const moved =
        result.brightnessMax > result.brightnessMin || result.overrideMax > result.overrideMin
      addEntry(
        'Potis',
        'Poti-Beobachtung (5 s)',
        moved,
        moved ? 'Änderung erkannt – Potis wirken' : 'Keine Änderung – Potis gedreht? ADC aktiv?',
      )
    } catch (err) {
      addEntry('Potis', 'Poti-Beobachtung (5 s)', false, err instanceof Error ? err.message : String(err))
    } finally {
      watchAbort.current = true
      setWatching(false)
      refresh()
    }
  }

  function exportProtocol() {
    const lines = [
      `Sandtisch-Testprotokoll ${new Date().toISOString()}`,
      `Ziel: ${baseUrl || 'gleiche Origin'} (${mode})`,
      `Board: ${status ? `${status.hostname} / ${status.fw} / ${status.mcu}` : 'nicht erreichbar'}`,
      '',
      'Selbsttests:',
      ...selfTests.map((result) => `  ${result.ok ? 'OK  ' : 'FAIL'} ${result.label}: ${result.detail}`),
      '',
      'Routen:',
      ...routes.map((result) => `  ${result.ok ? 'OK  ' : 'FAIL'} ${result.route} (${result.ms} ms): ${result.detail}`),
      '',
      'Ereignisse:',
      ...[...log].reverse().map(
        (entry) => `  [${entry.time}] ${entry.ok ? 'OK  ' : 'FAIL'} ${entry.group} / ${entry.label}: ${entry.detail}`,
      ),
    ]
    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `sandtisch-testprotokoll-${new Date().toISOString().slice(0, 10)}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
    addEntry('Protokoll', 'Export', true, anchor.download)
  }

  return (
    <>
      <div className="panel test-intro">
        <div className="panel-heading">
          <h2 className="panel-title">Prototyptesting</h2>
          <span className={`chip ${online ? 'good' : 'bad'}`}>{state}</span>
        </div>
        <p className="hint">
          Der Testbereich ist vom Normalbetrieb getrennt. Arbeite die Punkte unten in dieser Reihenfolge ab;
          jede Gruppe lässt sich aufklappen. Bewegende Aktionen bleiben erst nach Freigabe und nur im Zustand{' '}
          <em>Idle</em> aktiv.
        </p>
        <ol className="test-steps">
          {TEST_STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="test-steps__number">{String(index + 1).padStart(2, '0')}</span>
              <span>
                <strong>{step.title}</strong>
                <small>{step.detail}</small>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <details className="test-section" open>
        <summary>
          <span>01 · Freigabe & Status</span>
          <span className="chip">vor jeder Bewegung</span>
        </summary>
        <div className="panel test-panel">
        <div className="panel-heading">
          <h2 className="panel-title">Hardware-Testbereich</h2>
          <span className={`chip ${online ? 'good' : 'bad'}`}>{state}</span>
        </div>
        <p className="notice notice--error">
          <strong>Vor jeder Bewegung:</strong> Sandbett freiräumen, Netzschalter (Not-Aus) erreichbar halten
          und Mittelanschlag prüfen. Die Firmware begrenzt den Weg nicht (`soft_limits: false`).
        </p>
        {error && <p className="notice notice--error">{error}</p>}
        <Toggle
          className="test-arm"
          danger
          checked={armed}
          onChange={setArmed}
          label="Bewegung freigeben"
          description="Erst nach dieser Freigabe sind Jog, Homing, Goto und Musterstart aktiv."
        />
        <dl className="facts">
          <dt>Maschine</dt>
          <dd>{status ? `${status.hostname || '–'} · ${status.fw}` : 'nicht erreichbar'}</dd>
          <dt>Kinematik</dt>
          <dd>{status?.kinematics ?? '–'}</dd>
          <dt>Position</dt>
          <dd>
            θ {status ? status.theta.toFixed(2) : '–'} rad · ρ {status ? status.rho.toFixed(3) : '–'}
          </dd>
          <dt>Letzter Reset</dt>
          <dd>{status?.last_reset ?? '–'}</dd>
        </dl>
        <div className="button-row">
          <button type="button" className="touch-button" onClick={refresh} disabled={!online}>
            Status neu laden
          </button>
          <button
            type="button"
            className="touch-button touch-button--danger"
            onClick={() => void run('Bewegung', 'Stopp', () => client.stop())}
            disabled={!online || busy !== null}
          >
            Stopp
          </button>
          <button
            type="button"
            className="touch-button"
            onClick={() => void run('Bewegung', 'Freigabe ($X)', () => client.command('$X'))}
            disabled={!canUnlock}
          >
            Unlock ($X)
          </button>
        </div>
        {!armed && <p className="hint">Bewegungsaktionen sind aktuell gesperrt.</p>}
        </div>
      </details>

      <details className="test-section" open>
        <summary>
          <span>02 · Verbindung & Protokolle</span>
          <span className="chip">rein lesend</span>
        </summary>
        <p className="hint">
          Zuerst prüfen, ob der Tisch antwortet und alle Routen erreichbar sind. Logs können anschließend
          kopiert oder exportiert werden.
        </p>
        <div className="panel test-panel">
        <div className="panel-heading">
          <h2 className="panel-title">Verbindung & Protokolle</h2>
        </div>
        <div className="test-grid">
          <button type="button" className="touch-button" onClick={() => void testLatency()} disabled={!online || busy !== null}>
            Latenz testen
          </button>
          <button type="button" className="touch-button" onClick={() => void testRoutes()} disabled={!online || busy !== null}>
            API-Routen prüfen
          </button>
        </div>
        {latency && (
          <p className="notice notice--info">
            {latency.count} Antworten · min {latency.min} ms · Ø {latency.avg} ms · max {latency.max} ms ·{' '}
            {latency.failures} Fehler
          </p>
        )}
        {routes.length > 0 && (
          <ul className="test-results">
            {routes.map((result) => (
              <li key={result.route} className={result.ok ? 'good' : 'bad'}>
                <code>{result.route}</code> · {result.ok ? `${result.ms} ms` : result.detail}
              </li>
            ))}
          </ul>
        )}
        <div className="button-row">
          {(['bootlog', 'log', 'coredump'] as LogSource[]).map((source) => (
            <button
              key={source}
              type="button"
              className="touch-button"
              onClick={() => void loadLog(source)}
              disabled={!online || busy !== null}
            >
              {LOG_LABELS[source]}
            </button>
          ))}
        </div>
        {logText !== null && (
          <>
            <pre className="test-log" aria-label={`${LOG_LABELS[logSource]} der Firmware`}>
              {logText}
            </pre>
            <button type="button" className="touch-button" onClick={() => void copyLog()}>
              Protokoll kopieren
            </button>
          </>
        )}
      </div>
      </details>

      <details className="test-section">
        <summary>
          <span>03 · Homing & Bewegung</span>
          <span className="chip">Freigabe nötig · nur Idle</span>
        </summary>
        <p className="hint">
          Erst die Firmenwerte lesen, dann die Referenzfahrt vorbereiten. Jog und Goto bewegen die Motoren direkt;
          kleine Schritte und niedriger Vorschub sind Absicht.
        </p>
        <div className="panel test-panel">
        <div className="panel-heading">
          <h2 className="panel-title">Homing & Bewegung</h2>
          <span className="chip">nur bei Idle</span>
        </div>
        <div className="test-grid">
          <label className="field">
            <span>Homing-Modus</span>
            <select value={homingMode} onChange={(event) => setHomingMode(event.target.value)}>
              <option value="crash">crash (Blindfahrt zum Anschlag)</option>
              <option value="sensor">sensor (Endschalter)</option>
            </select>
          </label>
          <label className="field">
            <span>Theta-Offset (°)</span>
            <input
              type="number"
              min={-360}
              max={360}
              value={thetaOffset}
              onChange={(event) => setThetaOffset(Number(event.target.value))}
            />
          </label>
        </div>
        <div className="button-row">
          <button type="button" className="touch-button" onClick={() => void run('Homing', 'Werte lesen', readHomingSettings)} disabled={!online || busy !== null}>
            Werte lesen
          </button>
          <button
            type="button"
            className="touch-button"
            onClick={() =>
              void (async () => {
                await run('Homing', 'Modus setzen', () => client.command(`$Sand/HomingMode=${homingMode}`))
                await run('Homing', 'Offset setzen', () =>
                  client.command(`$Sand/ThetaOffset=${Math.round(thetaOffset)}`),
                )
                await run('Homing', 'Werte lesen', readHomingSettings)
              })()
            }
            disabled={!online || busy !== null}
          >
            Homing-Werte setzen
          </button>
        </div>
        <p className="hint">
          Der Offset wird erst bei der <em>nächsten</em> Referenzfahrt wirksam. `startup_line0` bleibt bis zur
          Abnahme auskommentiert.
        </p>
        {!confirmHome ? (
          <button type="button" className="touch-button touch-button--danger" onClick={() => setConfirmHome(true)} disabled={!canMove}>
            Referenzfahrt vorbereiten
          </button>
        ) : (
          <div className="test-confirm">
            <span>Blindfahrt gegen den Mittelanschlag – Sandbett und Anschlag prüfen!</span>
            <button type="button" className="touch-button touch-button--danger" onClick={() => void homeTable()}>
              Jetzt homen
            </button>
            <button type="button" className="touch-button" onClick={() => setConfirmHome(false)}>
              Abbrechen
            </button>
          </div>
        )}

        <h3 className="test-subtitle">Achsen-Jog (Motor-mm)</h3>
        <p className="hint">
          `$J` umgeht die Kinematik wie der Crash-Home: X = θ-Motor, Y = ρ-Motor. Kleine Schritte, niedriger
          Vorschub.
        </p>
        <div className="test-grid">
          <label className="field">
            <span>Schritt (mm)</span>
            <input type="number" min={0.01} step={0.1} value={jogDistance} onChange={(event) => setJogDistance(Number(event.target.value))} />
          </label>
          <label className="field">
            <span>Vorschub (mm/min)</span>
            <input type="number" min={1} value={jogFeed} onChange={(event) => setJogFeed(Number(event.target.value))} />
          </label>
        </div>
        <div className="test-grid test-grid--four">
          <button type="button" className="touch-button" onClick={() => void jog('X', 1)} disabled={!canMove}>
            θ + (X+)
          </button>
          <button type="button" className="touch-button" onClick={() => void jog('X', -1)} disabled={!canMove}>
            θ − (X−)
          </button>
          <button type="button" className="touch-button" onClick={() => void jog('Y', -1)} disabled={!canMove}>
            ρ → Mitte (Y−)
          </button>
          <button type="button" className="touch-button" onClick={() => void jog('Y', 1)} disabled={!canMove}>
            ρ → Rand (Y+)
          </button>
        </div>

        <h3 className="test-subtitle">Position & Geschwindigkeit</h3>
        <div className="test-grid">
          <label className="field">
            <span>θ absolut (rad)</span>
            <input type="number" step={0.1} value={gotoTheta} onChange={(event) => setGotoTheta(Number(event.target.value))} />
          </label>
          <label className="field">
            <span>ρ absolut (0..1)</span>
            <input type="number" min={0} max={1} step={0.05} value={gotoRho} onChange={(event) => setGotoRho(Number(event.target.value))} />
          </label>
        </div>
        <div className="button-row">
          <button type="button" className="touch-button" onClick={() => void gotoPosition(gotoTheta, gotoRho)} disabled={!canMove}>
            Position anfahren
          </button>
          <button type="button" className="touch-button" onClick={() => void gotoPosition(0, 0)} disabled={!canMove}>
            In die Mitte
          </button>
          <label className="field test-inline-field">
            <span>Feed (mm/min)</span>
            <input type="number" min={1} value={feed} onChange={(event) => setFeed(Number(event.target.value))} />
          </label>
          <button
            type="button"
            className="touch-button"
            onClick={() => void run('Bewegung', 'Feed setzen', () => client.setFeed(feed))}
            disabled={!online || busy !== null}
          >
            Feed setzen
          </button>
        </div>
      </div>
      </details>

      <details className="test-section" open>
        <summary>
          <span>04 · LEDs & Potis</span>
          <span className="chip">optisch & analog</span>
        </summary>
        <p className="hint">
          Die LEDs lassen sich ohne Bewegungsfreigabe testen. Während der Poti-Beobachtung die beiden Regler
          drehen – die Firmware meldet indirekt Helligkeit und Feed-Override.
        </p>
        <div className="panel test-panel">
        <div className="panel-heading">
          <h2 className="panel-title">LEDs & Potis</h2>
          <span className="chip">
            {status ? `${effectLabel(status.led.effect)} · ${status.led.brightness}` : '–'}
          </span>
        </div>
        <dl className="facts">
          <dt>Aktiver Effekt</dt>
          <dd>{status ? effectLabel(status.led.active) : '–'}</dd>
          <dt>Helligkeit</dt>
          <dd>{status?.led.brightness ?? '–'} / 255</dd>
          <dt>Override</dt>
          <dd>{status?.led.override ?? 'keiner'}</dd>
        </dl>
        <div className="button-row">
          <button type="button" className="touch-button" onClick={() => void run('LED', 'LED aus', () => client.setLed({ effect: 'off' }))} disabled={!online || busy !== null}>
            Aus
          </button>
          <button
            type="button"
            className="touch-button"
            onClick={() => void run('LED', 'Weiss testen', () => client.setLed({ effect: 'static', color: 'FFFFFF', brightness: 255 }))}
            disabled={!online || busy !== null}
          >
            Weiß testen
          </button>
          <button
            type="button"
            className="touch-button"
            onClick={() => void run('LED', 'Regenbogen', () => client.setLed({ effect: 'rainbow', palette: 'rainbow', brightness: 255 }))}
            disabled={!online || busy !== null}
          >
            Regenbogen
          </button>
        </div>
        <label className="field">
          <span>Helligkeit ({brightness})</span>
          <input type="range" min={0} max={255} value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} />
        </label>
        <button
          type="button"
          className="touch-button"
          onClick={() => void run('LED', 'Helligkeit setzen', () => client.setLed({ brightness }))}
          disabled={!online || busy !== null}
        >
          Helligkeit übernehmen
        </button>

        <h3 className="test-subtitle">Potis (ADC)</h3>
        <p className="hint">
          Während der Messung die beiden Potis drehen. Beobachtet werden die wirksame LED-Helligkeit und der
          Feed-Override aus `/sand_status` – die Firmware meldet die ADC-Werte nicht direkt.
        </p>
        <div className="button-row">
          <button type="button" className="touch-button touch-button--primary" onClick={() => void watchPotis()} disabled={!online || watching}>
            {watching ? 'Beobachte …' : 'Potis 5 s beobachten'}
          </button>
          {watching && (
            <button type="button" className="touch-button" onClick={() => { watchAbort.current = true }}>
              Abbrechen
            </button>
          )}
        </div>
        {poti && (
          <p className="notice notice--info">
            {poti.samples} Messungen · Helligkeit {rangeText(poti.brightnessMin, poti.brightnessMax)} · Feed-Override{' '}
            {rangeText(poti.overrideMin, poti.overrideMax)} %
          </p>
        )}
      </div>
      </details>

      <details className="test-section">
        <summary>
          <span>05 · SD-Karte & Testmuster</span>
          <span className="chip">Dateien</span>
        </summary>
        <p className="hint">
          Prüfe die Clear-Dateien, bevor du Playlists mit Clear-Modi verwendest. Das Testmuster wird bewusst mit
          <code> clear=none</code> gestartet.
        </p>
        <div className="panel test-panel">
        <div className="panel-heading">
          <h2 className="panel-title">SD-Karte & Testmuster</h2>
          {sdCheck && <span className="chip">{sdCheck.patterns} Muster</span>}
        </div>
        <div className="button-row">
          <button type="button" className="touch-button" onClick={() => void checkSd()} disabled={!online || busy !== null}>
            SD prüfen
          </button>
          <button type="button" className="touch-button" onClick={() => void uploadTestPattern()} disabled={!online || busy !== null}>
            Testmuster hochladen
          </button>
          <button type="button" className="touch-button touch-button--primary" onClick={() => void startTestPattern()} disabled={!canMove}>
            Testmuster starten
          </button>
          <button type="button" className="touch-button" onClick={() => void deleteTestPattern()} disabled={!online || busy !== null}>
            Testmuster löschen
          </button>
        </div>
        {sdCheck && (
          <p className="notice notice--info">
            {sdCheck.patterns} Muster · {sdCheck.playlists} Playlists · Clear-Dateien {sdCheck.clearFiles.length}/3
            {sdCheck.clearFiles.length < 3 ? ' (für Clear-Modi nachlegen!)' : ''}
          </p>
        )}
        <p className="hint">Testmuster: <code>{TEST_PATTERN_PATH}</code>, Start immer mit <code>clear=none</code>.</p>
      </div>
      </details>

      <details className="test-section" open>
        <summary>
          <span>06 · App-Selbsttest & Protokoll</span>
          <span className="chip">{log.length} Ereignisse</span>
        </summary>
        <p className="hint">
          Der Selbsttest prüft nur die Browser-App. Das exportierte Protokoll enthält zusätzlich alle
          Firmware-Routen und Ereignisse der Sitzung.
        </p>
        <div className="panel test-panel">
        <div className="panel-heading">
          <h2 className="panel-title">App-Selbsttest & Protokoll</h2>
        </div>
        <div className="button-row">
          <button
            type="button"
            className="touch-button touch-button--primary"
            onClick={() => {
              const results = runAppSelfTests(status, baseUrl)
              setSelfTests(results)
              for (const result of results) {
                addEntry('Selbsttest', result.label, result.ok, result.detail)
              }
              refresh()
            }}
          >
            Selbsttest ausführen
          </button>
          <button type="button" className="touch-button" onClick={exportProtocol} disabled={selfTests.length === 0 && log.length === 0 && routes.length === 0}>
            Protokoll exportieren
          </button>
        </div>
        {selfTests.length > 0 && (
          <ul className="test-results">
            {selfTests.map((result) => (
              <li key={result.id} className={result.ok ? 'good' : 'bad'}>
                <strong>{result.label}:</strong> {result.detail}
              </li>
            ))}
          </ul>
        )}
      </div>
      </details>

      {log.length > 0 && (
        <details className="panel thr-panel">
          <summary>Testprotokoll ({log.length} Ereignisse)</summary>
          <div className="panel-body">
            <ul className="test-results">
              {log.slice(0, 40).map((entry) => (
                <li key={entry.id} className={entry.ok ? 'good' : 'bad'}>
                  <code>[{entry.time}]</code> {entry.group} / {entry.label}: {entry.detail}
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </>
  )
}
