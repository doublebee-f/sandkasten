// Tests fuer den Hardware-Testbereich im Einstellungs-Dialog.
//
// Wichtig ist hier vor allem die Sicherheitsverriegelung: Der Bereich darf
// Bewegungen nur nach expliziter Freigabe und im Zustand Idle anbieten. Da
// der Testbereich mit renderToString geprueft wird, genuegt der initiale
// Zustand (Freigabe noch nicht aktiv).

import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { TableClient } from '../../api/TableClient'
import type { SandStatus } from '../../api/types'
import { TestDialog } from '../TestDialog'
import { TestPanel } from '../TestPanel'

const client = new TableClient('http://127.0.0.1:1')

const status: SandStatus = {
  state: 'Idle',
  kinematics: 'ThetaRho',
  theta: 0,
  rho: 0,
  feed: 500,
  feed_override: 100,
  running: false,
  file: '',
  progress: 0,
  elapsed: 0,
  playlist: {
    active: false,
    index: 0,
    total: 0,
    name: '',
    next: '',
    last: '',
    clearing: false,
    quiet: false,
  },
  led: { effect: 'rainbow', active: 'rainbow', brightness: 128, rgbw: false },
  sd_ok: true,
  last_reset: 'power_on',
  uptime: 10,
  heap: 100000,
  heap_min: 90000,
  heap_largest: 50000,
  fw: 'test',
  mcu: 'esp32',
  mac: '00:00:00:00:00:00',
  hostname: 'TEST-TISCH',
  time: { epoch: 1, synced: true, local: '1970-01-01T00:00:01Z', tz: 'UTC' },
}

function render(current: SandStatus | null, error: string | null = null): string {
  return renderToString(
    <TestPanel
      client={client}
      status={current}
      error={error}
      baseUrl=""
      mode="mock"
      refresh={() => {}}
    />,
  )
}

describe('Hardware-Testbereich', () => {
  it('warnt vor Bewegungen und zeigt die Freigabe initially deaktiviert an', () => {
    const html = render(status)

    expect(html).toContain('Vor jeder Bewegung')
    expect(html).toContain('Netzschalter (Not-Aus)')
    expect(html).toContain('Bewegung freigeben')
    expect(html).toContain('Bewegungsaktionen sind aktuell gesperrt.')
    expect(html).toContain('nur bei Idle')
    expect(html).toContain('role="switch"')
    expect(html).toContain('toggle--danger')
    expect(html).toContain('aria-checked="false"')
  })

  it('trennt lesende und schreibende Befehle in zwei Spalten', () => {
    const html = render(status)

    expect(html).toContain('Lesende Befehle')
    expect(html).toContain('Schreibende Befehle')
    expect(html).toContain('test-column--read')
    expect(html).toContain('test-column--write')
    expect(html.indexOf('Latenz testen')).toBeLessThan(html.indexOf('LED einschalten'))
  })

  it('bietet alle wichtigen Diagnose- und Aktionsknöpfe untereinander an', () => {
    const html = render(status)

    for (const label of [
      'Status neu laden',
      'Latenz testen',
      'API-Routen prüfen',
      'Laufendes Log',
      'Boot-Log',
      'Crash-Report',
      'SD-Inhalt prüfen',
      'Potis 5 s beobachten',
      'App-Selbsttest',
      'Protokoll exportieren',
      'LED weiß testen',
      'Homing einstellen',
      'Zu dieser Koordinate bewegen',
    ]) {
      expect(html).toContain(label)
    }
    expect(html.match(/class="test-action-list/g)?.length).toBeGreaterThanOrEqual(2)
  })

  it('bietet eine Richtungssteuerung mit zentralem Stopp', () => {
    const html = render(status)

    expect(html).toContain('Richtungssteuerung')
    expect(html).toContain('aria-label="Nach oben: rho zum Rand (Y plus)"')
    expect(html).toContain('aria-label="Nach unten: rho zur Mitte (Y minus)"')
    expect(html).toContain('aria-label="Nach links: theta minus (X minus)"')
    expect(html).toContain('aria-label="Nach rechts: theta plus (X plus)"')
    expect(html).toContain('aria-label="Sofort stopp"')
    expect(html).toContain('test-pad')
  })

  it('zeigt den Offline-Zustand, wenn kein Status vorliegt', () => {
    const html = render(null, 'keine Verbindung')

    expect(html).toContain('Offline')
    expect(html).toContain('nicht erreichbar')
    expect(html).toContain('keine Verbindung')
  })

  it('zeigt den Dialog mit Titel, Hinweis und Schließen-Button', () => {
    const html = renderToString(
      <TestDialog
        client={client}
        status={status}
        error={null}
        baseUrl=""
        mode="mock"
        refresh={() => {}}
        onClose={() => {}}
      />,
    )

    expect(html).toContain('Testbereich')
    expect(html).toContain('Links nur abfragen, rechts aktiv eingreifen')
    expect(html).toContain('aria-label="Testbereich schließen"')
    expect(html).toContain('Lesende Befehle')
    expect(html).toContain('Schreibende Befehle')
  })
})
