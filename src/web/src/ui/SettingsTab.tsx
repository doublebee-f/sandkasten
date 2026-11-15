// Einstellungen-Tab: Verbindungsziel, API-Passwort und Diagnose.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/SettingsTab.svelte
// Uebernommen: Panel-Aufbau mit Kopfzeile/Online-Chip, Diagnose-Raster und
// aufklappbare Detailbereiche.
// Angepasst: React statt Svelte; statt Backend-/Reinigungsmuster-Konfiguration
// stehen hier die drei Verbindungsarten und der direkte Firmware-Test.

import { useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import type { ConnectionMode, ConnectionSettings } from '../connection'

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
    hint: 'Der Vite-Dev-Server simuliert die Firmware. Ideal zum Entwickeln der Oberfläche.',
  },
  {
    value: 'proxy',
    label: 'Tisch über Proxy',
    hint: 'Der Dev-Server reicht /table an VITE_TABLE_URL weiter – nötig, weil der ESP32 kein CORS sendet.',
  },
  {
    value: 'direct',
    label: 'Direkte URL',
    hint: 'Direkt gegen das Board. Funktioniert nur ohne CORS-Blockade (z. B. gleiche Origin).',
  },
]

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

  async function testConnection() {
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
  const online = Boolean(status) && !error

  return (
    <section className="tab-panel" aria-labelledby="settings-title">
      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Verbindung</p>
            <h2 id="settings-title" className="panel-title">
              Ziel & Zugang
            </h2>
          </div>
          <span className={`status-pill status-pill--${online ? 'idle' : 'offline'}`}>
            {online ? 'Online' : 'Offline'}
          </span>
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
              onChange={(event) => onChange({ ...settings, url: event.target.value })}
            />
          </label>
        )}

        {settings.mode === 'proxy' && (
          <p className="notice notice--info">
            Ziel steckt in <code>VITE_TABLE_URL</code> (Standard <code>http://192.168.0.1</code>) und wird beim Start
            des Dev-Servers gelesen.
          </p>
        )}

        <label className="field">
          <span>API-Passwort (optional)</span>
          <input
            type="password"
            placeholder="nur wenn $Sand/Password gesetzt ist"
            value={settings.apiKey}
            onChange={(event) => onChange({ ...settings, apiKey: event.target.value })}
          />
        </label>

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
        {activeMode?.value === 'mock' && (
          <p className="notice notice--info">
            Mock aktiv: Uploads und Muster verschwinden beim Neustart des Dev-Servers.
          </p>
        )}
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Diagnose</p>
            <h2 className="panel-title">Tisch & Firmware</h2>
          </div>
          <span className={`status-pill status-pill--${stateTone(state)}`}>{state}</span>
        </div>

        <dl className="facts">
          <dt>Ziel</dt>
          <dd>
            <code>{baseUrl || 'gleiche Origin (Mock)'}</code>
          </dd>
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
              <dd>
                {status.fw} · {status.mcu}
              </dd>
              <dt>SD-Karte</dt>
              <dd>{status.sd_ok ? 'erkannt' : 'fehlt'}</dd>
              <dt>Freier Heap</dt>
              <dd>
                {Math.round(status.heap / 1024)} KB (größter Block {Math.round(status.heap_largest / 1024)} KB)
              </dd>
              <dt>MAC</dt>
              <dd>
                <code>{status.mac}</code>
              </dd>
              <dt>Letzte Antwort</dt>
              <dd>{lastUpdated ? new Date(lastUpdated).toLocaleTimeString('de-DE') : '–'}</dd>
            </>
          )}
        </dl>

        {error && <p className="notice notice--error">{error}</p>}
      </div>

      <details className="panel thr-panel">
        <summary>Hinweise zum Betrieb</summary>
        <div className="panel-body">
          <p className="hint">
            Die Web-App ist eine reine Browser-Anwendung ohne Backend. Im Dev-Betrieb übernimmt der Vite-Proxy die
            Verbindung zum ESP32, weil die Firmware keine CORS-Header sendet.
          </p>
          <p className="hint">
            Der API-Vertrag steht in <code>docs/PROJEKT.md</code>, Teil A, Abschnitt 2. Das Musterformat ist in
            Abschnitt 4.1 beschrieben.
          </p>
        </div>
      </details>
    </section>
  )
}
