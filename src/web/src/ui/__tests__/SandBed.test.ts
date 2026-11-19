// Tests zur Fortschrittserkennung des Live-Sandbetts.
//
// Warum: Ein kleiner Ruecksprung zwischen zwei Statusabfragen darf nicht als
// Neustart gewertet werden. Frueher wurde dadurch das Hohenfeld geleert und die
// Spur bis zur aktuellen Kugelposition neu gezeichnet - die Kugel schien zu
// teleportieren und hinterliess nur einen runden Abdruck.

import { describe, expect, it } from 'vitest'
import { isProgressRestart } from '../SandBed'

describe('isProgressRestart', () => {
  it('ignoriert kleine Rueckspruenge zwischen zwei Abfragen', () => {
    expect(isProgressRestart(0.6, 0.58)).toBe(false)
    expect(isProgressRestart(0.6, 0.55)).toBe(false)
  })

  it('erkennt einen echten Neustart nahe Null', () => {
    expect(isProgressRestart(1, 0.01)).toBe(true)
    expect(isProgressRestart(0.7, 0.1)).toBe(true)
  })

  it('erkennt normales Vorwaertslaufen nicht als Neustart', () => {
    expect(isProgressRestart(0.2, 0.25)).toBe(false)
  })
})
