// Kleiner Bestätigungsdialog für zerstörende Aktionen (Löschen).
//
// Eigenentwicklung (keine Portierung): `window.confirm()` ist auf dem Handy
// je nach Browser uneinheitlich und passt optisch nicht zu den Seitendialogen.
// Dieser Dialog nutzt dieselben Klassen wie die anderen Modale und kann auch
// über einer geöffneten Musterbibliothek bzw. Playlist-Verwaltung liegen.

interface ConfirmDialogProps {
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel = 'Löschen',
  cancelLabel = 'Abbrechen',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div
      className="modal-backdrop modal-backdrop--nested"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className="modal__head">
          <h2 id="confirm-title" className="modal__title">
            {title}
          </h2>
        </div>
        <div className="modal__body">
          <p className="hint">{description}</p>
          <div className="button-row">
            <button type="button" className="touch-button" onClick={onCancel} disabled={busy}>
              {cancelLabel}
            </button>
            <button
              type="button"
              className="touch-button touch-button--danger"
              onClick={onConfirm}
              disabled={busy}
            >
              {busy ? 'Lösche …' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
