// Spiral-Muster ("Wiper: Spiral").
//
// Quelle: original-source/sandify/src/features/shapes/Wiper.js
//         (Funktion `spiralVertices`, Zeilen 92-133)
//
// Uebernommen ist die komplette Schleifenlogik:
//  - Punkt auf dem aktuellen Radius setzen,
//  - Delta-Winkel aus einer Ziel-Bogenlaenge ableiten (`arcLength / radius`),
//  - Delta-Winkel nach oben auf `maxDeltaAngle` begrenzen (sonst wird es in
//    der Mitte absurd fein),
//  - Radius pro Schritt um `deltaAngle * radiusPerAngle` erhoehen.
//
// Abweichung: Sandify rechnet in Maschinen-Millimetern (Start 0.1, arcLength
// 1.0 bei maxRadius ~100). Wir rechnen normiert mit maxRadius = 1 und
// skalieren die beiden Konstanten mit (0.001 / 0.01) - die Punktfolge ist
// dadurch identisch, nur die Einheit ist eine andere.

import type { Vertex } from '../geometry'

export interface SpiralOptions {
  /** Aussenradius (normiert; 1 = Tischrand). */
  maxRadius?: number
  /** Radialer Zuwachs pro voller Umdrehung, in rho-Einheiten (z. B. 0.05 = 5 %). */
  rhoPerTurn: number
  /** Startradius (normiert). */
  minRadius?: number
  /** Ziel-Bogenlaenge zwischen zwei Punkten (normiert). */
  arcLength?: number
  /** Obergrenze fuer den Winkel-Schritt pro Punkt (Radiant). */
  maxDeltaAngle?: number
}

/** Notbremse, damit die UI bei unsinnigen Parametern nicht einfriert. */
const MAX_POINTS = 200_000

/**
 * Erzeugt eine archimedische Spirale von innen nach aussen.
 * Der erste Punkt liegt bei `minRadius`, der letzte knapp unter `maxRadius`.
 */
export function spiralVertices(options: SpiralOptions): Vertex[] {
  const {
    maxRadius = 1,
    rhoPerTurn,
    minRadius = 0.001,
    arcLength = 0.01,
    maxDeltaAngle = 0.1,
  } = options

  if (!(rhoPerTurn > 0)) {
    // Ohne radialen Zuwachs terminiert die Schleife nie.
    throw new Error('rhoPerTurn muss groesser als 0 sein')
  }

  const vertices: Vertex[] = []
  // Radius-Zuwachs pro Radiant (Sandify: wiperSize / (2 * PI)).
  const radiusPerAngle = rhoPerTurn / (2.0 * Math.PI)

  let radius = minRadius
  let angle = 0

  while (radius <= maxRadius && vertices.length < MAX_POINTS) {
    vertices.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) })

    // Bogenlaenge naeherungsweise konstant halten; in der Mitte begrenzen.
    let deltaAngle = (arcLength / radius) * 2.0 * Math.PI
    deltaAngle = Math.min(deltaAngle, maxDeltaAngle)

    angle += deltaAngle
    radius += deltaAngle * radiusPerAngle
  }

  // Letzten Punkt exakt auf den Rand setzen, damit das Muster den Tisch fuellt
  // (Sandify laesst den letzten Punkt knapp davor; das ist hier gewollt).
  if (vertices.length > 0 && radius > maxRadius) {
    vertices.push({ x: maxRadius * Math.cos(angle), y: maxRadius * Math.sin(angle) })
  }

  return vertices
}

/**
 * Baut die Spirale inklusive Randbedingungen fuer den Export.
 * Gibt die Punkte in kartesischen Tischeinheiten zurueck (maxRadius = 1).
 */
export function createSpiral(rhoPerTurn: number, maxRadius = 1): Vertex[] {
  return spiralVertices({ rhoPerTurn, maxRadius })
}
