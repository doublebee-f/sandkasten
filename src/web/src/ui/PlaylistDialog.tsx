// Dialog zum Anlegen und Bearbeiten einer Playlist.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PlaylistView.svelte
//         (Playlist anlegen, Musterauswahl, Liste)
// Uebernommen: Playlist benennen, Muster auswaehlen, Reihenfolge festlegen,
// Speichern als Textdatei auf der SD-Karte.
// Angepasst (Eigenentwicklung der Bedienung): Alles liegt in einem Dialog -
// erst die fertige Playlist oben (Reihenfolge per Ziehen), darunter das
// Muster-Raster zum Hinzufuegen. Vorher brauchte man drei Schritte
// (Muster antippen, Leiste, Dialog). Beim Bearbeiten einer vorhandenen
// Playlist wird deren Inhalt geladen und wieder zurueckgeschrieben.
//
// Die Playlist bleibt eine `.txt` auf der SD-Karte: eine Zeile je Muster
// (Format: PlaylistParse.cpp, Start via `$Playlist/Run`).

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import { PatternThumb } from './PatternThumb'
import { useDragReorder } from './useDragReorder'

export interface PlaylistDialogProps {
  client: TableClient
  /** 'create' = neu anlegen, 'edit' = vorhandene Playlist aendern. */
  mode: 'create' | 'edit'
  /** Dateiname (mit .txt) beim Bearbeiten. */
  filename?: string
  onClose: () => void
  onSaved: (message: string) => void
}

/** Dateinamen auf sichere Zeichen reduzieren (SD-Karte, URLs, Kommandos). */
export function toPlaylistFile(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'playlist'}.txt`
}

/** Dateiendung fuer die Anzeige entfernen ("abend.txt" -> "abend"). */
export function withoutExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

/** Anzeigename eines Musters: Dateiname ohne Endung. */
export function patternLabel(path: string): string {
  const relative = path.replace(/^\/patterns\//, '')
  const parts = relative.split('/')
  return withoutExtension(parts[parts.length - 1] ?? relative)
}

/** Ordnername eines Musters (falls es einen gibt). */
export function patternFolder(path: string): string {
  const relative = path.replace(/^\/patterns\//, '')
  const parts = relative.split('/')
  return parts.length > 1 ? parts.slice(0, -1).join('/') : ''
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

/** Playlist-Datei der Firmware lesen (eine Zeile je Muster). */
export function parsePlaylistContent(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.split('#')[0].trim())
    .filter(Boolean)
    .map((line) => (line.startsWith('/') ? line : `/patterns/${line}`))
}

export function PlaylistDialog({ client, mode, filename, onClose, onSaved }: PlaylistDialogProps) {
  const [patterns, setPatterns] = useState<string[]>([])
  const [picked, setPicked] = useState<string[]>([])
  const [name, setName] = useState(mode === 'edit' ? withoutExtension(filename ?? '') : '')
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Musterliste und (beim Bearbeiten) den Inhalt der Playlist laden.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const tasks: Promise<unknown>[] = [client.patterns()]
    if (mode === 'edit' && filename) {
      tasks.push(
        client.fetchFile(`/playlists/${filename}`).then((text) => {
          if (!cancelled) setPicked(parsePlaylistContent(text))
        }),
      )
    }
    Promise.all(tasks)
      .then(([nextPatterns]) => {
        if (!cancelled) setPatterns((nextPatterns as string[]) ?? [])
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
  }, [client, mode, filename])

  const visiblePatterns = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    return needle ? patterns.filter((path) => path.toLowerCase().includes(needle)) : patterns
  }, [patterns, filter])

  function toggle(path: string) {
    setPicked((current) => (current.includes(path) ? current.filter((entry) => entry !== path) : [...current, path]))
  }

  const reorder = useCallback((from: number, to: number) => {
    setPicked((current) => {
      if (from === to || from < 0 || to < 0 || from >= current.length || to >= current.length) return current
      const next = [...current]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      return next
    })
  }, [])

  const { listRef, drag, beginDrag, offsetFor } = useDragReorder(picked.length, reorder)

  async function save() {
    if (picked.length === 0) {
      setError('Bitte mindestens ein Muster auswählen.')
      return
    }
    const target = mode === 'edit' && filename ? `/playlists/${filename}` : `/playlists/${toPlaylistFile(name)}`
    setBusy(true)
    setError(null)
    try {
      await client.upload(target, buildPlaylistContent(picked))
      onSaved(
        mode === 'edit'
          ? `${target} mit ${picked.length} Mustern gespeichert`
          : `${target} mit ${picked.length} Mustern angelegt`,
      )
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <div
        className="sheet sheet--tall"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'edit' ? 'Playlist bearbeiten' : 'Neue Playlist'}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet__grip" aria-hidden="true" />
        <div className="sheet__head">
          <h3>{mode === 'edit' ? 'Playlist bearbeiten' : 'Neue Playlist'}</h3>
          <button type="button" className="icon-button" aria-label="Schließen" onClick={onClose}>
            ✕
          </button>
        </div>

        <label className="field">
          <span>Name</span>
          <input
            type="text"
            value={name}
            placeholder="z. B. abend"
            disabled={mode === 'edit'}
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        <div className="sheet__head sheet__head--sub">
          <h4>Muster in der Playlist ({picked.length})</h4>
          <span>Griff ziehen zum Sortieren</span>
        </div>

        {picked.length === 0 ? (
          <p className="hint">Noch keine Muster. Unten antippen, um welche hinzuzufügen.</p>
        ) : (
          <ul className="sheet-list" ref={listRef}>
            {picked.map((path, index) => {
              const isDragged = drag?.index === index
              const offset = isDragged ? drag.dy : offsetFor(index)
              return (
                <li
                  key={path}
                  data-drag-row
                  className={`sheet-row${isDragged ? ' sheet-row--drag' : ''}`}
                  style={{ transform: `translateY(${offset}px)` }}
                >
                  <button
                    type="button"
                    className="sheet-row__grip"
                    aria-label={`${patternLabel(path)} verschieben`}
                    onPointerDown={(event) => beginDrag(index, event)}
                  >
                    ⠿
                  </button>
                  <PatternThumb client={client} path={path} size={40} />
                  <span className="sheet-row__name">{patternLabel(path)}</span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`${patternLabel(path)} entfernen`}
                    onClick={() => toggle(path)}
                  >
                    ✕
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <div className="sheet__head sheet__head--sub">
          <h4>Muster wählen</h4>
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
          {visiblePatterns.length === 0 && <p className="hint">{loading ? 'Lade Muster …' : 'Keine Muster gefunden.'}</p>}
          {visiblePatterns.map((path) => {
            const selected = picked.includes(path)
            const folder = patternFolder(path)
            return (
              <button
                key={path}
                type="button"
                className={`pattern-card${selected ? ' pattern-card--on' : ''}`}
                aria-pressed={selected}
                onClick={() => toggle(path)}
              >
                <span className="pattern-card__cover">
                  <PatternThumb client={client} path={path} size={72} label={`Muster ${patternLabel(path)}`} />
                  {selected && (
                    <span className="pattern-card__check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </span>
                <span className="pattern-card__name">{patternLabel(path)}</span>
                {folder && <span className="pattern-card__folder">{folder}</span>}
              </button>
            )
          })}
        </div>

        {error && <p className="notice notice--error">{error}</p>}

        <button
          type="button"
          className="touch-button touch-button--primary sheet__save"
          disabled={busy || picked.length === 0}
          onClick={() => void save()}
        >
          {busy ? 'Speichert …' : mode === 'edit' ? 'Änderungen speichern' : 'Playlist anlegen'}
        </button>
      </div>
    </div>
  )
}
