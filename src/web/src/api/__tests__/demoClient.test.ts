// Der Demo-Client ist der Ersatz fuer den Tisch auf statischen HTTPS-Seiten
// (GitHub Pages): keine Netzwerkaufrufe, plausible Beispieldaten und klare
// Ablehnung schreibender Aktionen.

import { describe, expect, it, vi } from 'vitest'
import { DEMO_HINT, DemoTableClient } from '../DemoTableClient'
import { TableError } from '../TableClient'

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
    expect(await client.bootlog()).toContain('Online-Demo')

    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('lehnt schreibende Aktionen mit klarem Hinweis ab', async () => {
    const client = new DemoTableClient()

    await expect(client.run('/patterns/demo/spirale.thr')).rejects.toThrow(DEMO_HINT)
    await expect(client.upload('/patterns/x.thr', '0 0')).rejects.toBeInstanceOf(TableError)
    await expect(client.home()).rejects.toThrow(DEMO_HINT)
  })

  it('meldet unbekannte Dateien als 404, damit die UI zurueckfaellt', async () => {
    const client = new DemoTableClient()

    await expect(client.fetchFile('/patterns/unbekannt.thr')).rejects.toMatchObject({ status: 404 })
    await expect(client.fetchBlob('/patterns/cached_images/x.png')).rejects.toMatchObject({ status: 404 })
  })
})
