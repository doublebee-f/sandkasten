// Tests fuer die Pfad-Normalisierung und den Cache der Muster-Vorschauen.
//
// Warum: Der laufende Tisch meldet `/sd/patterns/x.thr`, der Katalog liefert
// `x.thr` und Playlists `/patterns/x.thr`. Zeigen diese Formen nicht auf
// denselben Cache-Schluessel, holt die Live-Anzeige eine falsche Datei und
// zeichnet ersatzweise dieselbe generische Statusspur fuer jedes Muster.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TableClient } from '../../api/TableClient'
import {
  getPatternPoints,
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
})
