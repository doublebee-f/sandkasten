// Playlist-Editor unter dem Muster-Tab.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PlaylistView.svelte
//         original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternTab.svelte
// Uebernommen: Playlist anlegen/starten/loeschen, Muster-Mehrfachauswahl,
// aufgeraeumte Listen mit Primaeraktion.
// Angepasst: kein Node-Backend. Die Playlist ist eine Textdatei auf der
// SD-Karte (`/playlists/<name>.txt`, eine Musterzeile pro Eintrag) und wird
// ueber denselben Upload-Mechanismus wie die .thr-Dateien geschrieben.
// Siehe PlaylistParse.cpp (Format) und Playlist.cpp (Start via $Playlist/Run).

import { useEffect, useMemo, useState } from 'react'
import type { TableClient } from '../api/TableClient'

interface PlaylistPanelProps {
  client: TableClient
  /** Aendert sich, wenn im Generator ein neues Muster hochgeladen wurde. */
  refreshKey: number
  onChanged: () => void
}

/** Dateinamen auf sichere Zeichen reduzieren (SD-Karte, URLs, Kommandos). */
function toPlaylistFile(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'playlist'}.txt`
}

/** Dateiendung fuer die Anzeige entfernen ("abend.txt" -> "abend"). */
function withoutExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

/**
 * Playlist-Inhalt bauen: eine Musterzeile pro Eintrag.
 * Die Firmware ergaenzt zwar selbst einen fuehrenden `/`, wir schreiben aber
 * direkt den vollstaendigen Pfad `/patterns/<datei>`.
 */
export function buildPlaylistContent(patterns: string[]): string {
  const header = `# Sandtisch-Playlist (${patterns.length} Muster)\n`
  return header + patterns.map((path) => (path.startsWith('/') ? path : `/patterns/${path}`)).join('\n') + '\n'
}

export function PlaylistPanel({ client, refreshKey, onChanged }: PlaylistPanelProps) {
  const [patterns, setPatterns] = useState<string[]>([])
  const [playlists, setPlaylists] = useState<string[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [playlistName, setPlaylistName] = useState('')
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([client.patterns(), client.playlists()])
      .then(([nextPatterns, nextPlaylists]) => {
        if (cancelled) return
        setPatterns(nextPatterns)
        setPlaylists(nextPlaylists)
        // Auswahl auf weiterhin vorhandene Muster begrenzen.
        setSelected((current) => new Set([...current].filter((path) => nextPatterns.includes(path))))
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

  const visiblePatterns = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    return needle ? patterns.filter((path) => path.toLowerCase().includes(needle)) : patterns
  }, [patterns, filter])

  function toggle(path: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  async function createPlaylist() {
    const chosen = patterns.filter((path) => selected.has(path))
    if (chosen.length === 0) {
      setMessage('Bitte mindestens ein Muster auswählen.')
      return
    }

    const filename = toPlaylistFile(playlistName)
    const target = `/playlists/${filename}`
    setBusy('Anlegen')
    setMessage(null)
    try {
      await client.upload(target, buildPlaylistContent(chosen))
      setMessage(`${target} mit ${chosen.length} Mustern angelegt`)
      setPlaylistName('')
      setSelected(new Set())
      setReload((value) => value + 1)
      onChanged()
    } catch (err) {
      setMessage(`Fehler: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  async function startPlaylist(filename: string) {
    setBusy(`Start ${filename}`)
    setMessage(null)
    try {
      await client.runPlaylist(filename)
      setMessage(`Playlist ${withoutExtension(filename)} gestartet`)
      onChanged()
    } catch (err) {
      setMessage(`Start: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  async function removePlaylist(filename: string) {
    if (!window.confirm(`Playlist "${withoutExtension(filename)}" wirklich löschen?`)) return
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
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Playlist</p>
          <h2 className="panel-title">Muster zu einer Playlist bündeln</h2>
          <p className="panel-subtitle">Reihenfolge folgt der Liste. Start über den Player oder hier.</p>
        </div>
        <span className="chip">{selected.size} gewählt</span>
      </div>

      <div className="form-stack playlist-editor">
        <label className="field">
          <span>Name der Playlist</span>
          <input
            type="text"
            value={playlistName}
            placeholder="z. B. abend"
            onChange={(event) => setPlaylistName(event.target.value)}
          />
          <small>
            Wird als <code>/playlists/{toPlaylistFile(playlistName)}</code> auf der SD-Karte gespeichert.
          </small>
        </label>

        <label className="field">
          <span>Muster filtern</span>
          <input type="text" value={filter} placeholder="Suchen …" onChange={(event) => setFilter(event.target.value)} />
        </label>

        <div className="checklist" role="group" aria-label="Muster für die Playlist auswählen">
          {visiblePatterns.length === 0 && <p className="hint">{loading ? 'Lade Muster …' : 'Keine Muster gefunden.'}</p>}
          {visiblePatterns.map((path) => (
            <label key={path} className={`checklist__item${selected.has(path) ? ' checklist__item--active' : ''}`}>
              <input type="checkbox" checked={selected.has(path)} onChange={() => toggle(path)} />
              <span className="checklist__name">{path}</span>
            </label>
          ))}
        </div>

        <div className="button-row">
          <button
            type="button"
            className="touch-button touch-button--primary"
            disabled={busy !== null || selected.size === 0}
            onClick={() => void createPlaylist()}
          >
            {busy === 'Anlegen' ? 'Lege an …' : 'Playlist anlegen'}
          </button>
          <button type="button" className="touch-button" onClick={() => setReload((value) => value + 1)} disabled={busy !== null}>
            ⟳ Neu laden
          </button>
        </div>
      </div>

      <div className="playlist-list">
        <p className="tile__label">Vorhandene Playlists</p>
        {playlists.length === 0 && <p className="hint">{loading ? 'Lade Playlists …' : 'Noch keine Playlist auf der SD-Karte.'}</p>}
        {playlists.map((filename) => (
          <div key={filename} className="playlist-item">
            <span className="playlist-item__icon" aria-hidden="true">
              ☰
            </span>
            <span className="playlist-item__name">
              <strong>{withoutExtension(filename)}</strong>
              <small>{filename}</small>
            </span>
            <button
              type="button"
              className="icon-button"
              aria-label={`Playlist ${withoutExtension(filename)} starten`}
              title="Starten"
              disabled={busy !== null}
              onClick={() => void startPlaylist(filename)}
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="m8 5 11 7-11 7V5Z" />
              </svg>
            </button>
            <button
              type="button"
              className="icon-button icon-button--danger"
              aria-label={`Playlist ${withoutExtension(filename)} löschen`}
              title="Löschen"
              disabled={busy !== null}
              onClick={() => void removePlaylist(filename)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        ))}
      </div>

      {message && (
        <p className={`notice ${message.startsWith('Fehler') || message.startsWith('Start:') || message.startsWith('Löschen:') ? 'notice--error' : 'notice--ok'}`}>
          {message}
        </p>
      )}
    </div>
  )
}
