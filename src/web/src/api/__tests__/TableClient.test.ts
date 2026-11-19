// Tests fuer den HTTP-Client (URL-Bildung und Fehlerverhalten).
//
// Warum: Die Routen der Firmware sind strikt (Dateien kommen z. B. nur ueber
// `/sd/<pfad>`). Ein verdoppeltes oder fehlendes Praefix faellt auf dem
// Tisch erst dann auf, wenn das Muster nicht mehr erscheint.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { TableClient, TableError } from '../TableClient'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('TableClient.fetchFile', () => {
  it('holt eine Datei ueber /sd/<pfad>', async () => {
    const calls: string[] = []
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return new Response('# muster\n0.0 0.0\n', { status: 200 })
    }) as typeof fetch

    const client = new TableClient('')
    const text = await client.fetchFile('/patterns/star.thr')

    expect(calls).toEqual(['/sd/patterns/star.thr'])
    expect(text).toContain('0.0 0.0')
  })

  it('nimmt auch Pfade ohne fuehrenden Slash', async () => {
    const calls: string[] = []
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return new Response('x', { status: 200 })
    }) as typeof fetch

    await new TableClient('').fetchFile('patterns/star.thr')
    expect(calls).toEqual(['/sd/patterns/star.thr'])
  })

  it('meldet HTTP-Fehler mit Kontext', async () => {
    globalThis.fetch = vi.fn(async () => new Response('nope', { status: 404 })) as typeof fetch

    await expect(new TableClient('').fetchFile('/patterns/x.thr')).rejects.toBeInstanceOf(TableError)
  })
})

describe('TableClient.status', () => {
  it.each(['Hold:0', 'Hold:1', 'Hold'])('normalisiert %s aus der Firmware zu Hold', async (state) => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ state, running: true, progress: 0.5, file: '/sd/patterns/x.thr' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    const status = await new TableClient('').status()

    expect(status.state).toBe('Hold')
    expect(status.running).toBe(true)
  })
})

describe('TableClient fuer Vorschaubilder', () => {
  it('holt ein Bild als Blob ueber /sd/<pfad>', async () => {
    const calls: string[] = []
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      })
    }) as typeof fetch

    const blob = await new TableClient('').fetchBlob('/patterns/cached_images/star.png')

    expect(calls).toEqual(['/sd/patterns/cached_images/star.png'])
    expect(blob.size).toBe(4)
    expect(blob.type).toBe('image/png')
  })

  it('laedt ein Bild mit komplettem Zielpfad als Multipart-Dateiname hoch', async () => {
    let body: FormData | undefined
    globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      body = init?.body as FormData
      return new Response('{"status":"ok"}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as typeof fetch

    const target = '/patterns/cached_images/custom/star.png'
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })
    await new TableClient('').uploadBlob(target, blob)

    expect(body?.get(`${target}S`)).toBe('3')
    const file = body?.get(target)
    expect(file).toBeInstanceOf(Blob)
    expect((file as File).name).toBe(target)
  })
})
