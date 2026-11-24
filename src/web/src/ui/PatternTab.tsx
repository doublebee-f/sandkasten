// Muster-Tab: zwei kompakte Bereiche "Muster" und "Playlist".
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternTab.svelte
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternGenerator.svelte
//         original-source/myversion_generation/sandtable-studio/src/app.js
// Uebernommen: Aufbau des Muster-Tabs (Generator-Panel, Playlist-Bereich),
// grosses Vorschaufenster, Punktzahl als Chip, Primaeraktion am Panel-Ende.
// Die Generatoren selbst liegen im portierten Musterstudio.
// Angepasst (Eigenentwicklung der Bedienung): Statt zwei aufgeklappter
// Abschnitte gibt es jetzt zwei Kacheln. Die Kacheln oeffnen grosse
// Seitendialoge mit fester Kopfzeile und eigener Scrollflaeche; das Plus zum
// Anlegen sitzt dort oben, damit die Uebersicht ruhig bleibt. Starten passiert
// im Player ("Was abspielen").

import { useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { CloseIcon } from './CloseIcon'
import { PatternIcon, PlaylistIcon } from './HubIcons'
import { PatternLibrarySheet } from './PatternLibrarySheet'
import { PatternStudio } from './PatternStudio'
import { PlaylistDialog } from './PlaylistDialog'
import { PlaylistPanel } from './PlaylistPanel'

interface PatternTabProps {
  client: TableClient
  status: SandStatus | null
  onChanged: () => void
}

export function PatternTab({ client, status, onChanged }: PatternTabProps) {
  /** Zaehler: nach jedem Upload/Dialog die Bibliothek neu lesen. */
  const [libraryVersion, setLibraryVersion] = useState(0)
  /** Blaetter: Musterstudio, Muster-Bibliothek und Playlist-Verwaltung. */
  const [studioOpen, setStudioOpen] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [playlistOpen, setPlaylistOpen] = useState(false)
  /** Playlist-Dialog: neu anlegen oder vorhandene bearbeiten. */
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; filename: string } | null>(null)
  /** Meldung aus dem Dialog (wird im Playlist-Blatt angezeigt). */
  const [playlistMessage, setPlaylistMessage] = useState<string | null>(null)

  function closeStudio() {
    setStudioOpen(false)
    setLibraryOpen(false)
    setLibraryVersion((value) => value + 1)
    onChanged()
  }

  return (
    <section className="tab-panel" aria-labelledby="pattern-title">
      <div className="panel hub">
        <div className="panel-heading">
          <h2 id="pattern-title" className="panel-title">
            Muster
          </h2>
        </div>

        <div className="hub-tiles">
          <button type="button" className="hub-tile" onClick={() => setLibraryOpen(true)}>
            <span className="hub-tile__preview" aria-hidden="true">
              <PatternIcon />
            </span>
            <span className="hub-tile__text">
              <strong>Muster</strong>
            </span>
          </button>

          <button type="button" className="hub-tile" onClick={() => setPlaylistOpen(true)}>
            <span className="hub-tile__preview" aria-hidden="true">
              <PlaylistIcon />
            </span>
            <span className="hub-tile__text">
              <strong>Playlist</strong>
            </span>
          </button>
        </div>
      </div>

      {libraryOpen && (
        <PatternLibrarySheet
          client={client}
          onClose={() => setLibraryOpen(false)}
          onChanged={() => {
            setLibraryVersion((value) => value + 1)
            onChanged()
          }}
          onCreate={() => setStudioOpen(true)}
        />
      )}

      {playlistOpen && (
        <div
          className="page-modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPlaylistOpen(false)
          }}
        >
          <div
            className="page-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="playlists-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="page-modal__head">
              <div>
                <h2 id="playlists-title">Playlists</h2>
                <p className="page-modal__sub">Abläufe auf der SD-Karte verwalten und starten.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Schließen"
                onClick={() => setPlaylistOpen(false)}
              >
                <CloseIcon />
              </button>
            </header>
            <div className="page-modal__body">
              <PlaylistPanel
                client={client}
                refreshKey={libraryVersion}
                message={playlistMessage}
                onChanged={onChanged}
                onCreate={() => setDialog({ mode: 'create' })}
                onEdit={(filename) => setDialog({ mode: 'edit', filename })}
                compactHeader
              />
            </div>
          </div>
        </div>
      )}

      {studioOpen && (
        <div className="page-modal-backdrop" role="presentation" onClick={closeStudio}>
          <div
            className="page-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="page-modal__head">
              <div>
                <h2 id="studio-dialog-title">Musterstudio</h2>
                <p className="page-modal__sub">Formen kombinieren und als .thr speichern.</p>
              </div>
              <button type="button" className="icon-button" aria-label="Musterstudio schließen" onClick={closeStudio}>
                <CloseIcon />
              </button>
            </header>
            <div className="page-modal__body">
              <PatternStudio
                client={client}
                status={status}
                onChanged={onChanged}
                onUploaded={() => setLibraryVersion((value) => value + 1)}
              />
            </div>
          </div>
        </div>
      )}

      {dialog && (
        <PlaylistDialog
          client={client}
          mode={dialog.mode}
          filename={dialog.mode === 'edit' ? dialog.filename : undefined}
          onClose={() => setDialog(null)}
          onSaved={(text) => {
            setPlaylistMessage(text)
            setLibraryVersion((value) => value + 1)
            onChanged()
          }}
        />
      )}
    </section>
  )
}
