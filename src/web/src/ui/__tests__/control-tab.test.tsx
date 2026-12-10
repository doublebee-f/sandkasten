// Der Steuerungs-Tab zeigt weiterhin das Live-Sandbett, aber keine Sand-Optik
// mehr inline: Die Regler liegen jetzt im Dialog in den Einstellungen.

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
  it('zeigt das Live-Sandbett, aber kein Inline-Panel der Sand-Optik mehr', () => {
    const html = render()

    expect(html).toContain('sandbed-card')
    // Bereitschaftspunkt und θ/ρ gehören in die Anzeige, die Werte stehen
    // als eigene Reihe hinter dem Sandbett (nicht als Overlay).
    expect(html).toContain('status-dot')
    expect(html.indexOf('sandbed-card')).toBeLessThan(html.indexOf('metric-stack'))
    expect(html).toContain('Status anzeigen')
    expect(html).toContain('LED-Steuerung öffnen')
    expect(html).not.toContain('sandbed-layout')
    expect(html).not.toContain('sandbed-controls')
    expect(html).not.toContain('Rillentiefe')
    expect(html).not.toContain('Sand-Optik einblenden')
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
