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

import { useEffect, useMemo, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { useMachineSettings } from '../hooks/useMachineSettings'
import { buildToolpath } from '../pattern/studio/pipeline'
import { loadStudioState } from '../pattern/studio/state'
import { CloseIcon } from './CloseIcon'
import { PatternLibrarySheet } from './PatternLibrarySheet'
import { PatternStudio } from './PatternStudio'
import { PlaylistDialog } from './PlaylistDialog'
import { PlaylistPanel } from './PlaylistPanel'
import { SandPreview } from './SandPreview'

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
  /** Zaehler: nach dem Schliessen des Studios die Vorschau neu lesen. */
  const [studioVersion, setStudioVersion] = useState(0)
  /** Playlist-Dialog: neu anlegen oder vorhandene bearbeiten. */
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; filename: string } | null>(null)
  /** Meldung aus dem Dialog (wird im Playlist-Blatt angezeigt). */
  const [playlistMessage, setPlaylistMessage] = useState<string | null>(null)
  /** Anzahl gespeicherter Muster/Playlists fuer die Kacheln. */
  const [counts, setCounts] = useState({ patterns: 0, playlists: 0 })

  // Vorschau des aktuellen Studio-Inhalts (steht im localStorage). Der
  // Tischradius kommt aus der zentralen Maschineneinstellung, damit eine
  // Änderung in den Einstellungen die Kachel sofort aktualisiert.
  const machine = useMachineSettings()
  const studio = useMemo(() => loadStudioState(), [studioVersion, machine])
  const toolpath = useMemo(() => buildToolpath({ ...studio, machine }), [studio, machine])

  const pointCount = toolpath.points.length

  useEffect(() => {
    let cancelled = false
    Promise.all([client.patterns(), client.playlists()])
      .then(([patterns, playlists]) => {
        if (!cancelled) setCounts({ patterns: patterns.length, playlists: playlists.length })
      })
      .catch(() => {
        if (!cancelled) setCounts({ patterns: 0, playlists: 0 })
      })
    return () => {
      cancelled = true
    }
  }, [client, libraryVersion, studioVersion])

  function closeStudio() {
    setStudioOpen(false)
    setLibraryOpen(false)
    setStudioVersion((value) => value + 1)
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
              <SandPreview vertices={toolpath.points} maxRadius={machine.maxRadius} />
            </span>
            <span className="hub-tile__text">
              <strong>Muster</strong>
              <small>
                {counts.patterns} gespeichert · {pointCount.toLocaleString('de-DE')} Punkte
              </small>
            </span>
          </button>

          <button type="button" className="hub-tile" onClick={() => setPlaylistOpen(true)}>
            <span className="hub-tile__preview hub-tile__preview--icon" aria-hidden="true">
              ☰
            </span>
            <span className="hub-tile__text">
              <strong>Playlist</strong>
              <small>
                {counts.playlists} {counts.playlists === 1 ? 'Playlist' : 'Playlists'} gespeichert
              </small>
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
        <div className="sheet-backdrop" role="presentation" onClick={closeStudio}>
          <div
            className="sheet sheet--full sheet--studio"
            role="dialog"
            aria-modal="true"
            aria-label="Musterstudio"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sheet__grip" aria-hidden="true" />
            <div className="sheet__head">
              <h3>Musterstudio</h3>
              <button type="button" className="icon-button" aria-label="Musterstudio schließen" onClick={closeStudio}>
                ✕
              </button>
            </div>
            <PatternStudio
              client={client}
              status={status}
              onChanged={onChanged}
              onUploaded={() => setLibraryVersion((value) => value + 1)}
            />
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
