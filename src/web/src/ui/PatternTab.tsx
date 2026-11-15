// Muster-Tab: Musterstudio (Layer, Formen, Vorschau, `.thr`-Export) und
// darunter der Playlist-Editor.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternTab.svelte
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternGenerator.svelte
//         original-source/myversion_generation/sandtable-studio/src/app.js
// Uebernommen: Aufbau des Muster-Tabs (Generator-Panel oben, Playlist-Bereich
// darunter), grosses Vorschaufenster, Punktzahl als Chip, Primaeraktion am
// Panel-Ende. Die Generatoren selbst liegen im portierten Musterstudio.
// Angepasst: React; das Studio ersetzt den frueheren Einzel-Spiral-Generator,
// die Sandify-Spirale ist jetzt ein Formtyp ("Wischer: Spiral") im Studio.

import { useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { PatternStudio } from './PatternStudio'
import { PlaylistPanel } from './PlaylistPanel'

interface PatternTabProps {
  client: TableClient
  status: SandStatus | null
  onChanged: () => void
}

export function PatternTab({ client, status, onChanged }: PatternTabProps) {
  /** Zaehler fuer die Playlist-Liste: nach jedem Upload neu laden. */
  const [libraryVersion, setLibraryVersion] = useState(0)

  return (
    <section className="tab-panel" aria-labelledby="pattern-title">
      <PatternStudio
        client={client}
        status={status}
        onChanged={onChanged}
        onUploaded={() => setLibraryVersion((value) => value + 1)}
      />
      <PlaylistPanel client={client} refreshKey={libraryVersion} onChanged={onChanged} />
    </section>
  )
}
