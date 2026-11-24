// Der Dev-Mock soll die Firmware im Ablauf nachbilden: Die Kugelposition muss
// aus der laufenden `.thr` kommen, die Laufzeit aus der Datei und „Endlos"
// muss tatsächlich neu beginnen. Diese Tests laufen ohne HTTP-Server direkt
// gegen den Mock-Zustand.

import { describe, expect, it } from 'vitest'
import { pointIndexForProgress, thrPointAt } from '../../src/pattern/thrPreview.ts'
import { buildStatus, createState, parsePlaylistContent, startPlaylist, startRun, stopAll } from '../firmwareMock.ts'

/** Positionen über sin/cos vergleichen: θ ist auf [0, 2pi) normiert. */
function expectSamePosition(thetaA: number, rhoA: number, thetaB: number, rhoB: number): void {
  expect(Math.sin(thetaA)).toBeCloseTo(Math.sin(thetaB), 4)
  expect(Math.cos(thetaA)).toBeCloseTo(Math.cos(thetaB), 4)
  expect(rhoA).toBeCloseTo(rhoB, 4)
}

describe('Mock-Ablauf', () => {
  it('liest Playlist-Direktiven wie die Firmware', () => {
    const parsed = parsePlaylistContent('# Sandtisch-Playlist\n# repeat=on\n# shuffle=on\npatterns/a.thr\n')
    expect(parsed.loop).toBe(true)
    expect(parsed.shuffle).toBe(true)
    expect(parsed.items).toEqual(['/patterns/a.thr'])

    const single = parsePlaylistContent('# repeat=off\n# mode=loop\n/patterns/a.thr\n')
    expect(single.loop).toBe(true) // spaetere mode-Direktive gewinnt
  })

  it('meldet die Position aus der .thr statt aus einer erfundenen Spirale', () => {
    const state = createState()
    startRun(state, '/patterns/spirale.thr')

    // Die Laufzeit kommt aus der Punktzahl, nicht aus festen 15 Sekunden.
    expect(state.activeIndex?.points.length).toBeGreaterThan(300)
    expect(state.durationMs).toBeGreaterThan(15000)

    state.startedMs = Date.now() - state.durationMs / 2
    const status = buildStatus(state)
    const index = state.activeIndex
    expect(index).not.toBeNull()
    const expected = thrPointAt(index!.points, pointIndexForProgress(index!, status.progress))
    expectSamePosition(status.theta, status.rho, expected.theta, expected.rho)
  })

  it('startet bei repeat=on nach dem letzten Muster wieder von vorn', () => {
    const state = createState()
    const content = '# repeat=on\n/patterns/beispiel.thr\n/patterns/spirale.thr\n'
    state.playlists.set('loop.txt', {
      filename: 'loop.txt',
      content,
      ...parsePlaylistContent(content),
    })

    expect(startPlaylist(state, 'loop')).toBe(true)
    expect(state.playlistLoop).toBe(true)
    expect(state.file).toContain('beispiel.thr')

    // Erstes Muster bis zum Ende laufen lassen.
    state.playlistItems = ['/patterns/beispiel.thr']
    state.startedMs = Date.now() - state.durationMs - 10
    const status = buildStatus(state)

    expect(status.running).toBe(true)
    expect(status.playlist.index).toBe(0)
    expect(status.file).toContain('beispiel.thr')
  })

  it('haelt bei repeat=off nach dem letzten Muster an', () => {
    const state = createState()
    const content = '# repeat=off\n/patterns/beispiel.thr\n'
    state.playlists.set('einmal.txt', {
      filename: 'einmal.txt',
      content,
      ...parsePlaylistContent(content),
    })

    startPlaylist(state, 'einmal')
    state.startedMs = Date.now() - state.durationMs - 10
    const status = buildStatus(state)

    expect(status.running).toBe(false)
    expect(status.file).toBe('')
  })

  it('behaelt die Kugelposition beim Stop bei', () => {
    const state = createState()
    startRun(state, '/patterns/spirale.thr')
    state.startedMs = Date.now() - state.durationMs * 0.25
    const running = buildStatus(state)

    stopAll(state)
    const idle = buildStatus(state)
    expect(idle.running).toBe(false)
    expectSamePosition(running.theta, running.rho, idle.theta, idle.rho)

    // Ein zweiter Stop im Leerlauf darf die gemerkte Position nicht loeschen.
    stopAll(state)
    expectSamePosition(running.theta, running.rho, buildStatus(state).theta, buildStatus(state).rho)
  })
})
