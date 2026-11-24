// Eigener Tab für das Prototyptesting (Hardware-Inbetriebnahme).
//
// Eigenentwicklung (keine Portierung): Der Testbereich war vorher ein langer
// Block unter den Einstellungen. Jetzt hat er ein eigenes Blatt, damit klare
// Sicherheitsfreigabe und normale Diagnose nicht mit Verbindungsoptionen
// vermischt werden. Die eigentliche Logik bleibt in `TestPanel.tsx`.

import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import type { ConnectionMode } from '../connection'
import { TestPanel } from './TestPanel'

interface TestTabProps {
  client: TableClient
  status: SandStatus | null
  error: string | null
  baseUrl: string
  mode: ConnectionMode
  refresh: () => void
}

export function TestTab(props: TestTabProps) {
  return (
    <section className="tab-panel test-tab" aria-label="Prototyptesting">
      <TestPanel {...props} />
    </section>
  )
}
