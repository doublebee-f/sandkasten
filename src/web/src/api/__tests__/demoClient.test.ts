// Die Demo simuliert den Tisch komplett im Browser: Abspielen, Pause, Stop,
// Homing, Muster-/Playlist-Verwaltung und LED-Einstellungen - ohne Netzwerk.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { DemoTableClient } from '../DemoTableClient'
import { TableError } from '../TableClient'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('DemoTableClient', () => {
  it('liefert Demo-Daten ohne jeden Netzwerkaufruf', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const client = new DemoTableClient()

    expect(client.demo).toBe(true)

    const status = await client.status()
    expect(status.state).toBe('Idle')
    expect(status.hostname).toBe('ONLINE-DEMO')
    expect(await client.patterns()).toContain('demo/spirale.thr')
    expect(await client.playlists()).toEqual(['demo.txt'])
    expect(await client.fetchFile('/patterns/demo/spirale.thr')).toContain('# Demo')

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('simuliert Abspielen, Pause, Fortsetzen und Stop', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const client = new DemoTableClient()

    await client.run('/patterns/demo/spirale.thr')
    const running = await client.status()
    expect(running.state).toBe('Run')
    expect(running.running).toBe(true)
    expect(running.file).toBe('/sd/patterns/demo/spirale.thr')

    await client.pause()
    expect((await client.status()).state).toBe('Hold')

    await client.resume()
    expect((await client.status()).state).toBe('Run')

    await client.stop()
    const stopped = await client.status()
    expect(stopped.running).toBe(false)
    expect(stopped.state).toBe('Idle')

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('animiert Homing zur Mitte', async () => {
    const client = new DemoTableClient()
    await client.goto(3.14, 0.8)
    await client.home()

    const homing = await client.status()
    expect(homing.state).toBe('Home')
    expect(homing.rho).toBeLessThanOrEqual(0.8)
  })

  it('speichert Studio-Uploads in der Muster-Bibliothek', async () => {
    const client = new DemoTableClient()

    await client.upload('/patterns/eigenes.thr', '0.00000 0.00000\n0.00000 0.50000\n')
    expect(await client.patterns()).toContain('eigenes.thr')
    expect(await client.fetchFile('/patterns/eigenes.thr')).toContain('0.50000')

    await client.deleteFile('/patterns', 'eigenes.thr')
    expect(await client.patterns()).not.toContain('eigenes.thr')
  })

  it('legt Playlists an, spielt sie ab und blaettert weiter', async () => {
    const client = new DemoTableClient()

    await client.upload(
      '/playlists/abend.txt',
      '# repeat=off\n# shuffle=off\n/patterns/demo/spirale.thr\n/patterns/demo/stern.thr\n',
    )
    expect(await client.playlists()).toContain('abend.txt')

    await client.runPlaylist('abend')
    const playing = await client.status()
    expect(playing.playlist.active).toBe(true)
    expect(playing.playlist.total).toBe(2)

    await client.skipPlaylist()
    expect((await client.status()).playlist.index).toBe(1)

    await client.stopPlaylist()
    expect((await client.status()).playlist.active).toBe(false)
  })

  it('uebernimmt LED- und Tisch-Einstellungen in den Demo-Zustand', async () => {
    const client = new DemoTableClient()

    await client.setLed({ effect: 'static', color: 'FF0000', brightness: 200 })
    const settings = await client.settings()
    expect(settings['LED/Effect']).toBe('static')
    expect(settings['LED/Color']).toBe('FF0000')

    const status = await client.status()
    expect(status.led.effect).toBe('static')
    expect(status.led.brightness).toBe(200)

    await client.setFeed(1000)
    const faster = await client.status()
    expect(faster.feed).toBe(1000)
    expect((await client.settings())['THR/Feed']).toBe('1000')

    await expect(client.setLed({ color: 'nicht-hex' })).rejects.toBeInstanceOf(TableError)
  })

  it('meldet unbekannte Dateien als 404, damit die UI zurueckfaellt', async () => {
    const client = new DemoTableClient()

    await expect(client.fetchFile('/patterns/unbekannt.thr')).rejects.toMatchObject({ status: 404 })
    await expect(client.fetchBlob('/patterns/cached_images/x.png')).rejects.toMatchObject({ status: 404 })
  })
})
