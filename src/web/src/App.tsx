// Einstiegspunkt der Sandtisch-Web-App (M1).
//
// Aufbau und Erscheinungsbild sind an das eigene Svelte-Design "Polar Sandbox"
// angelehnt:
//   Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/App.svelte
//   Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/BottomNavigation.svelte
// Uebernommen: mobile max-w-2xl-Buehne, feste Navigation und Player-Leiste,
// dunkle Zinc-/Sand-Palette. Angepasst: drei Tabs; das Prototyptesting liegt
// als Modal hinter einem Button in den Einstellungen.
// Angepasst: React statt Svelte; unser TableClient und der M1-Funktionsumfang
// (Spirale, Upload, Start/Stop/Pause, Status, Geschwindigkeit). Die Tabs bleiben
// eingehangen, damit Formularwerte beim Wechsel nicht verloren gehen.

import { useEffect, useMemo, useState } from 'react'
import { TableClient } from './api/TableClient'
import { DemoTableClient } from './api/DemoTableClient'
import { baseUrlFor, isStaticHttpsDeployment, loadSettings, saveSettings } from './connection'
import type { ConnectionSettings } from './connection'
import { useStatus } from './hooks/useStatus'
import { BottomNavigation } from './ui/BottomNavigation'
import type { Tab } from './ui/BottomNavigation'
import { ControlTab } from './ui/ControlTab'
import { PatternTab } from './ui/PatternTab'
import { PlayerBar } from './ui/PlayerBar'
import { SettingsTab } from './ui/SettingsTab'
import { StartIntro } from './ui/StartIntro'

export function App() {
  const [settings, setSettings] = useState<ConnectionSettings>(() => loadSettings())
  const [activeTab, setActiveTab] = useState<Tab>('control')

  useEffect(() => {
    saveSettings(settings)
  }, [settings])

  const baseUrl = baseUrlFor(settings)

  // Statisch ueber HTTPS (z. B. GitHub Pages): kein Backend erreichbar.
  // Dann laeuft die App im Demo-Betrieb ohne Netzwerkaufrufe.
  const demo = isStaticHttpsDeployment()

  // Neuer Client nur bei echter Aenderung des Ziels - sonst wuerde das
  // Status-Polling bei jedem Render neu starten.
  const client = useMemo(
    () => (demo ? new DemoTableClient() : new TableClient(baseUrl)),
    [demo, baseUrl],
  )

  const { status, error, lastUpdated, refresh } = useStatus(client)

  return (
    <>
      <StartIntro />
      <div className="app-shell">
        {demo && (
          <div className="demo-banner" role="status">
            <strong>Interaktive Live-Simulation</strong> – der Sandtisch lässt sich hier direkt im
            Browser bedienen (Abspielen, Pause, Playlists, LED). Nur die echte Hardware-Anbindung
            funktioniert im lokalen WLAN (<code>http://192.168.0.1/app/</code>).
          </div>
        )}
        <main className="app-content">
          <div className={activeTab === 'patterns' ? undefined : 'is-hidden'}>
            <PatternTab client={client} onChanged={refresh} />
          </div>
          <div className={activeTab === 'control' ? undefined : 'is-hidden'}>
            <ControlTab
              client={client}
              status={status}
              error={error}
              lastUpdated={lastUpdated}
              refresh={refresh}
            />
          </div>
          <div className={activeTab === 'settings' ? undefined : 'is-hidden'}>
            <SettingsTab
              settings={settings}
              onChange={setSettings}
              baseUrl={baseUrl}
              client={client}
              status={status}
              error={error}
              lastUpdated={lastUpdated}
              refresh={refresh}
            />
          </div>
        </main>
      </div>

      <PlayerBar client={client} status={status} refresh={refresh} />
      <BottomNavigation activeTab={activeTab} onTabChange={setActiveTab} />
    </>
  )
}
