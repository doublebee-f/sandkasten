// Tests für die Player-Zusatzsteuerung (Shuffle/Wiederholung).
//
// Warum: Die temporären Playlists dürfen das SD-Dateiformat nicht verändern.
// Diese Tests sichern, dass Shuffle nur echte Musterpfade liefert und der
// Wiederhol-Knopf die Firmware-Direktiven sauber auf `mode=loop` setzt.

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isSystemPlaylist,
  nextRepeatMode,
  pickRandomPattern,
  playlistLabel,
  playlistPath,
  repeatLabel,
  repeatModeForPlaylist,
  repeatPlaylistContent,
  withRepeatDirective,
} from '../playerModes'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Player-Modi', () => {
  it('schaltet die Wiederholung aus -> aktuell -> liste -> aus', () => {
    expect(nextRepeatMode('off')).toBe('one')
    expect(nextRepeatMode('one')).toBe('all')
    expect(nextRepeatMode('all')).toBe('off')
    expect(repeatLabel('one')).toBe('Aktuelles Muster')
    expect(repeatLabel('all')).toBe('Ganze Liste')
  })

  it('erkennt die vom Player erzeugten Playlists', () => {
    expect(repeatModeForPlaylist('_player_one.txt')).toBe('one')
    expect(repeatModeForPlaylist('/playlists/_player_all.txt')).toBe('all')
    expect(repeatModeForPlaylist('_player_one')).toBe('one')
    expect(repeatModeForPlaylist('abend.txt')).toBe('off')
    expect(isSystemPlaylist('_player_once.txt')).toBe(true)
    expect(isSystemPlaylist('abend.txt')).toBe(false)
    expect(playlistLabel('_player_one.txt')).toBe('Aktuelles Muster')
    expect(playlistLabel('/playlists/_player_all')).toBe('Alle Muster')
    expect(playlistLabel('_player_once.txt')).toBe('Einmal')
    expect(playlistLabel('abend.txt')).toBe('abend')
  })

  it('normalisiert Pfade auf die Playlist-Schreibweise', () => {
    expect(playlistPath('/sd/patterns/stern.thr')).toBe('/patterns/stern.thr')
    expect(playlistPath('unterordner/welle.thr')).toBe('/patterns/unterordner/welle.thr')
  })
})

describe('Zufallsmuster', () => {
  it('waehlt nur .thr-Dateien und meidet das aktuelle Muster', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const patterns = ['a.thr', '/sd/patterns/b.thr', 'c.png']
    expect(pickRandomPattern(patterns, '/sd/patterns/a.thr')).toBe('/patterns/b.thr')
  })

  it('meldet bei leerer Auswahl "kein Muster"', () => {
    expect(pickRandomPattern(['x.png'])).toBeNull()
  })
})

describe('temporäre Playlists', () => {
  it('setzt den Modus genau einmal und behält die Musterzeilen', () => {
    const content = '# repeat=off\n# mode=single\n# pause=15\n/patterns/a.thr\n'
    expect(withRepeatDirective(content, true)).toBe(
      '# pause=15\n# mode=loop\n/patterns/a.thr\n',
    )
  })

  it('baut eine Ein-Muster-Playlist mit Loop', () => {
    const content = repeatPlaylistContent('one', '/sd/patterns/a.thr', [])
    expect(content).toContain('# repeat=on')
    expect(content).toContain('/patterns/a.thr')
    expect(content.split('/patterns/')).toHaveLength(2)
  })

  it('übernimmt eine bestehende Liste als Ganzes', () => {
    const original = '# repeat=off\n# pause=30\n/patterns/a.thr\n/patterns/b.thr\n'
    const content = repeatPlaylistContent('all', '/patterns/a.thr', [], original)
    expect(content).toContain('# mode=loop')
    expect(content).toContain('# pause=30')
    expect(content).toContain('/patterns/b.thr')
    expect(content).not.toContain('# repeat=off')
  })
})

describe('Shuffle zusammen mit Wiederholung', () => {
  it('schreibt die Shuffle-Direktive nur bei aktiver Zufallswiedergabe', () => {
    const original = '# shuffle=off\n# mode=single\n# pause=15\n/patterns/a.thr\n'
    expect(withRepeatDirective(original, true, true)).toBe(
      '# pause=15\n# mode=loop\n# shuffle=on\n/patterns/a.thr\n',
    )
    expect(withRepeatDirective(original, true)).toBe(
      '# pause=15\n# mode=loop\n/patterns/a.thr\n',
    )
  })

  it('baut eine gemischte Endlos-Playlist aus allen Mustern', () => {
    const content = repeatPlaylistContent(
      'all',
      '/sd/patterns/a.thr',
      ['/sd/patterns/a.thr', '/sd/patterns/b.thr'],
      undefined,
      true,
    )
    expect(content).toContain('# shuffle=on')
    expect(content).toContain('# repeat=on')
    expect(content).toContain('/patterns/a.thr')
    expect(content).toContain('/patterns/b.thr')
  })

  it('behält den Zufallstreffer als einziges Muster bei „Aktuelles"', () => {
    const content = repeatPlaylistContent('one', '/sd/patterns/zufall.thr', [], null, true)
    expect(content).toContain('/patterns/zufall.thr')
    expect(content.split('/patterns/')).toHaveLength(2)
  })
})
