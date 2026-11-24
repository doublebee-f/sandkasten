// Die Gesamtzeit im Player darf nicht alle 100 ms mit dem geglaetteten Balken
// flattern. Der Test sichert, dass die Schaetzung nur aus den rohen Werten
// *einer* Statusabfrage kommt und ungueltige Werte abgefangen werden.

import { describe, expect, it } from 'vitest'
import type { SandStatus } from '../../api/types'
import { estimateTotalSeconds } from '../PlayerBar'

/** Minimaler Status: fuer die Zeitrechnung reichen progress und elapsed. */
function statusWith(progress: number, elapsed: number): SandStatus {
  return { progress, elapsed } as SandStatus
}

describe('PlayerBar: Gesamtzeit', () => {
  it('rechnet aus den rohen Werten eines Samples', () => {
    expect(estimateTotalSeconds(statusWith(0.25, 30))).toBe(120)
    expect(estimateTotalSeconds(statusWith(1, 60))).toBe(60)
  })

  it('zeigt nichts an, solange kein Fortschritt oder keine Laufzeit vorliegt', () => {
    expect(estimateTotalSeconds(null)).toBe(0)
    expect(estimateTotalSeconds(statusWith(0, 10))).toBe(0)
    expect(estimateTotalSeconds(statusWith(0.4, 0))).toBe(0)
    expect(estimateTotalSeconds(statusWith(-1, 10))).toBe(0) // Clear-Muster
  })

  it('klemmt ungueltigen Fortschritt auf 1', () => {
    expect(estimateTotalSeconds(statusWith(1.5, 30))).toBe(30)
  })
})
