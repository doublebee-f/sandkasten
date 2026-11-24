// Tests fuer den Muster-Tab (Uebersicht, Playlists, Dialog).

import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { TableClient } from '../../api/TableClient'
import {
  buildPlaylistContent,
  parsePlaylistContent,
  patternFolder,
  patternLabel,
  PlaylistDialog,
  toPlaylistFile,
} from '../PlaylistDialog'
import { PatternLibrarySheet } from '../PatternLibrarySheet'
import { PatternTab } from '../PatternTab'
import { PlaylistPanel } from '../PlaylistPanel'

describe('Playlist-Helfer', () => {
  it('macht aus Namen sichere Dateinamen', () => {
    expect(toPlaylistFile('Abend')).toBe('abend.txt')
    expect(toPlaylistFile('  ')).toBe('playlist.txt')
  })

  it('zeigt nur den Dateinamen, aber den Ordner als Hinweis', () => {
    expect(patternLabel('/patterns/star.thr')).toBe('star')
    expect(patternFolder('custom/star.thr')).toBe('custom')
    expect(patternFolder('star.thr')).toBe('')
  })

  it('schreibt und liest die Playlist-Datei', () => {
    const content = buildPlaylistContent(['a.thr', '/patterns/b.thr'])
    expect(content).toContain('/patterns/a.thr')
    expect(parsePlaylistContent(content)).toEqual(['/patterns/a.thr', '/patterns/b.thr'])
  })

  it('erlaubt denselben Pfad mehrfach - auch nach dem Speichern', () => {
    const content = buildPlaylistContent(['a.thr', 'a.thr', 'b.thr'])
    const lines = content.match(/\/patterns\/a\.thr/g)

    expect(lines).toHaveLength(2)
    expect(parsePlaylistContent(content)).toEqual([
      '/patterns/a.thr',
      '/patterns/a.thr',
      '/patterns/b.thr',
    ])
  })
})

describe('Muster-Tab', () => {
  const client = new TableClient('http://127.0.0.1:1')

  it('zeigt zwei Kacheln fuer Muster und Playlist', () => {
    const html = renderToString(
      <PatternTab client={client} status={null} onChanged={() => {}} />,
    )
    // Die Kacheln oeffnen die Verwaltung; das Plus sitzt im jeweiligen Dialog
    // und ist deshalb im geschlossenen Zustand noch nicht im HTML.
    expect(html.match(/class="hub-tile"/g)).toHaveLength(2)
    expect(html).toContain('>Muster<')
    expect(html).toContain('>Playlist<')
  })

  it('listet die Playlists und bietet das Anlegen an', () => {
    const html = renderToString(
      <PlaylistPanel
        client={client}
        refreshKey={0}
        onChanged={() => {}}
        onCreate={() => {}}
        onEdit={() => {}}
      />,
    )
    expect(html).toContain('Neue Playlist')
  })

  it('zeigt die Musterbibliothek als Seitendialog mit fester Kopfzeile', () => {
    const html = renderToString(
      <PatternLibrarySheet
        client={client}
        onClose={() => {}}
        onChanged={() => {}}
        onCreate={() => {}}
      />,
    )
    expect(html).toContain('page-modal-backdrop')
    expect(html).toContain('page-modal__head')
    expect(html).not.toContain('sheet-backdrop')
  })

  it('zeigt den Playlist-Wizard als Seitendialog mit fester Fusszeile', () => {
    const html = renderToString(
      <PlaylistDialog client={client} mode="create" onClose={() => {}} onSaved={() => {}} />,
    )
    expect(html).toContain('page-modal-backdrop--nested')
    expect(html).toContain('page-modal__footer')
    expect(html).not.toContain('sheet-backdrop')
  })
})
