// Verwaltung der Playlists auf der SD-Karte.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PlaylistView.svelte
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternTab.svelte
// Uebernommen: Playlists auflisten, starten und loeschen; die Playlist ist
// eine Textdatei auf der SD-Karte (`/playlists/<name>.txt`, eine Musterzeile
// pro Eintrag) und wird ueber denselben Upload-Mechanismus geschrieben wie
// die `.thr`-Dateien (PlaylistParse.cpp, Start via `$Playlist/Run`).
// Angepasst (Eigenentwicklung der Bedienung): Hier wird nur noch *verwaltet*
// (anlegen, bearbeiten, loeschen). Das Anlegen und Bearbeiten passiert im
// Dialog (`PlaylistDialog.tsx`), damit Erstellen und Verwalten nicht in
// einem Feld nebeneinander stehen. Jede Playlist zeigt das Cover ihres
// ersten Musters. **Starten** passiert im Player (Blatt "Was abspielen?").

import { useEffect, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import { ConfirmDialog } from './ConfirmDialog'
import { PatternThumb } from './PatternThumb'
import { PlusIcon } from './PlusIcon'
import { withoutExtension } from './PlaylistDialog'
import { isSystemPlaylist } from './playerModes'
import { usePlaylistItems } from './usePlaylistItems'

interface PlaylistPanelProps {
  client: TableClient
  /** Aendert sich, wenn im Studio ein neues Muster hochgeladen wurde. */
  refreshKey: number
  onChanged: () => void
  /** Neue Playlist anlegen (oeffnet den Dialog). */
  onCreate: () => void
  /** Vorhandene Playlist bearbeiten (oeffnet den Dialog). */
  onEdit: (filename: string) => void
  /** Meldung von aussen (z. B. aus dem Playlist-Dialog). */
  message?: string | null
  /** Eigene Ueberschrift ausblenden, wenn sie schon im Seitendialog steht. */
  compactHeader?: boolean
}

/** Eine bestehende Playlist als Kachel mit Cover und Aktionen. */
function PlaylistCard({
  client,
  filename,
  busy,
  onEdit,
  onDelete,
}: {
  client: TableClient
  filename: string
  busy: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const items = usePlaylistItems(client, filename)
  const cover = items && items.length > 0 ? items[0] : null

  return (
    <div className="playlist-card">
      <span className="playlist-card__main">
        {cover ? (
          <PatternThumb client={client} path={cover} size={48} label={`Vorschau ${withoutExtension(filename)}`} />
        ) : (
          <span className="playlist-card__placeholder" aria-hidden="true">
            ☰
          </span>
        )}
        <span className="playlist-card__text">
          <strong>{withoutExtension(filename)}</strong>
          <small>{items ? `${items.length} Muster` : '…'}</small>
        </span>
      </span>
      <button
        type="button"
        className="icon-button"
        aria-label={`Playlist ${withoutExtension(filename)} bearbeiten`}
        title="Bearbeiten"
        disabled={busy}
        onClick={onEdit}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 20h4l10-10-4-4L4 16v4Z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="m14 6 4 4" strokeLinecap="round" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-button icon-button--danger"
        aria-label={`Playlist ${withoutExtension(filename)} löschen`}
        title="Löschen"
        disabled={busy}
        onClick={onDelete}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  )
}

export function PlaylistPanel({
  client,
  refreshKey,
  onChanged,
  onCreate,
  onEdit,
  message: externalMessage,
  compactHeader = false,
}: PlaylistPanelProps) {
  const [playlists, setPlaylists] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [localMessage, setMessage] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  /** Dateiname der Playlist, fuer die der Loeschdialog offen ist. */
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    client
      .playlists()
      .then((next) => {
        // Vom Player erzeugte Loop-Dateien sind kein Inhalt der Bibliothek.
        if (!cancelled) setPlaylists(next.filter((name) => !isSystemPlaylist(name)))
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
  }, [client, refreshKey, reload])

  function askRemovePlaylist(filename: string) {
    setDeleteTarget(filename)
  }

  async function removeConfirmed() {
    if (!deleteTarget) return
    const filename = deleteTarget
    setBusy(`Löschen ${filename}`)
    setMessage(null)
    try {
      await client.deleteFile('/playlists', filename)
      setMessage(`${filename} gelöscht`)
      setReload((value) => value + 1)
      onChanged()
    } catch (err) {
      setMessage(`Löschen: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
      setDeleteTarget(null)
    }
  }

  return (
    <>
      <div className="playlist-manage">
      <div className={`studio-section-head${compactHeader ? ' studio-section-head--compact' : ''}`}>
        {!compactHeader && <h3>Playlists</h3>}
        <button
          type="button"
          className="icon-button icon-button--add"
          aria-label="Neue Playlist"
          title="Neue Playlist"
          onClick={onCreate}
        >
          <PlusIcon />
        </button>
      </div>

      <div className="playlist-cards">
        {playlists.length === 0 && (
          <p className="hint">{loading ? 'Lade Playlists …' : 'Noch keine Playlist auf der SD-Karte.'}</p>
        )}
        {playlists.map((filename) => (
          <PlaylistCard
            key={filename}
            client={client}
            filename={filename}
            busy={busy !== null}
            onEdit={() => onEdit(filename)}
            onDelete={() => askRemovePlaylist(filename)}
          />
        ))}
      </div>

      {(externalMessage ?? localMessage) && (
        <p
          className={`notice ${
            (externalMessage ?? localMessage ?? '').startsWith('Start:') ||
            (externalMessage ?? localMessage ?? '').startsWith('Löschen:')
              ? 'notice--error'
              : 'notice--ok'
          }`}
        >
          {externalMessage ?? localMessage}
        </p>
      )}
      </div>

      {deleteTarget && (
        <ConfirmDialog
          title="Playlist löschen"
          description={`Playlist „${withoutExtension(deleteTarget)}“ wirklich von der SD-Karte löschen?`}
          busy={busy !== null}
          onConfirm={() => void removeConfirmed()}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  )
}
