// Zentrale Maschineneinstellungen der Web-App.
//
// Eigenentwicklung (keine Portierung): Der Tischradius und die weiteren
// Maschinenwerte standen bisher nur im gespeicherten Musterstudio. Damit der
// Radius nicht in mehreren Ansichten auseinanderlaeuft, sind sie jetzt eine
// gemeinsame, im Browser persistierte Quelle. Studio, Muster-Kachel und
// Einstellungen lesen und schreiben ausschliesslich diesen Store.
//
// Rueckwaertskompatibilitaet: War vorher schon ein Studio-State mit einem
// anderen Radius gespeichert, übernehmen wir dessen Maschinenwerte beim ersten
// Laden. Alte `.thr`-Dateien bleiben unverändert, weil rho normiert 0..1 ist.

import type { EndpointTarget, MachineSettings } from './pattern/studio/types'

/** Werkseinstellung: entspricht dem bisherigen Studio-Standard. */
export const DEFAULT_MACHINE_SETTINGS: MachineSettings = {
  maxRadius: 250,
  polarRhoMax: 1,
  startPoint: 'none',
  endPoint: 'none',
}

/** Gueltiger Bereich fuer den Tischradius in Millimetern. */
export const MACHINE_RADIUS_RANGE = { min: 1, max: 100000, step: 1 }

const STORAGE_KEY = 'sandtisch.maschine.v1'
/** Alter Studio-Key, aus dem wir die Maschinenwerte einmalig übernehmen. */
const LEGACY_STUDIO_KEY = 'sandtisch-musterstudio'

type Listener = () => void
const listeners = new Set<Listener>()

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

const numberOr = (value: unknown, fallback: number): number => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function normalize(value: Partial<MachineSettings> | null | undefined): MachineSettings {
  const endpoint = (raw: unknown): EndpointTarget =>
    raw === 'center' || raw === 'perimeter' ? raw : 'none'
  return {
    maxRadius: clamp(
      numberOr(value?.maxRadius, DEFAULT_MACHINE_SETTINGS.maxRadius),
      MACHINE_RADIUS_RANGE.min,
      MACHINE_RADIUS_RANGE.max,
    ),
    polarRhoMax: clamp(numberOr(value?.polarRhoMax, DEFAULT_MACHINE_SETTINGS.polarRhoMax), 0.01, 1),
    startPoint: endpoint(value?.startPoint),
    endPoint: endpoint(value?.endPoint),
  }
}

/** Alten Studio-State lesen, aber keine Studio-Abhängigkeit erzeugen. */
function legacyMachine(): Partial<MachineSettings> | null {
  try {
    const raw = localStorage.getItem(LEGACY_STUDIO_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { machine?: Partial<MachineSettings> }
    return parsed?.machine ?? null
  } catch {
    return null
  }
}

function load(): MachineSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_MACHINE_SETTINGS }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return normalize(JSON.parse(raw) as Partial<MachineSettings>)
    // Einmalige Migration: vorher galt der Radius im Studio-State.
    return normalize(legacyMachine())
  } catch {
    return { ...DEFAULT_MACHINE_SETTINGS }
  }
}

let current: MachineSettings = load()

/** Aktuelle Maschineneinstellungen (auch ohne React lesbar). */
export function getMachineSettings(): MachineSettings {
  return current
}

/** Maschinenwerte ändern, speichern und alle Ansichten benachrichtigen. */
export function setMachineSettings(patch: Partial<MachineSettings>): void {
  current = normalize({ ...current, ...patch })
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
    } catch {
      // Privater Modus oder voller Speicher: Werte gelten dann nur bis zum Neuladen.
    }
  }
  for (const listener of listeners) listener()
}

/** Änderungen abonnieren (React-Hook und nicht-React-Ansichten). */
export function subscribeMachineSettings(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Werkseinstellung wiederherstellen. */
export function resetMachineSettings(): void {
  setMachineSettings(DEFAULT_MACHINE_SETTINGS)
}
