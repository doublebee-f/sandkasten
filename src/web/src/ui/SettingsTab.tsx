// Einstellungen-Tab: Verbindungsziel und Diagnose.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/SettingsTab.svelte
// Uebernommen: Panel-Aufbau mit Kopfzeile/Online-Chip, Diagnose-Raster und
// aufklappbare Detailbereiche.
// Angepasst: React statt Svelte; statt Backend-/Reinigungsmuster-Konfiguration
// stehen hier die zwei Verbindungsarten und der direkte Firmware-Test.
// Maschine sowie Tisch-/Firmware-Details sind jetzt hinter Knöpfen im
// „Werkzeuge“-Panel versteckt; die alte Status-LED bei „Ziel & Zugang“ ist weg.

import { useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import type { ConnectionMode, ConnectionSettings } from '../connection'
import { useMachineSettings } from '../hooks/useMachineSettings'
import { MACHINE_RADIUS_RANGE, resetMachineSettings, setMachineSettings } from '../machineSettings'
import type { EndpointTarget } from '../pattern/studio/types'
import { SandStyleDialog } from './SandStyleDialog'
import { TestDialog } from './TestDialog'

interface SettingsTabProps {
  settings: ConnectionSettings
  onChange: (settings: ConnectionSettings) => void
  baseUrl: string
  client: TableClient
  status: SandStatus | null
  error: string | null
  lastUpdated: number | null
  refresh: () => void
}

const MODES: Array<{ value: ConnectionMode; label: string; hint: string }> = [
  {
    value: 'mock',
    label: 'Mock (ohne Board)',
    hint: 'Simuliert die Firmware – nur im Vite-Dev-Server, nicht in der Online-Version.',
  },
  {
    value: 'direct',
    label: 'Direkte URL',
    hint: 'Direkt gegen das Board im lokalen WLAN (http). Von HTTPS-Seiten blockiert der Browser.',
  },
]

const ENDPOINT_LABELS: Record<EndpointTarget, string> = {
  none: 'kein',
  center: 'Mitte',
  perimeter: 'Rand',
}

function stateTone(state: string): string {
  if (state === 'Idle') return 'idle'
  if (state === 'Hold') return 'hold'
  if (state === 'Alarm' || state === 'ConfigAlarm') return 'alarm'
  if (state === 'Run' || state === 'Cycle' || state === 'Home' || state === 'Jog') return 'busy'
  return 'offline'
}

export function SettingsTab({
  settings,
  onChange,
  baseUrl,
  client,
  status,
  error,
  lastUpdated,
  refresh,
}: SettingsTabProps) {
  const [probe, setProbe] = useState<string | null>(null)
  const [probing, setProbing] = useState(false)
  const [testOpen, setTestOpen] = useState(false)
  const [sandStyleOpen, setSandStyleOpen] = useState(false)
  const [machineOpen, setMachineOpen] = useState(false)
  const [firmwareOpen, setFirmwareOpen] = useState(false)
  const machine = useMachineSettings()

  // Statische HTTPS-Auslieferung (z. B. GitHub Pages): Der Tisch ist nicht
  // erreichbar, daher sind die Verbindungsoptionen gesperrt.
  const demo = client.demo

  async function testConnection() {
    if (demo) {
      setProbe('Demo-Modus: keine Verbindung zum Tisch. Die Live-Steuerung ist nur im lokalen WLAN möglich.')
      return
    }
    setProbing(true)
    setProbe(null)
    try {
      const info = await client.status()
      setProbe(
        `Verbunden: ${info.hostname || 'ohne Namen'} · fw ${info.fw} · ${info.mcu} · SD ${info.sd_ok ? 'ok' : 'fehlt'}`,
      )
    } catch (err) {
      setProbe(`Keine Verbindung: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setProbing(false)
    }
  }

  const activeMode = MODES.find((mode) => mode.value === settings.mode)
  const state = status?.state ?? (error ? 'Offline' : 'Verbinde …')

  return (
    <section className="tab-panel" aria-labelledby="settings-title">
      <div className="panel">
        <div className="panel-heading">
          <h2 id="settings-title" className="panel-title">
            Ziel & Zugang
          </h2>
        </div>

        <div className="mode-list">
          {MODES.map((mode) => (
            <label
              key={mode.value}
              className={`mode-card${settings.mode === mode.value ? ' mode-card--active' : ''}`}
            >
              <input
                type="radio"
                name="connection-mode"
                value={mode.value}
                checked={settings.mode === mode.value}
                disabled={demo}
                onChange={() => onChange({ ...settings, mode: mode.value })}
              />
              <span>
                <strong>{mode.label}</strong>
                <small>{mode.hint}</small>
              </span>
            </label>
          ))}
        </div>

        {settings.mode === 'direct' && (
          <label className="field">
            <span>Board-URL</span>
            <input
              type="url"
              placeholder="http://192.168.0.42"
              value={settings.url}
              disabled={demo}
              onChange={(event) => onChange({ ...settings, url: event.target.value })}
            />
          </label>
        )}

        {demo && (
          <p className="notice notice--info">
            Online-Demo (HTTPS): Es werden keine Anfragen an den Tisch gesendet. Muster-Studio und
            Export sind voll nutzbar; die Live-Steuerung funktioniert nur lokal im WLAN unter{' '}
            <code>http://192.168.0.1/app/</code>.
          </p>
        )}

        <div className="button-row">
          <button type="button" className="touch-button touch-button--primary" onClick={() => void testConnection()} disabled={probing}>
            {probing ? 'Prüfe…' : 'Verbindung testen'}
          </button>
          <button type="button" className="touch-button" onClick={refresh}>
            Status neu laden
          </button>
        </div>

        {probe && (
          <p className={`notice ${probe.startsWith('Verbunden') ? 'notice--ok' : 'notice--error'}`}>{probe}</p>
        )}
        {activeMode?.value === 'mock' && !demo && (
          <p className="notice notice--info">
            Mock aktiv: Uploads und Muster verschwinden beim Neustart des Dev-Servers.
          </p>
        )}
      </div>

      {/* Alles weitere hinter Knöpfen, damit die Seite nicht überladen wirkt. */}
      <div className="panel">
        <div className="panel-heading">
          <h2 className="panel-title">Werkzeuge</h2>
        </div>
        <div className="button-row">
          <button type="button" className="touch-button" onClick={() => setMachineOpen(true)}>
            Maschine öffnen
          </button>
          <button type="button" className="touch-button" onClick={() => setFirmwareOpen(true)}>
            Tisch & Firmware öffnen
          </button>
        </div>
        <div className="button-row">
          <button type="button" className="touch-button" onClick={() => setSandStyleOpen(true)}>
            Sand-Optik öffnen
          </button>
          <button type="button" className="touch-button" onClick={() => setTestOpen(true)}>
            Testbereich öffnen
          </button>
        </div>
      </div>

      <details className="panel thr-panel">
        <summary>Hinweise zum Betrieb</summary>
        <div className="panel-body">
          <p className="hint">
            Die Web-App ist eine reine Browser-Anwendung ohne Backend. Der Dev-Betrieb nutzt den integrierten Mock;
            auf dem Tisch läuft der Build unter <code>/app/</code> und spricht die API derselben Origin an.
          </p>
          <p className="hint">
            Der API-Vertrag steht in <code>docs/PROJEKT.md</code>, Teil A, Abschnitt 2. Das Musterformat ist in
            Abschnitt 4.1 beschrieben.
          </p>
        </div>
      </details>

      {machineOpen && (
        <div className="modal-backdrop" role="presentation" onClick={(event) => {
          if (event.target === event.currentTarget) setMachineOpen(false)
        }}>
          <div className="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="machine-title">
            <div className="modal__head">
              <h2 id="machine-title" className="modal__title">Maschine</h2>
              <button type="button" className="icon-button" aria-label="Maschine schließen" onClick={() => setMachineOpen(false)}>
                ✕
              </button>
            </div>
            <div className="modal__body">
              <div className="machine-fields">
                <label className="field">
                  <span>Tischradius (mm)</span>
                  <input
                    type="number"
                    min={MACHINE_RADIUS_RANGE.min}
                    max={MACHINE_RADIUS_RANGE.max}
                    step={MACHINE_RADIUS_RANGE.step}
                    value={machine.maxRadius}
                    onChange={(event) => setMachineSettings({ maxRadius: Number(event.target.value) })}
                  />
                  <small>Gilt für das Musterstudio, alle Vorschauen und den `.thr`-Export.</small>
                </label>

                <label className="field">
                  <span className="field__row">
                    <span>rho-Maximum</span>
                    <strong>{machine.polarRhoMax.toFixed(2)}</strong>
                  </span>
                  <input
                    className="range"
                    type="range"
                    min={0.01}
                    max={1}
                    step={0.01}
                    value={machine.polarRhoMax}
                    onChange={(event) => setMachineSettings({ polarRhoMax: Number(event.target.value) })}
                  />
                </label>

                <label className="field">
                  <span>Startpunkt</span>
                  <select
                    value={machine.startPoint}
                    onChange={(event) => setMachineSettings({ startPoint: event.target.value as EndpointTarget })}
                  >
                    {Object.entries(ENDPOINT_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Endpunkt</span>
                  <select
                    value={machine.endPoint}
                    onChange={(event) => setMachineSettings({ endPoint: event.target.value as EndpointTarget })}
                  >
                    {Object.entries(ENDPOINT_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="button-row">
                <button type="button" className="touch-button" onClick={resetMachineSettings}>
                  Maschinen-Werkseinstellung
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {firmwareOpen && (
        <div className="modal-backdrop" role="presentation" onClick={(event) => {
          if (event.target === event.currentTarget) setFirmwareOpen(false)
        }}>
          <div className="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="firmware-title">
            <div className="modal__head">
              <h2 id="firmware-title" className="modal__title">
                Tisch & Firmware{' '}
                <span className={`status-dot status-dot--${stateTone(state)}`} title={state} role="status" aria-label={`Status: ${state}`} />
              </h2>
              <button type="button" className="icon-button" aria-label="Tisch & Firmware schließen" onClick={() => setFirmwareOpen(false)}>
                ✕
              </button>
            </div>
            <div className="modal__body">
              <dl className="facts">
                <dt>Ziel</dt>
                <dd><code>{baseUrl || 'gleiche Origin (Mock)'}</code></dd>
                <dt>Status</dt>
                <dd>
                  {error ? (
                    <span className="bad">{error}</span>
                  ) : status ? (
                    <span className="good">verbunden</span>
                  ) : (
                    <span>warte auf Antwort…</span>
                  )}
                </dd>
                {status && (
                  <>
                    <dt>Tisch</dt>
                    <dd>{status.hostname || '–'}</dd>
                    <dt>Firmware</dt>
                    <dd>{status.fw} · {status.mcu}</dd>
                    <dt>SD-Karte</dt>
                    <dd>{status.sd_ok ? 'erkannt' : 'fehlt'}</dd>
                    <dt>Freier Heap</dt>
                    <dd>
                      {Math.round(status.heap / 1024)} KB (größter Block {Math.round(status.heap_largest / 1024)} KB)
                    </dd>
                    <dt>MAC</dt>
                    <dd><code>{status.mac}</code></dd>
                    <dt>Letzte Antwort</dt>
                    <dd>{lastUpdated ? new Date(lastUpdated).toLocaleTimeString('de-DE') : '–'}</dd>
                  </>
                )}
              </dl>
              {error && <p className="notice notice--error">{error}</p>}
            </div>
          </div>
        </div>
      )}

      {sandStyleOpen && <SandStyleDialog onClose={() => setSandStyleOpen(false)} />}

      {testOpen && (
        <TestDialog
          client={client}
          status={status}
          error={error}
          baseUrl={baseUrl}
          mode={settings.mode}
          refresh={refresh}
          onClose={() => setTestOpen(false)}
        />
      )}
    </section>
  )
}
