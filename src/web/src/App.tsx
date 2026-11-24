// Einstiegspunkt der Sandtisch-Web-App (M1).
//
// Aufbau und Erscheinungsbild sind an das eigene Svelte-Design "Polar Sandbox"
// angelehnt:
//   Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/App.svelte
//   Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/BottomNavigation.svelte
// Uebernommen: mobile max-w-2xl-Buehne, feste Navigation und Player-Leiste,
// dunkle Zinc-/Sand-Palette. Angepasst: vier Tabs (inkl. Prototyptesting).
// Angepasst: React statt Svelte; unser TableClient und der M1-Funktionsumfang
// (Spirale, Upload, Start/Stop/Pause, Status, Geschwindigkeit). Die Tabs bleiben
// eingehangen, damit Formularwerte beim Wechsel nicht verloren gehen.

import { useEffect, useMemo, useState } from 'react'
import { TableClient } from './api/TableClient'
import { baseUrlFor, loadSettings, saveSettings } from './connection'
import type { ConnectionSettings } from './connection'
import { useStatus } from './hooks/useStatus'
import { BottomNavigation } from './ui/BottomNavigation'
import type { Tab } from './ui/BottomNavigation'
import { ControlTab } from './ui/ControlTab'
import { PatternTab } from './ui/PatternTab'
import { PlayerBar } from './ui/PlayerBar'
import { SettingsTab } from './ui/SettingsTab'
import { StartIntro } from './ui/StartIntro'
import { TestTab } from './ui/TestTab'

export function App() {
  const [settings, setSettings] = useState<ConnectionSettings>(() => loadSettings())
  const [activeTab, setActiveTab] = useState<Tab>('control')

  useEffect(() => {
    saveSettings(settings)
  }, [settings])

  const baseUrl = baseUrlFor(settings)

  // Neuer Client nur bei echter Aenderung des Ziels - sonst wuerde das
  // Status-Polling bei jedem Render neu starten.
  const client = useMemo(() => new TableClient(baseUrl), [baseUrl])

  const { status, error, lastUpdated, refresh } = useStatus(client)

  return (
    <>
      <StartIntro />
      <div className="app-shell">
        <main className="app-content">
          <div className={activeTab === 'patterns' ? undefined : 'is-hidden'}>
            <PatternTab client={client} status={status} onChanged={refresh} />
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
          <div className={activeTab === 'test' ? undefined : 'is-hidden'}>
            <TestTab
              client={client}
              status={status}
              error={error}
              baseUrl={baseUrl}
              mode={settings.mode}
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
