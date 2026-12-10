// Die Sand-Optik liegt als eigener Dialog in den Einstellungen und zeigt ein
// festes Beispielmuster. Der Test prueft beides ohne echtes Board.

import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TableClient } from '../../api/TableClient'
import type { SandStatus } from '../../api/types'
import { SettingsTab } from '../SettingsTab'
import { SandStyleDialog } from '../SandStyleDialog'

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

describe('Sand-Optik-Dialog', () => {
  it('zeigt ein Beispielmuster und alle Regler direkt im Modal', () => {
    const html = renderToString(<SandStyleDialog onClose={() => {}} />)

    expect(html).toContain('Sand-Optik')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('aria-label="Beispielmuster für die Sand-Optik"')
    expect(html).toContain('sand-style-preview')
    expect(html).toContain('Kontrastreich')
    expect(html).toContain('Sandfarbe')
    expect(html).toContain('Rillentiefe')
    expect(html).toContain('Lichtrichtung')
    expect(html).toContain('Position anzeigen')
    expect(html).toContain('Werkseinstellung')
    expect(html).toContain('aria-label="Sand-Optik schließen"')
  })

  it('ist ueber einen Button in den Einstellungen erreichbar', () => {
    const html = renderToString(
      <SettingsTab
        settings={{ mode: 'mock', url: 'http://192.168.0.1' }}
        onChange={() => {}}
        baseUrl=""
        client={client}
        status={status}
        error={null}
        lastUpdated={1}
        refresh={() => {}}
      />,
    )

    expect(html).toContain('Sand-Optik öffnen')
    expect(html).toContain('Testbereich öffnen')
    // Maschine und Tisch-Details stehen jetzt hinter Knöpfen.
    expect(html).toContain('Maschine öffnen')
    expect(html).toContain('Firmware öffnen')
    expect(html).not.toContain('Tischradius (mm)')
    expect(html).not.toContain('status-dot')
    // Der Dialog startet geschlossen und wird erst nach dem Klick eingehangen.
    expect(html).not.toContain('aria-modal="true"')
  })
})
