// Tests fuer die zentrale Maschineneinstellung (Eigenentwicklung).
//
// Der Tischradius darf nicht zwischen Studio, Kachel-Vorschau und
// Einstellungen auseinanderlaufen. Deshalb pruefen wir hier den gemeinsamen
// Store, die einmalige Migration aus dem alten Studio-State und die Uebernahme
// in den Studio-Zustand.

import { afterEach, describe, expect, it, vi } from 'vitest'

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, String(value))
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
    clear: () => data.clear(),
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    get length() {
      return data.size
    },
    raw: () => Object.fromEntries(data),
  }
}

async function fresh(initial: Record<string, string> = {}) {
  vi.resetModules()
  const store = fakeStorage(initial)
  vi.stubGlobal('localStorage', store)
  const machine = await import('../machineSettings')
  return { machine, store }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('Maschineneinstellungen', () => {
  it('speichert den Radius unter dem eigenen Schluessel', async () => {
    const { machine, store } = await fresh()

    expect(machine.getMachineSettings()).toEqual(machine.DEFAULT_MACHINE_SETTINGS)
    machine.setMachineSettings({ maxRadius: 320 })

    const saved = JSON.parse(store.raw()['sandtisch.maschine.v1'] as string)
    expect(saved.maxRadius).toBe(320)
  })

  it('begrenzt Werte und ersetzt ungueltige Endpunkte', async () => {
    const { machine } = await fresh()

    machine.setMachineSettings({
      maxRadius: -5,
      polarRhoMax: 8,
      startPoint: 'irgendwo' as 'none',
      endPoint: 'perimeter',
    })

    expect(machine.getMachineSettings().maxRadius).toBe(machine.MACHINE_RADIUS_RANGE.min)
    expect(machine.getMachineSettings().polarRhoMax).toBe(1)
    expect(machine.getMachineSettings().startPoint).toBe('none')
    expect(machine.getMachineSettings().endPoint).toBe('perimeter')
  })

  it('uebernimmt beim ersten Laden die Maschinenwerte aus dem alten Studio-State', async () => {
    const legacy = JSON.stringify({
      machine: { maxRadius: 180, polarRhoMax: 0.8, startPoint: 'center' },
    })
    const { machine } = await fresh({ 'sandtisch-musterstudio': legacy })

    expect(machine.getMachineSettings().maxRadius).toBe(180)
    expect(machine.getMachineSettings().polarRhoMax).toBe(0.8)
    expect(machine.getMachineSettings().startPoint).toBe('center')
  })

  it('lässt einen gespeicherten Wert den Legacy-Wert ueberschreiben', async () => {
    const legacy = JSON.stringify({ machine: { maxRadius: 100 } })
    const { machine } = await fresh({
      'sandtisch.maschine.v1': JSON.stringify({ maxRadius: 300 }),
      'sandtisch-musterstudio': legacy,
    })

    expect(machine.getMachineSettings().maxRadius).toBe(300)
  })

  it('faellt bei ungueltigen Daten auf die Werkseinstellung zurueck', async () => {
    const { machine } = await fresh({ 'sandtisch.maschine.v1': 'kein json' })

    expect(machine.getMachineSettings()).toEqual(machine.DEFAULT_MACHINE_SETTINGS)
  })

  it('benachrichtigt Abonnenten und kann zurueckgesetzt werden', async () => {
    const { machine } = await fresh()
    let changes = 0
    const unsubscribe = machine.subscribeMachineSettings(() => {
      changes += 1
    })

    machine.setMachineSettings({ maxRadius: 260 })
    unsubscribe()
    machine.resetMachineSettings()

    expect(machine.getMachineSettings()).toEqual(machine.DEFAULT_MACHINE_SETTINGS)
    expect(changes).toBe(1)
  })

  it('gibt den globalen Radius an neue und gespeicherte Studio-Zustaende weiter', async () => {
    const { machine } = await fresh()
    const studio = await import('../pattern/studio/state')

    expect(studio.createDefaultState().machine.maxRadius).toBe(250)
    machine.setMachineSettings({ maxRadius: 275 })

    const saved = studio.createDefaultState()
    studio.saveStudioState({ ...saved, machine: { ...saved.machine, maxRadius: 100 } })

    expect(studio.createDefaultState().machine.maxRadius).toBe(275)
    expect(studio.loadStudioState().machine.maxRadius).toBe(275)
  })
})
