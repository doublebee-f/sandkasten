// Export ins Sandtisch-Musterformat `.thr`.
//
// Quelle: original-source/sandify/src/features/export/ThetaRhoExporter.js
//         (Klasse `ThetaRhoExporter`: Dateiendung, Nachkommastellen, Aufbau)
//         original-source/sandify/src/features/export/Exporter.js
//         (Kommentarzeilen mit `#`, PRE/POST-Aufbau - hier auf das Notwendige
//          reduziert, weil die Firmware nur theta/rho-Zeilen liest)
//
// Format laut docs/PROJEKT.md 4.1:
//   theta (Radiant, kumuliert)   rho (0..1)     - eine Koordinate pro Zeile
//   Zeilen mit `#` werden von der Firmware uebersprungen
//   (src/firmware/FluidNC/src/Kinematics/ThrTranslator.cpp, Zeile 28-31).

import { subsample, toThetaRho } from './geometry'
import type { ThrPoint, Vertex } from './geometry'

/** Maximale Segmentlaenge beim Downsampling (Sandify-Standard, Tischeinheiten). */
const MAX_SEGMENT_LENGTH = 2.0

/** Nachkommastellen wie im Sandify-ThetaRho-Exporter. */
const DIGITS = 5

export interface ThrExportOptions {
  /** Ebenen in Zeichenreihenfolge (eine Ebene = eine zusammenhaengende Linie). */
  layers: Vertex[][]
  /** Radius, der rho = rhoMax entspricht (bei uns 1 = Tischradius). */
  maxRadius: number
  /** Obergrenze fuer rho (0..1); 1 = bis zum Rand. */
  rhoMax?: number
  /** Name fuer den Kommentarkopf der Datei. */
  name?: string
  /** Zusaetzliche Kommentarzeilen ohne `#` (werden automatisch kommentiert). */
  notes?: string[]
}

export interface ThrExportResult {
  /** Kompletter Dateiinhalt. */
  text: string
  /** Berechnete theta/rho-Punkte (fuer Vorschau und Statistik). */
  points: ThrPoint[]
  /** Anzahl Zeilen mit Koordinaten. */
  lineCount: number
  /** Groesster vorkommender rho-Wert. */
  maxRho: number
  /** Anzahl voller Umdrehungen (aus dem akkumulierten theta). */
  revolutions: number
}

/**
 * Erzeugt den Inhalt einer `.thr`-Datei.
 *
 * Entspricht `ThetaRhoExporter.export()`: je Ebene werden die Punkte erst
 * subsampled und dann nach theta/rho gewandelt. `theta` wird ueber Ebenen
 * hinweg fortgesetzt (die letzte Koordinate der Vor-Ebene ist der Startwert),
 * damit zwischen zwei Linien keine Scheindrehung entsteht.
 */
export function exportThetaRho(options: ThrExportOptions): ThrExportResult {
  const { layers, maxRadius, name = 'muster', notes = [] } = options
  const rhoMax = options.rhoMax ?? 1.0

  const allPoints: ThrPoint[] = []
  let previousTheta = 0
  let previousRawTheta = 0

  for (const layer of layers) {
    if (layer.length === 0) continue

    const resampled = subsample(layer, MAX_SEGMENT_LENGTH)
    const points = toThetaRho(resampled, maxRadius, rhoMax, previousTheta, previousRawTheta)

    const last = points[points.length - 1]
    if (last) {
      previousTheta = last.theta
      previousRawTheta = last.rawTheta
    }

    allPoints.push(...points)
  }

  const lines: string[] = []
  lines.push(`# Sandtisch-Muster: ${name}`)
  lines.push('# Format: theta (rad) rho (0..1) - eine Koordinate pro Zeile')
  lines.push(`# Punkte: ${allPoints.length}`)
  for (const note of notes) {
    lines.push(`# ${note}`)
  }

  for (const point of allPoints) {
    lines.push(`${point.theta.toFixed(DIGITS)} ${point.rho.toFixed(DIGITS)}`)
  }

  const maxRho = allPoints.reduce((max, point) => Math.max(max, point.rho), 0)
  const lastTheta = allPoints.length > 0 ? Math.abs(allPoints[allPoints.length - 1].theta) : 0
  const revolutions = lastTheta / (2 * Math.PI)

  return {
    text: lines.join('\n') + '\n',
    points: allPoints,
    lineCount: allPoints.length,
    maxRho,
    revolutions,
  }
}
