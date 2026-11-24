// Zustand, Voreinstellungen und lokale Speicherung des Musterstudios.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/app.js
// Uebernommen: Standardwerte (Maschine, Export, Layer), neue Layer,
// Normalisierung gespeicherter Layer und die automatische Speicherung im
// `localStorage` (dort Schluessel `sandtable-studio-layer-workflow`).
//
// Angepasst: eigener Schluessel, damit unsere App und das Studio sich nicht
// gegenseitig ueberschreiben; zusaetzlich wird ein gespeicherter Zustand
// gegen das aktuelle Formverzeichnis geprueft. Der Tischradius kam aus dem
// Studio-Formular und ist jetzt eine globale Maschineneinstellung
// (`src/web/src/machineSettings.ts`); beim Laden wird sie in den Studio-State
// übernommen, damit Pipeline und Export unverändert damit arbeiten können.

import { getMachineSettings } from '../../machineSettings'
import { shapeModels } from './registry'
import { DEFAULT_MACHINE, normalizeLayer } from './pipeline'
import type { EndpointTarget, MachineSettings, ShapeType, StudioLayer, StudioState } from './types'

const STORAGE_KEY = 'sandtisch-musterstudio'

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

/** Neue Layer-ID (kurz, kollisionsarm, ohne Browser-Abhaengigkeit). */
export function createLayerId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Layer mit sinnvollen Startwerten anlegen. */
export function createLayer(type: ShapeType = 'polygon', name?: string): StudioLayer {
  return {
    id: createLayerId(),
    name: name ?? shapeModels[type].label,
    type,
    shape: shapeModels[type].initialState(),
    visible: true,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    aspectRatio: 1,
    maintainAspectRatio: true,
    connectionMethod: 'line',
  }
}

/**
 * Startzustand der App.
 *
 * Der erste Layer ist bewusst die Sandify-Spirale in der Studio-Variante
 * ("Wischer: Spiral"): Damit zeigt der Muster-Tab nach dem Start dasselbe
 * Muster wie die bisherige M1-App. 12,5 mm pro Umdrehung entsprechen bei
 * 250 mm Tischradius dem frueheren rho-Zuwachs von 0,05.
 */
export function createDefaultState(): StudioState {
  const layer = createLayer('wiper', 'Spirale')
  layer.shape = { wiperType: 'Spiral', wiperSize: 12.5, wiperAngleDeg: 15 }
  return {
    machine: { ...getMachineSettings() },
    export: { fileName: 'sandtisch-muster', reverse: false },
    layers: [layer],
    activeId: layer.id,
  }
}

function normalizeMachine(input: unknown): MachineSettings {
  const raw = (input ?? {}) as Partial<MachineSettings>
  const endpoint = (value: unknown): EndpointTarget =>
    value === 'center' || value === 'perimeter' ? value : 'none'
  return {
    maxRadius: clamp(Number(raw.maxRadius) || DEFAULT_MACHINE.maxRadius, 1, 100000),
    polarRhoMax: clamp(Number(raw.polarRhoMax) || DEFAULT_MACHINE.polarRhoMax, 0.01, 1),
    startPoint: endpoint(raw.startPoint),
    endPoint: endpoint(raw.endPoint),
  }
}

/** Gespeicherten/importierten Zustand pruefen; `null` bei unbrauchbaren Daten. */
export function normalizeStudioState(input: unknown): StudioState | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Partial<StudioState>
  if (!Array.isArray(raw.layers)) return null

  const layers = raw.layers.map(normalizeLayer).filter((layer): layer is StudioLayer => layer !== null)
  const activeId =
    typeof raw.activeId === 'string' && layers.some((layer) => layer.id === raw.activeId)
      ? raw.activeId
      : (layers[0]?.id ?? null)

  return {
    machine: normalizeMachine(raw.machine),
    export: {
      fileName:
        typeof raw.export?.fileName === 'string' && raw.export.fileName.trim()
          ? raw.export.fileName
          : 'sandtisch-muster',
      reverse: raw.export?.reverse === true,
    },
    layers,
    activeId,
  }
}

/** Zustand aus dem Browser-Speicher laden (Fallback: Startzustand). */
export function loadStudioState(): StudioState {
  try {
    if (typeof localStorage === 'undefined') return createDefaultState()
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return createDefaultState()
    const normalized = normalizeStudioState(JSON.parse(saved)) ?? createDefaultState()
    // Der Radius (und die übrigen Maschinenwerte) kommen jetzt aus der
    // zentralen Einstellung - auch wenn im Studio-State noch ein alter Wert
    // stand. Alte gespeicherte Layer bleiben davon unberührt.
    return { ...normalized, machine: { ...getMachineSettings() } }
  } catch {
    return createDefaultState()
  }
}

/** Zustand im Browser-Speicher sichern (Fehler duerfen die App nicht stoppen). */
export function saveStudioState(state: StudioState): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Speicher voll oder blockiert: Die App funktioniert weiter, nur ohne
    // Wiederherstellung nach dem Neuladen.
  }
}
