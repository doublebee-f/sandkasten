// Tests fuer die Pfad-Normalisierung und den Cache der Muster-Vorschauen.
//
// Warum: Der laufende Tisch meldet `/sd/patterns/x.thr`, der Katalog liefert
// `x.thr` und Playlists `/patterns/x.thr`. Zeigen diese Formen nicht auf
// denselben Cache-Schluessel, holt die Live-Anzeige eine falsche Datei und
// zeichnet ersatzweise dieselbe generische Statusspur fuer jedes Muster.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TableClient } from '../../api/TableClient'
import {
  getPatternIndex,
  getPatternPoints,
  loadPatternIndex,
  loadPatternPoints,
  patternFilePath,
  previewImagePath,
  setPatternPoints,
  subscribeThumbnails,
  thumbnailKey,
} from '../thumbnails'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('thumbnailKey', () => {
  const cases: Array<[string, string]> = [
    ['/sd/patterns/star.thr', 'star.thr'],
    ['/patterns/star.thr', 'star.thr'],
    ['/patterns/custom/star.thr', 'custom/star.thr'],
    ['sd/patterns/star.thr', 'star.thr'],
    ['star.thr', 'star.thr'],
    ['//patterns//custom//star.thr', 'custom/star.thr'],
    ['\\patterns\\custom\\star.thr', 'custom/star.thr'],
  ]

  it.each(cases)('normalisiert %s zu %s', (input, expected) => {
    expect(thumbnailKey(input)).toBe(expected)
  })
})

describe('Pfade auf der SD-Karte', () => {
  it('baut den Firmware-Pfad aus allen Schreibweisen', () => {
    expect(patternFilePath('/sd/patterns/star.thr')).toBe('/patterns/star.thr')
    expect(patternFilePath('custom/star.thr')).toBe('/patterns/custom/star.thr')
  })

  it('legt Vorschaubilder unter cached_images mit denselben Unterordnern ab', () => {
    expect(previewImagePath('/sd/patterns/star.thr')).toBe('/patterns/cached_images/star.png')
    expect(previewImagePath('/patterns/custom/star.thr')).toBe(
      '/patterns/cached_images/custom/star.png',
    )
  })
})

describe('Cache-Meldungen', () => {
  it('meldet neue Punkte an die angemeldeten Vorschauen', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeThumbnails(listener)
    const points = [
      { theta: 0, rho: 0 },
      { theta: 1, rho: 0.5 },
    ]

    setPatternPoints('signal.thr', points)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getPatternPoints('signal.thr')).toEqual(points)

    unsubscribe()
    setPatternPoints('signal.thr', points)
    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('Laden der Live-Datei', () => {
  it('holt die vom Status gemeldete Datei ohne doppeltes sd/patterns', async () => {
    const fetchFile = vi.fn(async () => '# live\n0 0\n1 0.5\n')
    const client = { fetchFile } as unknown as TableClient

    const points = await loadPatternPoints(client, '/sd/patterns/live-preview-test.thr')

    expect(fetchFile).toHaveBeenCalledWith('/patterns/live-preview-test.thr')
    expect(points).toHaveLength(2)
    expect(points[1]).toEqual({ theta: 1, rho: 0.5 })
  })

  it('behaelt die Byte-Offsets der Datei im Cache', async () => {
    const text = '# kopf\n0 0\n1 0.5\n'
    const client = { fetchFile: vi.fn(async () => text) } as unknown as TableClient

    const index = await loadPatternIndex(client, '/sd/patterns/offsets-test.thr')

    expect(index.offsets).toHaveLength(2)
    expect(index.offsets[0]).toBe(new TextEncoder().encode('# kopf\n0 0\n').length)
    expect(index.totalBytes).toBe(new TextEncoder().encode(text).length)
    expect(getPatternIndex('offsets-test.thr')).toBe(index)
  })

  it('erzeugt fuer Studio-Punkte einen linearen Offset-Fallback', () => {
    const points = [
      { theta: 0, rho: 0 },
      { theta: 1, rho: 1 },
    ]
    setPatternPoints('studio-offset-test.thr', points)
    expect(getPatternIndex('studio-offset-test.thr')?.offsets).toEqual([1, 2])
  })
})
