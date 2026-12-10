// Touch-/Maus-Transformationen der Studio-Vorschau.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/app.js
//         (`snapRotation`, `layerLocalFromWorld`, der Pointer-Handler mit
//          Verschieben/Skalieren/Drehen)
//         original-source/sandify/src/common/util.js (`scaleByWheel`),
//         original-source/sandify/src/features/preview/ShapePreview.js
//         (Transform-Gesten: Ziehen, Eckgriffe, Drehgriff, Mausrad-Skalierung)
//
// Uebernommen: die Rechenwege fuer Verschieben, Groesse aendern und Drehen
// inklusive Rastung. Das Musterstudio rastet die Drehung in 45-Grad-Schritten
// (Toleranz 5 Grad); Sandify nutzt ein 90-Grad-Raster. Wir bleiben beim
// Studio-Verhalten, weil es sich fuer freie Muster besser anfuehlt.
//
// Angepasst: reine Funktionen ohne DOM, damit sie testbar sind und die
// Vorschau nur noch Zeigerereignisse uebersetzen muss.

import type { StudioLayer, StudioPoint } from './types'

/** Kleinste erlaubte Kantenlaenge eines Layers in Millimetern. */
export const MIN_LAYER_SIZE = 5

/** Rastschritt und Toleranz der Drehung (Studio-Verhalten). */
const ROTATION_SNAP_STEP = 45
const ROTATION_SNAP_TOLERANCE = 5

/** Auf 0,1 mm/Grad runden - feiner als die Anzeige, aber ohne Zahlenmuell. */
const roundTenth = (value: number): number => Math.round(value * 10) / 10

/**
 * Drehung am naechsten 45-Grad-Schritt einrasten.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * `snapRotation`.
 */
export function snapRotation(degrees: number): number {
  const nearest = Math.round(degrees / ROTATION_SNAP_STEP) * ROTATION_SNAP_STEP
  return Math.abs(degrees - nearest) <= ROTATION_SNAP_TOLERANCE ? nearest : degrees
}

/**
 * Weltkoordinate in die lokale, mitgedrehte Layer-Koordinate umrechnen.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * `layerLocalFromWorld`.
 */
export function layerLocalFromWorld(
  point: StudioPoint,
  layer: Pick<StudioLayer, 'x' | 'y' | 'rotation'>,
): StudioPoint {
  const angle = (Number(layer.rotation || 0) * Math.PI) / 180
  const dx = point.x - Number(layer.x || 0)
  const dy = point.y - Number(layer.y || 0)
  return {
    x: dx * Math.cos(angle) - dy * Math.sin(angle),
    y: dx * Math.sin(angle) + dy * Math.cos(angle),
  }
}

/** Verschiebung aus zwei Zeigerpositionen (Weltkoordinaten). */
export function moveFromPointer(
  startPoint: StudioPoint,
  startX: number,
  startY: number,
  point: StudioPoint,
): { x: number; y: number } {
  return {
    x: roundTenth(startX + point.x - startPoint.x),
    y: roundTenth(startY + point.y - startPoint.y),
  }
}

/**
 * Drehwinkel aus der Zeigerposition um den Layer-Mittelpunkt.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * Pointer-Handler (`rotate`).
 */
export function rotationFromPointer(
  center: StudioPoint,
  startAngle: number,
  startRotation: number,
  point: StudioPoint,
): number {
  const angle = Math.atan2(point.y - center.y, point.x - center.x)
  let delta = angle - startAngle
  if (delta > Math.PI) delta -= 2 * Math.PI
  if (delta < -Math.PI) delta += 2 * Math.PI
  return roundTenth(snapRotation(startRotation - (delta * 180) / Math.PI))
}

/** Achsenparalleles Rechteck in Tischkoordinaten (Container des Layers). */
export interface WorldBox {
  left: number
  right: number
  bottom: number
  top: number
}

/** Ecke des mitgedrehten Rahmens inklusive der Ziehrichtung im Layer-System. */
export interface RotatedBoxCorner extends StudioPoint {
  key: 'nw' | 'ne' | 'se' | 'sw'
  sx: 1 | -1
  sy: 1 | -1
}

/**
 * Punkt um einen Mittelpunkt drehen - mit demselben Vorzeichen wie
 * `transformedPoints` in `src/pattern/studio/pipeline.ts`.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 *         `transformedPoints` (Drehung um den Layer-Mittelpunkt).
 */
export function rotateAround(point: StudioPoint, center: StudioPoint, rotation: number): StudioPoint {
  const angle = (-Number(rotation || 0) * Math.PI) / 180
  const dx = point.x - center.x
  const dy = point.y - center.y
  return {
    x: center.x + dx * Math.cos(angle) - dy * Math.sin(angle),
    y: center.y + dx * Math.sin(angle) + dy * Math.cos(angle),
  }
}

/**
 * Ecken des Transformationsrahmens mit dem Layer drehen.
 *
 * Der Rahmen bleibt damit die "Maske" des Musters: Er wird beim Drehen nicht
 * groesser und zeigt weiterhin die vier Griffe an denselben Formkanten. Die
 * Vorzeichen `sx`/`sy` entsprechen dem lokalen Layer-System aus
 * `layerLocalFromWorld`, damit Ziehen an einer Ecke weiterhin die richtige
 * Kante veraendert.
 */
export function rotatedBoxCorners(
  box: WorldBox,
  center: StudioPoint,
  rotation: number,
): RotatedBoxCorner[] {
  const corners: RotatedBoxCorner[] = [
    { key: 'nw', x: box.left, y: box.top, sx: -1, sy: 1 },
    { key: 'ne', x: box.right, y: box.top, sx: 1, sy: 1 },
    { key: 'se', x: box.right, y: box.bottom, sx: 1, sy: -1 },
    { key: 'sw', x: box.left, y: box.bottom, sx: -1, sy: -1 },
  ]
  return corners.map((corner) => ({
    ...corner,
    ...rotateAround(corner, center, rotation),
  }))
}

export interface ResizeGesture {
  /** Vorzeichen der gezogenen Ecke: ost/west und nord/sued. */
  sx: 1 | -1
  sy: 1 | -1
  startLocal: StudioPoint
  startWidth: number
  startHeight: number
  maintainAspectRatio: boolean
}

/**
 * Neue Layer-Groesse aus der Zeigerposition an einer Ecke.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
 * Pointer-Handler (`resize`).
 */
export function resizeFromPointer(
  gesture: ResizeGesture,
  layer: Pick<StudioLayer, 'x' | 'y' | 'rotation'>,
  point: StudioPoint,
): { width: number; height: number } {
  const local = layerLocalFromWorld(point, layer)
  let width = Math.max(
    MIN_LAYER_SIZE,
    gesture.startWidth + 2 * gesture.sx * (local.x - gesture.startLocal.x),
  )
  let height = Math.max(
    MIN_LAYER_SIZE,
    gesture.startHeight + 2 * gesture.sy * (local.y - gesture.startLocal.y),
  )

  if (gesture.maintainAspectRatio) {
    const ratio = gesture.startWidth / gesture.startHeight || 1
    if (
      Math.abs(width / gesture.startWidth - 1) >=
      Math.abs(height / gesture.startHeight - 1)
    ) {
      height = width / ratio
    } else {
      width = height * ratio
    }
    // Nach dem Angleichen kann die andere Kante unter das Minimum rutschen.
    if (width < MIN_LAYER_SIZE) {
      width = MIN_LAYER_SIZE
      height = width / ratio
    }
    if (height < MIN_LAYER_SIZE) {
      height = MIN_LAYER_SIZE
      width = height * ratio
    }
  }

  return { width: roundTenth(width), height: roundTenth(height) }
}

/**
 * Groesse aus einem Mausrad-Ereignis ableiten.
 *
 * Quelle: original-source/sandify/src/common/util.js, `scaleByWheel`.
 * Angepasst: Untergrenze ist die Layer-Mindestgroesse (5 mm) statt 1.
 */
export function scaleByWheel(size: number, deltaX: number, deltaY: number): number {
  if (!deltaX && !deltaY) return size
  if (deltaX) {
    return Math.max(MIN_LAYER_SIZE, roundTenth(size + Math.sign(deltaX)))
  }
  const scale = 1 + (Math.log(Math.abs(deltaY)) / 30) * Math.sign(deltaY)
  let next = Math.max(Math.round(size * scale), MIN_LAYER_SIZE)
  if (next === size) next = Math.max(Math.round(size) + Math.sign(deltaY), MIN_LAYER_SIZE)
  return next
}

/**
 * Mausrad-Skalierung auf einen Layer anwenden.
 *
 * Quelle: original-source/sandify/src/features/preview/ShapePreview.js,
 * `handleWheel` (Breite und Hoehe getrennt bzw. gemeinsam bei festem
 * Seitenverhaeltnis).
 */
export function scaleLayerByWheel(
  layer: Pick<StudioLayer, 'width' | 'height' | 'maintainAspectRatio'>,
  deltaX: number,
  deltaY: number,
): { width: number; height: number; aspectRatio: number } {
  const width = scaleByWheel(layer.width, deltaX, deltaY)
  if (layer.maintainAspectRatio) {
    const factor = layer.width > 0 ? width / layer.width : 1
    const height = Math.max(MIN_LAYER_SIZE, roundTenth(layer.height * factor))
    return { width: roundTenth(width), height, aspectRatio: width / height || 1 }
  }
  const height = scaleByWheel(layer.height, deltaX, deltaY)
  return { width: roundTenth(width), height: roundTenth(height), aspectRatio: width / height || 1 }
}
