// Die eingeklappte Player-Leiste zeigt nur Cover und Start/Pause. Shuffle,
// Skip, Wiederholung und alle Hinweistexte gehören in den großen Player.
// Der Server-Render prüft nur die Bedienoberfläche, nicht den Netzwerkverkehr.

import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TableClient } from '../../api/TableClient'
import type { SandStatus } from '../../api/types'
import { PlayerBar } from '../PlayerBar'
import { PlayerModal } from '../PlayerModal'
import type { PlayerModes } from '../usePlayerModes'

const client = new TableClient('')

const status = {
  state: 'Idle',
  file: '',
  running: false,
  progress: 0,
  elapsed: 0,
  playlist: { active: false, name: '' },
} as SandStatus

const modes: PlayerModes = {
  repeat: 'all',
  shuffleOn: true,
  toggleShuffle: async () => {},
  cycleRepeat: async () => {},
}

describe('Player: kompakte Leiste und voller Modus', () => {
  it('zeigt in der eingeklappten Leiste nur Cover und Start/Pause', () => {
    const html = renderToString(<PlayerBar client={client} status={status} refresh={() => {}} />)

    expect(html).toContain('aria-label="Player öffnen"')
    // Bei stehendem Tisch oeffnet der Knopf die Musterauswahl.
    expect(html).toContain('aria-label="Abspielen"')
    expect(html).not.toContain('aria-label="Zufallswiedergabe"')
    expect(html).not.toContain('aria-label="Nächstes Muster"')
    expect(html).not.toContain('Wiederholung:')
    expect(html).not.toContain('Kein Muster')
    expect(html).not.toContain('Bereit für ein Muster')
  })

  it('behält Shuffle, Skip und Wiederholung im ausgeklappten Player', () => {
    const html = renderToString(
      <PlayerModal client={client} status={status} refresh={() => {}} modes={modes} onClose={() => {}} />,
    )

    expect(html).toContain('aria-label="Zufallswiedergabe" aria-pressed="true"')
    expect(html).toContain('aria-label="Nächstes Muster"')
    expect(html).toContain('aria-label="Wiederholung: Ganze Liste"')
  })
})
