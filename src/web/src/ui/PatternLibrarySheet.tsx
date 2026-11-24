// Bibliothek der gespeicherten Muster als grosser Seitendialog.
//
// Eigenentwicklung der Bedienung (keine Portierung): Der Muster-Tab zeigt nur
// eine kompakte Kachel; die Verwaltung der `.thr`-Dateien passiert in diesem
// Dialog mit fester Kopfzeile und scrollbarer Inhaltsflaeche. Neue Muster
// entstehen weiterhin im Musterstudio, das vom Plus-Knopf geoeffnet wird.

import { useEffect, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import { CloseIcon } from './CloseIcon'
import { PatternThumb } from './PatternThumb'
import { PlusIcon } from './PlusIcon'
import { withoutExtension } from './PlaylistDialog'

interface PatternLibrarySheetProps {
  client: TableClient
  onClose: () => void
  onChanged: () => void
  /** Musterstudio öffnen (vom Plus-Knopf hier oder von der Kachel). */
  onCreate: () => void
}

export function PatternLibrarySheet({ client, onClose, onChanged, onCreate }: PatternLibrarySheetProps) {
  const [patterns, setPatterns] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    client
      .patterns()
      .then((next) => {
        if (!cancelled) setPatterns(next)
      })
      .catch((err) => {
        if (!cancelled) setMessage(`Laden: ${err instanceof Error ? err.message : String(err)}`)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [client])

  async function remove(path: string) {
    const name = withoutExtension(path)
    if (!window.confirm(`Muster "${name}" wirklich löschen?`)) return
    setBusy(true)
    setMessage(null)
    try {
      // `patterns()` liefert relative Pfade (z. B. `custom/stern.thr`); die
      // Firmware haengt den Namen an /patterns, Verschachtelungen sind erlaubt.
      await client.deleteFile('/patterns', path)
      setPatterns((current) => current.filter((item) => item !== path))
      setMessage(`${name} gelöscht`)
      onChanged()
    } catch (err) {
      setMessage(`Löschen: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="page-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="page-modal__head">
          <div>
            <h2 id="library-title">Musterbibliothek</h2>
            <p className="page-modal__sub">
              {loading ? 'Lade Muster …' : `${patterns.length} Muster auf der SD-Karte.`}
            </p>
          </div>
          <div className="page-modal__actions">
            <button
              type="button"
              className="icon-button icon-button--add"
              aria-label="Neues Muster erstellen"
              title="Neues Muster"
              onClick={onCreate}
            >
              <PlusIcon />
            </button>
            <button type="button" className="icon-button" aria-label="Schließen" onClick={onClose}>
              <CloseIcon />
            </button>
          </div>
        </header>

        <div className="page-modal__body">
          <div className="library-list">
            {!loading && patterns.length === 0 && <p className="hint">Noch keine Muster gespeichert.</p>}
            {patterns.map((path) => (
              <div className="library-item" key={path}>
                <PatternThumb client={client} path={path} size={52} label={`Vorschau ${withoutExtension(path)}`} />
                <span className="library-item__text">
                  <strong>{withoutExtension(path)}</strong>
                  <small>{path}</small>
                </span>
                <button
                  type="button"
                  className="icon-button icon-button--danger"
                  aria-label={`Muster ${withoutExtension(path)} löschen`}
                  title="Löschen"
                  disabled={busy}
                  onClick={() => void remove(path)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>

        {message && (
          <footer className="page-modal__footer">
            <p className={`notice ${message.startsWith('Löschen:') ? 'notice--error' : 'notice--ok'}`}>{message}</p>
          </footer>
        )}
      </div>
    </div>
  )
}
