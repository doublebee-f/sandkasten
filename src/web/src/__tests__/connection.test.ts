// Tests fuer die Verbindungsseinstellungen: nur noch Mock und direkte URL.
// Alte localStorage-Werte mit "proxy" oder apiKey duerfen die App nicht
// in einen nicht mehr existierenden Modus bringen.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { baseUrlFor, DEFAULT_SETTINGS, loadSettings } from '../connection'

const STORAGE_KEY = 'sandtable.connection.v1'
let stored: Map<string, string>

beforeEach(() => {
  stored = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Verbindungseinstellungen', () => {
  it('liefert nur die zwei verbleibenden Basis-URLs', () => {
    expect(baseUrlFor({ mode: 'mock', url: 'http://192.168.0.1' })).toBe('')
    expect(baseUrlFor({ mode: 'direct', url: '  http://192.168.0.42/  ' })).toBe('http://192.168.0.42/')
  })

  it('faellt bei einem alten Proxy-Modus auf Mock zurueck', () => {
    stored.set(STORAGE_KEY, JSON.stringify({ mode: 'proxy', url: 'http://192.168.0.42', apiKey: 'geheim' }))

    const settings = loadSettings()
    expect(settings.mode).toBe(DEFAULT_SETTINGS.mode)
    expect(settings).not.toHaveProperty('apiKey')
  })

  it('behaelt eine gueltige direkte URL und verwirft apiKey', () => {
    stored.set(STORAGE_KEY, JSON.stringify({ mode: 'direct', url: 'http://192.168.0.42', apiKey: 'geheim' }))

    expect(loadSettings()).toEqual({ mode: 'direct', url: 'http://192.168.0.42' })
  })
})
