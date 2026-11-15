// Geometrie-Basisfunktionen fuer die Mustererzeugung.
//
// PORTIERT aus Sandify - die Funktionen sind bewusst 1:1 uebernommen, damit
// erzeugte Muster identisch zu Sandify sind (gleiche Punktdichte, gleiche
// Theta-Akkumulation).
//
// Quelle: original-source/sandify/src/common/geometry.js
//         (Funktionen `subsample` und `toThetaRho`, Victor-Objekte durch
//          einfache {x, y}-Objekte ersetzt)
//
// Abweichungen ggue. dem Original:
//  - Kein Victor: `{x, y}`-Objekte, Rechnung identisch.
//  - `cloneVertex` entfaellt; die Zusatzfelder `theta`/`rawTheta` werden am
//    Ergebnisobjekt (`ThrPoint`) gefuehrt statt am Vertex.

export interface Vertex {
  x: number
  y: number
}

/** Punkt im Maschinenformat: theta in Radiant (kumuliert), rho normiert 0..1. */
export interface ThrPoint {
  theta: number
  rho: number
  /**
   * Ungewickelter Rohwinkel (0..2pi) des Ursprungspunkts. Wird fuer die
   * Theta-Fortsetzung ueber Layergrenzen hinweg gebraucht (`previousRawTheta`).
   */
  rawTheta: number
}

/** Laenge des Vektors (x, y). */
export function magnitude(x: number, y: number): number {
  return Math.sqrt(x * x + y * y)
}

/**
 * Segmentiert eine Linie in Stuecke von hoechstens `maxLength`.
 *
 * Quelle: original-source/sandify/src/common/geometry.js, `subsample`.
 * Das Original deckelt die Segmentzahl pro Kante bei 1000, damit ein
 * Ausreisser (riesiger Sprung) nicht Millionen Punkte erzeugt - das bleibt
 * hier erhalten.
 */
export function subsample(vertices: Vertex[], maxLength: number): Vertex[] {
  const result: Vertex[] = []
  const maxSegments = 1000
  let previous: number | undefined

  for (let next = 0; next < vertices.length; next++) {
    if (previous !== undefined) {
      const start = vertices[previous]
      const end = vertices[next]

      const dx = end.x - start.x
      const dy = end.y - start.y
      const length = magnitude(dx, dy)

      // Einheitsvektor * maxLength; bei Laenge 0 bleibt der Schritt (0, 0).
      const stepX = length > 0 ? (dx / length) * maxLength : 0
      const stepY = length > 0 ? (dy / length) * maxLength : 0

      // Schutz vor absurd vielen Segmenten bei einem einzelnen Riesensprung.
      const segmentMaxLength = Math.max(length / maxSegments, maxLength)

      for (let step = 0; step < length / segmentMaxLength; step++) {
        result.push({ x: start.x + step * stepX, y: start.y + step * stepY })
      }
    }
    previous = next
  }

  // Endpunkt immer uebernehmen (Original: `vertices[vertices.length - 1]`).
  if (previous !== undefined) {
    const last = vertices[vertices.length - 1]
    result.push({ x: last.x, y: last.y })
  }

  return result
}

/**
 * Wandelt kartesische Punkte in theta/rho um.
 *
 * Quelle: original-source/sandify/src/common/geometry.js, `toThetaRho`.
 *
 * Wichtig - die Winkeldefinition ist NICHT die uebliche:
 *   rawTheta = atan2(x, y)   (nicht atan2(y, x)!)
 * Damit liegt theta = 0 "oben" und waechst im Uhrzeigersinn - genau so ist der
 * Tisch bzw. die Sandify-Vorschau definiert. Wer das "korrigiert", erhaelt
 * gespiegelte Muster.
 *
 * theta wird ueber die Umdrehungen hinweg akkumuliert (kein Sprung bei 2pi),
 * sonst wuerde der Tisch bei jedem Umlauf rueckwaerts drehen.
 *
 * @param vertices      kartesische Punkte (Tischradius = maxRadius)
 * @param maxRadius     Radius, der rho = rhoMax entspricht
 * @param rhoMax        Obergrenze fuer rho (0..1)
 * @param previousTheta Theta-Fortsetzung der vorherigen Ebene (Default 0)
 * @param previousRawTheta Rohwinkel-Fortsetzung der vorherigen Ebene (Default 0)
 */
export function toThetaRho(
  vertices: Vertex[],
  maxRadius: number,
  rhoMax: number,
  previousTheta = 0,
  previousRawTheta = 0,
): ThrPoint[] {
  const result: ThrPoint[] = []

  // Original begrenzt rhoMax auf 0..1 (negativ -> 0.1).
  let clampedRhoMax = rhoMax
  if (clampedRhoMax < 0) clampedRhoMax = 0.1
  if (clampedRhoMax > 1) clampedRhoMax = 1

  let theta = previousTheta
  let rawThetaPrevious = previousRawTheta

  for (const vertex of vertices) {
    let rho = (magnitude(vertex.x, vertex.y) / maxRadius) * clampedRhoMax
    rho = Math.min(rho, clampedRhoMax)

    // Siehe Funktionskommentar: atan2(x, y), nicht atan2(y, x).
    let rawTheta = Math.atan2(vertex.x, vertex.y)
    // Auf [0, 2pi) normieren.
    rawTheta = (rawTheta + 2.0 * Math.PI) % (2.0 * Math.PI)

    let deltaTheta = rawTheta - rawThetaPrevious
    // Differenz auf [-pi, pi] bringen -> immer der kuerzere Weg.
    if (deltaTheta < -Math.PI) deltaTheta += 2.0 * Math.PI
    if (deltaTheta > Math.PI) deltaTheta -= 2.0 * Math.PI

    theta += deltaTheta

    // Roh-Theta fuer den naechsten Durchlauf merken; theta selbst laeuft weiter.
    rawThetaPrevious = rawTheta

    result.push({ theta, rho, rawTheta })
  }

  return result
}

/** Kartesische Punkte in eine SVG-Pfadbeschreibung umwandeln (fuer die Vorschau). */
export function toSvgPath(vertices: Vertex[], scale: number, center: number): string {
  if (vertices.length === 0) return ''
  const parts: string[] = []
  for (let i = 0; i < vertices.length; i++) {
    const px = center + vertices[i].x * scale
    // y spiegeln: Bildschirm-Y waechst nach unten, Tisch-Y nach oben.
    const py = center - vertices[i].y * scale
    parts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(2)} ${py.toFixed(2)}`)
  }
  return parts.join(' ')
}
