// Inhalt einer Playlist (die Muster in ihrer Reihenfolge).
//
// Quelle: src/firmware/FluidNC/src/Playlist.cpp (Format: eine Zeile je
//         Muster, Pfad ab `/patterns/...`; Kommentare mit `#` erlaubt)
//
// Eigenentwicklung: der Abruf als Hook, damit both die Verwaltung und der
// Player dieselbe Liste benutzen.

import { useEffect, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import { parsePlaylistContent } from './PlaylistDialog'

/**
 * Muster einer Playlist laden.
 *
 * @param client   Verbindung zum Tisch
 * @param filename Dateiname der Playlist (mit .txt) oder null
 * @returns die Musterpfade oder null, solange noch nicht geladen ist
 */
export function usePlaylistItems(client: TableClient, filename: string | null): string[] | null {
  const [items, setItems] = useState<string[] | null>(null)

  useEffect(() => {
    if (!filename) {
      setItems(null)
      return
    }
    let cancelled = false
    void client
      .fetchFile(`/playlists/${filename}`)
      .then((text) => {
        if (!cancelled) setItems(parsePlaylistContent(text))
      })
      .catch(() => {
        if (!cancelled) setItems([])
      })
    return () => {
      cancelled = true
    }
  }, [client, filename])

  return items
}
