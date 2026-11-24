// Tests fuer den Hardware-Testbereich in den Einstellungen.
//
// Wichtig ist hier vor allem die Sicherheitsverriegelung: Der Bereich darf
// Bewegungen nur nach expliziter Freigabe und im Zustand Idle anbieten. Da
// der Testbereich mit renderToString geprueft wird, genuegt der initiale
// Zustand (Freigabe noch nicht aktiv).

import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { TableClient } from '../../api/TableClient'
import type { SandStatus } from '../../api/types'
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

    expect(html).toContain('Hardware-Testbereich')
    expect(html).toContain('Vor jeder Bewegung')
    expect(html).toContain('Netzschalter (Not-Aus)')
    expect(html).toContain('Bewegung freigeben')
    expect(html).toContain('Bewegungsaktionen sind aktuell gesperrt.')
    expect(html).toContain('nur bei Idle')
  })

  it('enthält alle Testgruppen vom Latenztest bis zum Protokollexport', () => {
    const html = render(status)

    expect(html).toContain('Verbindung &amp; Protokolle')
    expect(html).toContain('Homing &amp; Bewegung')
    expect(html).toContain('LEDs &amp; Potis')
    expect(html).toContain('SD-Karte &amp; Testmuster')
    expect(html).toContain('App-Selbsttest &amp; Protokoll')
    expect(html).toContain('Potis 5 s beobachten')
  })

  it('fuehrt durch das Prototyptesting mit Abschnitten und rotem Freigabe-Switch', () => {
    const html = render(status)

    expect(html).toContain('Prototyptesting')
    expect(html).toContain('test-steps')
    expect(html.match(/class="test-section/g)).toHaveLength(6)
    expect(html).toContain('01 · Freigabe &amp; Status')
    expect(html).toContain('06 · App-Selbsttest &amp; Protokoll')
    expect(html).toContain('role="switch"')
    expect(html).toContain('toggle--danger')
    expect(html).toContain('aria-checked="false"')
  })

  it('zeigt den Offline-Zustand, wenn kein Status vorliegt', () => {
    const html = render(null, 'keine Verbindung')

    expect(html).toContain('Offline')
    expect(html).toContain('nicht erreichbar')
    expect(html).toContain('keine Verbindung')
  })
})
