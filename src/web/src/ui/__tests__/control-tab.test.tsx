// Die Sand-Optik gehoert direkt neben die Live-Anzeige: Der Steuerungs-Tab
// soll die Regler ohne Extra-Modal zeigen. Der Test rendert auf dem Server,
// damit ein fehlendes Inline-Panel sofort auffaellt.

import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TableClient } from '../../api/TableClient'
import type { SandStatus } from '../../api/types'
import { useSandStyle } from '../../hooks/useSandStyle'
import { ControlTab } from '../ControlTab'
import { resetSandStyle, setSandStyle } from '../sandStyle'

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

function render(): string {
  return renderToString(
    <ControlTab
      client={client}
      status={status}
      error={null}
      lastUpdated={1}
      refresh={() => {}}
    />,
  )
}

describe('ControlTab', () => {
  it('zeigt die Sand-Optik als Inline-Panel statt als Modal', () => {
    const html = render()

    expect(html).toContain('sandbed-layout')
    expect(html).toContain('sandbed-controls')
    expect(html).toContain('Rillentiefe')
    expect(html).toContain('Position anzeigen')
    expect(html).toContain('Hohe Auflösung')
    expect(html).toContain('aria-expanded="true"')
    // Das alte Sheet-Modal darf nicht mehr im DOM auftauchen.
    expect(html).not.toContain('sheet-backdrop')
    expect(html).not.toContain('aria-modal="true"')
  })

  it('bietet Presets, Auswahlen und Switches fuer die Sand-Optik an', () => {
    const html = render()

    expect(html).toContain('sand-presets')
    expect(html).toContain('Stilprobe')
    expect(html).toContain('Kontrastreich')
    expect(html).toContain('Sandfarbe')
    expect(html).toContain('Wall-Profil')
    expect(html).toContain('Lichtrichtung')
    expect(html).toContain('Rückfederung')
    // Alle Bool-Optionen sind iOS-artige Switches mit ARIA-Semantik.
    expect(html).toContain('role="switch"')
    expect(html).toContain('toggle__track')
    expect(html).not.toContain('type="checkbox"')
  })

  it('liest die Sand-Optik ueber den gemeinsamen Store', () => {
    // Der Hook muss beim Rendern den aktuellen Store-Wert liefern. Sonst
    // zeichnen Live-Bett und Vorschau zwar sichtbar, aber mit alten Werten.
    function Probe() {
      return createElement('span', null, useSandStyle().palette)
    }

    resetSandStyle()
    try {
      expect(renderToString(createElement(Probe))).toContain('>warm<')
      setSandStyle({ palette: 'hell' })
      expect(renderToString(createElement(Probe))).toContain('>hell<')
    } finally {
      resetSandStyle()
    }
  })
})
