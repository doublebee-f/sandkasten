// Eigenes Modal für den Hardware-Testbereich.
//
// Eigenentwicklung (keine Portierung): Der Testbereich war nacheinander ein
// langer Block in den Einstellungen und danach ein eigener Tab. Jetzt liegt er
// als fester Dialog hinter einem Button im Einstellungs-Tab. Die eigentliche
// Logik bleibt in `TestPanel.tsx`; dieses Modul steuert nur Rahmen, Titel,
// Schliessen und Escape.

import { useEffect } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import type { ConnectionMode } from '../connection'
import { CloseIcon } from './CloseIcon'
import { TestPanel } from './TestPanel'

interface TestDialogProps {
  client: TableClient
  status: SandStatus | null
  error: string | null
  baseUrl: string
  mode: ConnectionMode
  refresh: () => void
  onClose: () => void
}

export function TestDialog({ onClose, ...panelProps }: TestDialogProps) {
  // Escape schliesst nur den Test-Dialog, nicht die ganze App.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="page-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="page-modal test-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="test-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="page-modal__head">
          <div>
            <h2 id="test-dialog-title">Testbereich</h2>
            <p className="page-modal__sub">
              Links nur abfragen, rechts aktiv eingreifen – Bewegungen bleiben gesperrt, bis du sie freigibst.
            </p>
          </div>
          <div className="page-modal__actions">
            <button type="button" className="icon-button" aria-label="Testbereich schließen" onClick={onClose}>
              <CloseIcon />
            </button>
          </div>
        </header>
        <div className="page-modal__body">
          <TestPanel {...panelProps} />
        </div>
      </div>
    </div>
  )
}
