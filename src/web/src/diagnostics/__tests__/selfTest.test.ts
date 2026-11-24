// Tests fuer den App-Selbsttest des Hardware-Testbereichs.
//
// Der Selbsttest soll auch ohne Board (Mock-Modus) laufen: nur der
// Statusvertrag haengt von einer Antwort ab, alle anderen Pruefungen sind
// reine Browser-/Rechenwege.

import { describe, expect, it } from 'vitest'
import type { SandStatus } from '../../api/types'
import { parseThr } from '../../pattern/thrPreview'
import { makeTestPattern, runAppSelfTests, TEST_PATTERN_FILE, TEST_PATTERN_PATH } from '../selfTest'

/** Minimaler, aber vollstaendiger Status wie ihn /sand_status liefert. */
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
  hostname: 'TEST',
  time: { epoch: 1, synced: true, local: '1970-01-01T00:00:01Z', tz: 'UTC' },
}

describe('App-Selbsttest', () => {
  it('erzeugt ein gueltiges .thr-Testmuster', () => {
    const text = makeTestPattern()
    const points = parseThr(text)

    expect(text).toContain('#')
    expect(points.length).toBeGreaterThan(20)
    expect(points.every((point) => Number.isFinite(point.theta) && Number.isFinite(point.rho))).toBe(true)
    expect(points.every((point) => point.rho >= 0 && point.rho <= 1)).toBe(true)
  })

  it('meldet alle Tests als OK, wenn ein Status vorliegt', () => {
    const results = runAppSelfTests(status, 'http://192.168.0.1')

    expect(results).toHaveLength(5)
    expect(results.every((result) => result.ok)).toBe(true)
    expect(results.find((result) => result.id === 'target')?.detail).toBe('http://192.168.0.1')
  })

  it('laeuft ohne Board weiter und meldet nur den Statusvertrag als Fehler', () => {
    const results = runAppSelfTests(null, '')

    const contract = results.find((result) => result.id === 'contract')
    expect(contract?.ok).toBe(false)
    expect(contract?.detail).toContain('Kein Status empfangen')
    expect(results.filter((result) => result.ok)).toHaveLength(4)
    expect(results.find((result) => result.id === 'target')?.detail).toContain('gleiche Origin')
  })

  it('erkennt fehlende Pflichtfelder im Status', () => {
    const incomplete = { ...status } as Partial<SandStatus>
    delete incomplete.heap
    delete incomplete.time

    const contract = runAppSelfTests(incomplete as SandStatus, '').find((result) => result.id === 'contract')
    expect(contract?.ok).toBe(false)
    expect(contract?.detail).toContain('heap')
    expect(contract?.detail).toContain('time')
  })

  it('verwendet den dokumentierten Zielpfad auf der SD-Karte', () => {
    expect(TEST_PATTERN_PATH).toBe('/patterns/selbsttest.thr')
    expect(TEST_PATTERN_FILE).toBe('selbsttest.thr')
  })
})
