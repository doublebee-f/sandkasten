// Blatt "Was abspielen?" - hier wird gestartet, nicht im Muster-Tab.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerQueue.svelte
//         (Bibliothek/Queue im Player, Kacheln mit Cover)
//         original-source/dune-weaver-firmware/API.md
//         (`$Sand/Run=/patterns/<datei>` startet ein Muster,
//          `$Playlist/Run=<name>` startet eine Playlist)
// Uebernommen: das Prinzip "der Player sammelt, was laufen kann" mit
// Kacheln und Cover.
// Angepasst (Eigenentwicklung der Bedienung): zwei Abschnitte - Playlists und
// Muster - als Blatt ueber der Seite; im Muster-Tab wird nur noch verwaltet
// (erstellen, aendern, loeschen).

import { useEffect, useMemo, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import { PatternThumb } from './PatternThumb'
import { isSystemPlaylist } from './playerModes'
import { usePlaylistItems } from './usePlaylistItems'

interface StartSheetProps {
  client: TableClient
  onClose: () => void
  /** Nach dem Start: Status neu laden. */
  onStarted: () => void
}

/** Eine Playlist als Kachel (Cover = erstes Muster). */
function StartPlaylist({
  client,
  filename,
  busy,
  onStart,
}: {
  client: TableClient
  filename: string
  busy: boolean
  onStart: () => void
}) {
  const items = usePlaylistItems(client, filename)
  const cover = items && items.length > 0 ? items[0] : null

  return (
    <button type="button" className="start-item" disabled={busy} onClick={onStart}>
      {cover ? (
        <PatternThumb client={client} path={cover} size={44} label={`Vorschau ${filename}`} />
      ) : (
        <span className="start-item__placeholder" aria-hidden="true">
          ☰
        </span>
      )}
      <span className="start-item__text">
        <strong>{filename.replace(/\.[^.]+$/, '')}</strong>
        <small>{items ? `${items.length} Muster` : '…'}</small>
      </span>
      <span className="start-item__play" aria-hidden="true">
        ▶
      </span>
    </button>
  )
}

export function StartSheet({ client, onClose, onStarted }: StartSheetProps) {
  const [patterns, setPatterns] = useState<string[]>([])
  const [playlists, setPlaylists] = useState<string[]>([])
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([client.patterns(), client.playlists()])
      .then(([nextPatterns, nextPlaylists]) => {
        if (cancelled) return
        setPatterns(nextPatterns)
        setPlaylists(nextPlaylists.filter((name) => !isSystemPlaylist(name)))
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [client])

  const visiblePatterns = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    return needle ? patterns.filter((path) => path.toLowerCase().includes(needle)) : patterns
  }, [patterns, filter])

  async function startPlaylist(filename: string) {
    setBusy(filename)
    setError(null)
    try {
      await client.runPlaylist(filename)
      onStarted()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  async function startPattern(path: string) {
    setBusy(path)
    setError(null)
    try {
      await client.run(`/patterns/${path.replace(/^\/patterns\//, '')}`)
      onStarted()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <div
        className="sheet sheet--tall"
        role="dialog"
        aria-modal="true"
        aria-label="Was abspielen"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet__grip" aria-hidden="true" />
        <div className="sheet__head">
          <h3>Was abspielen?</h3>
          <button type="button" className="icon-button" aria-label="Schließen" onClick={onClose}>
            ✕
          </button>
        </div>

        {playlists.length > 0 && (
          <>
            <div className="sheet__head sheet__head--sub">
              <h4>Playlists</h4>
            </div>
            <div className="start-list">
              {playlists.map((filename) => (
                <StartPlaylist
                  key={filename}
                  client={client}
                  filename={filename}
                  busy={busy !== null}
                  onStart={() => void startPlaylist(filename)}
                />
              ))}
            </div>
          </>
        )}

        <div className="sheet__head sheet__head--sub">
          <h4>Muster</h4>
          <span>{patterns.length} auf der SD-Karte</span>
        </div>

        <input
          className="sheet__search"
          type="search"
          value={filter}
          placeholder="Muster suchen …"
          onChange={(event) => setFilter(event.target.value)}
        />

        <div className="pattern-grid pattern-grid--compact">
          {visiblePatterns.length === 0 && (
            <p className="hint">{loading ? 'Lade Muster …' : 'Keine Muster gefunden.'}</p>
          )}
          {visiblePatterns.map((path) => (
            <button
              key={path}
              type="button"
              className="pattern-card"
              disabled={busy !== null}
              onClick={() => void startPattern(path)}
            >
              <span className="pattern-card__cover">
                <PatternThumb client={client} path={path} size={72} label={`Muster ${path}`} />
              </span>
              <span className="pattern-card__name">{path.replace(/\.[^.]+$/, '')}</span>
            </button>
          ))}
        </div>

        {error && <p className="notice notice--error">{error}</p>}
      </div>
    </div>
  )
}
