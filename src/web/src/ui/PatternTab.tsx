// Muster-Tab: Einstieg mit den beiden Arbeitsbereichen.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternTab.svelte
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternGenerator.svelte
//         original-source/myversion_generation/sandtable-studio/src/app.js
// Uebernommen: Aufbau des Muster-Tabs (Generator-Panel, Playlist-Bereich),
// grosses Vorschaufenster, Punktzahl als Chip, Primaeraktion am Panel-Ende.
// Die Generatoren selbst liegen im portierten Musterstudio.
// Angepasst (Eigenentwicklung der Bedienung): Das Tab ist jetzt eine
// Uebersicht mit zwei Kacheln - "Musterstudio" und "Playlists". Beide
// Bereiche oeffnen als Blatt (Bottom-Sheet) ueber die ganze Hoehe, statt
// als zwei aufgeklappte Abschnitte untereinander. Dadurch bleibt das Tab
// auf einem Blick lesbar und der Muster-Tab laeuft nicht mehr ueber
// mehrere Bildschirmhoehen.

import { useMemo, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { buildToolpath } from '../pattern/studio/pipeline'
import { loadStudioState } from '../pattern/studio/state'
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
  /** Zaehler fuer die Playlist-Liste: nach jedem Upload neu laden. */
  const [libraryVersion, setLibraryVersion] = useState(0)
  /** Studio-Blatt offen? */
  const [studioOpen, setStudioOpen] = useState(false)
  /** Zaehler: nach dem Schliessen des Studios die Vorschau neu lesen. */
  const [studioVersion, setStudioVersion] = useState(0)
  /** Playlist-Dialog: neu anlegen oder vorhandene bearbeiten. */
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; filename: string } | null>(null)
  /** Meldung aus dem Dialog (wird unten angezeigt). */
  const [playlistMessage, setPlaylistMessage] = useState<string | null>(null)

  // Vorschau des aktuellen Studio-Inhalts (steht im localStorage).
  const studio = useMemo(() => loadStudioState(), [studioVersion])
  const toolpath = useMemo(() => buildToolpath(studio), [studio])

  const layerCount = studio.layers.length
  const pointCount = toolpath.points.length

  return (
    <section className="tab-panel" aria-labelledby="pattern-title">
      <div className="panel hub">
        <div className="panel-heading">
          <h2 id="pattern-title" className="panel-title">
            Musterstudio & Playlists
          </h2>
        </div>

        <button type="button" className="hub-card" onClick={() => setStudioOpen(true)}>
          <span className="hub-card__preview" aria-hidden="true">
            <SandPreview vertices={toolpath.points} maxRadius={studio.machine.maxRadius} />
          </span>
          <span className="hub-card__text">
            <strong>Musterstudio</strong>
            <small>
              {layerCount} {layerCount === 1 ? 'Layer' : 'Layer'} · {pointCount.toLocaleString('de-DE')} Punkte
            </small>
          </span>
          <span className="hub-card__action">Öffnen</span>
        </button>

        <PlaylistPanel
          client={client}
          refreshKey={libraryVersion}
          message={playlistMessage}
          onChanged={onChanged}
          onCreate={() => setDialog({ mode: 'create' })}
          onEdit={(filename) => setDialog({ mode: 'edit', filename })}
        />
      </div>

      {studioOpen && (
        <div className="sheet-backdrop" role="presentation" onClick={() => setStudioOpen(false)}>
          <div
            className="sheet sheet--full"
            role="dialog"
            aria-modal="true"
            aria-label="Musterstudio"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sheet__grip" aria-hidden="true" />
            <div className="sheet__head">
              <h3>Musterstudio</h3>
              <button
                type="button"
                className="icon-button"
                aria-label="Musterstudio schließen"
                onClick={() => {
                  setStudioOpen(false)
                  setStudioVersion((value) => value + 1)
                }}
              >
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
