// Die Player-Leiste soll Shuffle und Wiederholung direkt sichtbar anbieten.
// Der Server-Render prüft nur die Bedienoberfläche, nicht den Netzwerkverkehr.

import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TableClient } from '../../api/TableClient'
import type { SandStatus } from '../../api/types'
import { PlayerBar } from '../PlayerBar'

const client = new TableClient('')

const status = {
  state: 'Idle',
  file: '',
  running: false,
  progress: 0,
  elapsed: 0,
  playlist: { active: false, name: '' },
} as SandStatus

describe('PlayerBar: Zusatzsteuerung', () => {
  it('zeigt Shuffle und den Wiederhol-Knopf mit aktuellem Modus', () => {
    const html = renderToString(
      <PlayerBar client={client} status={status} refresh={() => {}} />,
    )
    expect(html).toContain('Zufallsmuster starten')
    expect(html).toContain('Wiederholung: Aus')
    expect(html).toContain('aria-pressed="false"')
  })
})
