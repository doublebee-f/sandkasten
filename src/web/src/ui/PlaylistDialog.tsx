// Dialog zum Anlegen und Bearbeiten einer Playlist.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PlaylistView.svelte
//         (Playlist anlegen, Musterauswahl, Liste)
// Uebernommen: Playlist benennen, Muster auswaehlen, Reihenfolge festlegen,
// Speichern als Textdatei auf der SD-Karte.
// Angepasst (Eigenentwicklung der Bedienung): Der Dialog fuehrt in drei
// Schritten durch Name -> Muster/Reihenfolge -> Einstellungen. Beim Bearbeiten
// werden die Einstellungen aus den fuehrenden #-Direktiven der Datei gelesen.
//
// Die Playlist bleibt eine `.txt` auf der SD-Karte: fuehrende Kommentarzeilen
// mit Einstellungen, danach eine Musterzeile pro Eintrag (siehe
// PlaylistParse.cpp / Playlist.cpp in der Firmware, Start via `$Playlist/Run`).

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import { CloseIcon } from './CloseIcon'
import { PatternThumb } from './PatternThumb'
import { Toggle } from './Toggle'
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

/** Clearmodus zwischen zwei Mustern (Values der Firmware CLEAR_*). */
export type PlaylistClearMode = 'none' | 'adaptive' | 'in' | 'out' | 'sideway' | 'random'

/** Einstellungen, die nur fuer diese Playlist-Datei gelten. */
export interface PlaylistSettings {
  shuffle: boolean
  /** Endlos wiederholen (Firmware: mode=loop). */
  repeat: boolean
  /** Pause zwischen Mustern in Sekunden. */
  pause: number
  /** Pause ab Musterstart statt ab Musterende rechnen. */
  pauseFromStart: boolean
  clear: PlaylistClearMode
}

export const DEFAULT_PLAYLIST_SETTINGS: PlaylistSettings = {
  shuffle: false,
  repeat: false,
  pause: 0,
  pauseFromStart: false,
  clear: 'none',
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
 * Ein Eintrag der Arbeitsliste. Der Pfad allein darf nicht der React-Key
 * sein: dasselbe Muster kommt jetzt beliebig oft vor. Die ID bleibt nur in
 * der UI - die Playlist-Datei enthält weiterhin eine Pfadzeile pro Eintrag.
 */
interface PlaylistEntry {
  id: string
  path: string
}

let entryNumber = 0

function createEntry(path: string): PlaylistEntry {
  entryNumber += 1
  return { id: `entry-${entryNumber}-${Date.now().toString(36)}`, path }
}

function pauseValue(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0
  return Math.max(0, Math.min(86400, Math.round(seconds)))
}

/**
 * Die Oberfläche zeigt Minuten, die Datei und die Firmware rechnen in
 * Sekunden. Beim Anzeigen runden wir auf zwei Nachkommastellen (15-Sekunden-
 * Schritte), damit ältere Playlists mit z. B. 90 s weiterhin 1,5 min zeigen.
 */
export function pauseToMinutes(seconds: number): number {
  return Math.round((seconds / 60) * 100) / 100
}

/** Minuten aus der Oberfläche in die Sekunden der Playlist-Datei umrechnen. */
export function minutesToPause(minutes: number): number {
  return pauseValue(minutes * 60)
}

/**
 * Playlist-Inhalt bauen: erst die Einstellungen als führende #-Direktiven,
 * dann eine Musterzeile pro Eintrag. Die Firmware ergänzt selbst einen
 * führenden `/`, wir schreiben direkt den vollständigen Pfad.
 */
export function buildPlaylistContent(patterns: string[], settings: PlaylistSettings = DEFAULT_PLAYLIST_SETTINGS): string {
  const header = [
    '# Sandtisch-Playlist',
    `# shuffle=${settings.shuffle ? 'on' : 'off'}`,
    `# repeat=${settings.repeat ? 'on' : 'off'}`,
    `# pause=${pauseValue(settings.pause)}`,
    `# pause_from_start=${settings.pauseFromStart ? 'on' : 'off'}`,
    `# clear=${settings.clear}`,
  ]
  return (
    header.join('\n') +
    '\n' +
    patterns.map((path) => (path.startsWith('/') ? path : `/patterns/${path}`)).join('\n') +
    '\n'
  )
}

/** Playlist-Datei lesen: Muster und die führenden Einstellungs-Direktiven. */
export function parsePlaylistFile(text: string): { patterns: string[]; settings: PlaylistSettings } {
  const settings: PlaylistSettings = { ...DEFAULT_PLAYLIST_SETTINGS }
  const patterns: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    // Direktiven stehen nur vor dem ersten Muster.
    if (patterns.length === 0 && raw.trim().startsWith('#')) {
      const directive = /^#\s*([a-z_]+)\s*=\s*(\S+)/i.exec(raw.trim())
      if (directive) {
        const key = directive[1].toLowerCase()
        const value = directive[2].toLowerCase()
        const on = value === 'on' || value === '1' || value === 'true' || value === 'yes'
        const off = value === 'off' || value === '0' || value === 'false' || value === 'no'
        if (key === 'shuffle' && (on || off)) settings.shuffle = on
        else if (key === 'repeat' && (on || off)) settings.repeat = on
        else if (key === 'mode') settings.repeat = value === 'loop' || (value === '1' || on)
        else if (key === 'pause') {
          const seconds = Number(value)
          if (Number.isFinite(seconds)) settings.pause = pauseValue(seconds)
        } else if (key === 'pause_from_start' && (on || off)) settings.pauseFromStart = on
        else if (key === 'clear' && ['none', 'adaptive', 'in', 'out', 'side', 'sideway', 'random'].includes(value)) {
          settings.clear = value === 'side' ? 'sideway' : (value as PlaylistClearMode)
        }
      }
      continue
    }
    const line = raw.split('#')[0].trim()
    if (line) patterns.push(line.startsWith('/') ? line : `/patterns/${line}`)
  }
  return { patterns, settings }
}

/** Rueckwaerts kompatibel: nur die Musterzeilen einer Playlist-Datei. */
export function parsePlaylistContent(text: string): string[] {
  return parsePlaylistFile(text).patterns
}

export function PlaylistDialog({ client, mode, filename, onClose, onSaved }: PlaylistDialogProps) {
  const [step, setStep] = useState(1)
  const [patterns, setPatterns] = useState<string[]>([])
  const [picked, setPicked] = useState<PlaylistEntry[]>([])
  const [name, setName] = useState(mode === 'edit' ? withoutExtension(filename ?? '') : '')
  const [settings, setSettings] = useState<PlaylistSettings>({ ...DEFAULT_PLAYLIST_SETTINGS })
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
          if (!cancelled) {
            const parsed = parsePlaylistFile(text)
            setPicked(parsed.patterns.map(createEntry))
            setSettings(parsed.settings)
          }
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

  /** Muster immer anhängen - Wiederholungen sind ausdrücklich erlaubt. */
  function add(path: string) {
    setPicked((current) => [...current, createEntry(path)])
  }

  /** Nur den angetippten Eintrag entfernen, nicht alle gleichen Pfade. */
  function remove(id: string) {
    setPicked((current) => current.filter((entry) => entry.id !== id))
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
      setStep(2)
      return
    }
    const target = mode === 'edit' && filename ? `/playlists/${filename}` : `/playlists/${toPlaylistFile(name)}`
    setBusy(true)
    setError(null)
    try {
      await client.upload(target, buildPlaylistContent(picked.map((entry) => entry.path), settings))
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

  const canContinue = step === 1 ? (mode === 'edit' || name.trim().length > 0) : picked.length > 0

  return (
    <div className="page-modal-backdrop page-modal-backdrop--nested" role="presentation" onClick={onClose}>
      <div
        className="page-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="playlist-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="page-modal__head">
          <div>
            <h2 id="playlist-dialog-title">{mode === 'edit' ? 'Playlist bearbeiten' : 'Neue Playlist'}</h2>
            <p className="page-modal__sub wizard__count">Schritt {step} von 3</p>
          </div>
          <button type="button" className="icon-button" aria-label="Schließen" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>

        <div className="page-modal__body">
          <div className="page-modal__narrow">
            <div className="wizard__dots" aria-hidden="true">
              {[1, 2, 3].map((number) => (
                <span key={number} className={number <= step ? 'wizard__dot wizard__dot--on' : 'wizard__dot'} />
              ))}
            </div>

            {step === 1 && (
          <>
            <p className="hint">Zuerst bekommt die Playlist einen Namen. Daraus wird die Datei auf der SD-Karte.</p>
            <label className="field">
              <span>Name</span>
              <input
                type="text"
                value={name}
                placeholder="z. B. abend"
                disabled={mode === 'edit'}
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <p className="hint">Datei: /playlists/{toPlaylistFile(name || 'playlist')}</p>
          </>
        )}

        {step === 2 && (
          <>
            <div className="sheet__head sheet__head--sub">
              <h4>Muster in der Playlist ({picked.length})</h4>
              <span>Ziehen oder mit den Pfeiltasten am Griff sortieren</span>
            </div>

            {picked.length === 0 ? (
              <p className="hint">
                Noch keine Muster. Unten antippen, um welche hinzuzufügen – dasselbe Muster darf auch mehrfach
                vorkommen.
              </p>
            ) : (
              <ul className="sheet-list" ref={listRef}>
                {picked.map((entry, index) => {
                  const isDragged = drag?.index === index
                  const offset = isDragged ? drag.dy : offsetFor(index)
                  const label = patternLabel(entry.path)
                  return (
                    <li
                      key={entry.id}
                      data-drag-row
                      className={`sheet-row${isDragged ? ' sheet-row--drag' : ''}`}
                      style={{ transform: `translateY(${offset}px)` }}
                    >
                      <button
                        type="button"
                        className="sheet-row__grip"
                        aria-label={`${label} verschieben (Pfeiltasten)`}
                        title="Ziehen oder Pfeiltasten"
                        onPointerDown={(event) => beginDrag(index, event)}
                        onKeyDown={(event) => {
                          // Tastatur-Ersatz für die alten Pfeilknöpfe: der
                          // Griff bleibt bedienbar, ohne die Zeile zu laden.
                          if (event.key === 'ArrowUp' && index > 0) {
                            event.preventDefault()
                            reorder(index, index - 1)
                          } else if (event.key === 'ArrowDown' && index < picked.length - 1) {
                            event.preventDefault()
                            reorder(index, index + 1)
                          }
                        }}
                      >
                        ⠿
                      </button>
                      <PatternThumb client={client} path={entry.path} size={40} />
                      <span className="sheet-row__name">
                        {label}
                        {picked.filter((item) => item.path === entry.path).length > 1 && (
                          <span className="sheet-row__count">
                            #{picked.slice(0, index + 1).filter((item) => item.path === entry.path).length}/
                            {picked.filter((item) => item.path === entry.path).length}
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`${label} entfernen`}
                        onClick={() => remove(entry.id)}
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
                const count = picked.filter((entry) => entry.path === path).length
                const label = patternLabel(path)
                const folder = patternFolder(path)
                return (
                  <button
                    key={path}
                    type="button"
                    className={`pattern-card${count > 0 ? ' pattern-card--on' : ''}`}
                    aria-pressed={count > 0}
                    aria-label={`${label} hinzufügen${count > 0 ? `, ${count} in der Playlist` : ''}`}
                    onClick={() => add(path)}
                  >
                    <span className="pattern-card__cover">
                      <PatternThumb client={client} path={path} size={72} label={`Muster ${label}`} />
                      {count > 0 && (
                        <span className="pattern-card__check" aria-hidden="true">
                          {count > 1 ? `${count}×` : '✓'}
                        </span>
                      )}
                    </span>
                    <span className="pattern-card__name">{label}</span>
                    {folder && <span className="pattern-card__folder">{folder}</span>}
                  </button>
                )
              })}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <p className="hint">Diese Einstellungen liegen in der Playlist-Datei und gelten nur fuer diesen Ablauf.</p>
            <Toggle
              className="studio-check"
              checked={settings.shuffle}
              onChange={(checked) => setSettings((current) => ({ ...current, shuffle: checked }))}
              label="Muster in zufälliger Reihenfolge (Shuffle)"
            />
            <Toggle
              className="studio-check"
              checked={settings.repeat}
              onChange={(checked) => setSettings((current) => ({ ...current, repeat: checked }))}
              label="Endlos wiederholen (Repeat)"
            />
            <label className="field">
              <span>Pause zwischen Mustern (Minuten)</span>
              <input
                type="number"
                min={0}
                max={1440}
                step={0.25}
                value={pauseToMinutes(settings.pause)}
                onChange={(event) =>
                  setSettings((current) => ({ ...current, pause: minutesToPause(Number(event.target.value)) }))
                }
              />
              <small>Dezimalwerte sind möglich (0,25 min = 15 s). Gespeichert wird in Sekunden.</small>
            </label>
            <Toggle
              className="studio-check"
              checked={settings.pauseFromStart}
              onChange={(checked) => setSettings((current) => ({ ...current, pauseFromStart: checked }))}
              label="Pause ab Musterstart rechnen"
            />
            <label className="field">
              <span>Clean-Muster zwischen den Mustern</span>
              <select
                value={settings.clear}
                onChange={(event) =>
                  setSettings((current) => ({ ...current, clear: event.target.value as PlaylistClearMode }))
                }
              >
                <option value="none">Keins</option>
                <option value="adaptive">Automatisch (Startpunkt prüfen)</option>
                <option value="in">Von außen nach innen</option>
                <option value="out">Von innen nach außen</option>
                <option value="sideway">Seitlich</option>
                <option value="random">Zufällig</option>
              </select>
              <small>Das Clean-Muster läuft vor jedem Muster dieser Playlist.</small>
            </label>
          </>
        )}

            {error && <p className="notice notice--error">{error}</p>}
          </div>
        </div>

        <footer className="page-modal__footer">
          <div className="page-modal__narrow">
            <div className="wizard__nav">
              {step > 1 && (
                <button type="button" className="touch-button" onClick={() => setStep(step - 1)}>
                  Zurück
                </button>
              )}
              {step < 3 ? (
                <button
                  type="button"
                  className="touch-button touch-button--primary"
                  disabled={!canContinue}
                  onClick={() => setStep(step + 1)}
                >
                  Weiter
                </button>
              ) : (
                <button
                  type="button"
                  className="touch-button touch-button--primary"
                  disabled={busy || picked.length === 0}
                  onClick={() => void save()}
                >
                  {busy ? 'Speichert …' : mode === 'edit' ? 'Änderungen speichern' : 'Playlist anlegen'}
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
