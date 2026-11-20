// Tests fuer den Muster-Tab (Uebersicht, Playlists, Dialog).

import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { TableClient } from '../../api/TableClient'
import {
  buildPlaylistContent,
  parsePlaylistContent,
  patternFolder,
  patternLabel,
  toPlaylistFile,
} from '../PlaylistDialog'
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
})

describe('Muster-Tab', () => {
  const client = new TableClient('http://127.0.0.1:1')

  it('zeigt zwei Kacheln mit Plus-Knoepfen fuer Muster und Playlist', () => {
    const html = renderToString(
      <PatternTab client={client} status={null} onChanged={() => {}} />,
    )
    expect(html).toContain('Neues Muster erstellen')
    expect(html).toContain('Neue Playlist erstellen')
    expect(html).toContain('Playlist')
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
})
