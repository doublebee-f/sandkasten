// Datentypen des Musterstudios.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/app.js
//         (Layer-Zustand, Maschinen-/Export-Einstellungen)
//         original-source/myversion_generation/sandtable-studio/src/shapes/registry.js
//         (Formzustaende und Parameter)
//
// Die Struktur ist bewusst nah am Original, damit die portierten Generatoren
// unveraendert weiterlaufen. Neu sind nur die Typen und die deutsche
// Benennung der Felder im UI.

import type { Vertex } from '../geometry'

/** Punkt in Tischeinheiten (Millimeter, Ursprung = Tischmitte). */
export type StudioPoint = Vertex

/**
 * Formzustand eines Layers.
 *
 * Die Generatoren greifen dynamisch auf die Felder zu (z. B. `shape.seed`,
 * `shape.tileWidth`). Ein starres Interface pro Form waere hier nur Ballast;
 * die Normalisierung passiert in `registry.ts`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ShapeState = Record<string, any>

export type ShapeType =
  | 'polyline'
  | 'freehand'
  | 'text'
  | 'polygon'
  | 'star'
  | 'point'
  | 'circle'
  | 'heart'
  | 'reuleaux'
  | 'rose'
  | 'epicycloid'
  | 'hypocycloid'
  | 'wiper'
  | 'circlePacker'
  | 'spaceFiller'
  | 'flowTile'
  | 'fractalLineWriter'
  | 'maze'
  | 'voronoi'
  | 'noiseWave'
  | 'chladni'
  | 'fractalSpirograph'
  | 'tessellationTwist'
  | 'v1Engineering'

/** Wie zwei Layer verbunden werden. */
export type ConnectionMethod = 'line' | 'perimeter'

/** Optionaler Start-/Endpunkt des gesamten Werkzeugwegs. */
export type EndpointTarget = 'none' | 'center' | 'perimeter'

export interface StudioLayer {
  id: string
  name: string
  type: ShapeType
  shape: ShapeState
  visible: boolean
  /** Verschiebung in Millimetern. */
  x: number
  y: number
  /** Zielgroesse in Millimetern (bei skalierbaren Formen). */
  width: number
  height: number
  /** Drehung in Grad (positiv = im Uhrzeigersinn in der Vorschau). */
  rotation: number
  /** Seitenverhaeltnis fuer "Groesse beibehalten". */
  aspectRatio: number
  maintainAspectRatio: boolean
  connectionMethod: ConnectionMethod
}

export interface MachineSettings {
  /** Radius des Sandbetts in Millimetern. */
  maxRadius: number
  /** Obergrenze fuer rho (0.01..1). */
  polarRhoMax: number
  startPoint: EndpointTarget
  endPoint: EndpointTarget
}

export interface ExportSettings {
  /** Dateiname ohne/mit `.thr` - wird beim Export normalisiert. */
  fileName: string
  /** Werkzeugweg vor dem Export umdrehen. */
  reverse: boolean
}

export interface StudioState {
  machine: MachineSettings
  export: ExportSettings
  layers: StudioLayer[]
  activeId: string | null
}

export interface ToolpathSegment {
  kind: 'layer' | 'connector'
  layerId: string
  points: StudioPoint[]
}

export interface Toolpath {
  points: StudioPoint[]
  segments: ToolpathSegment[]
}
