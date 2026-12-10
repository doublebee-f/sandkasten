// Tests fuer die Gestenrechnung der Studio-Vorschau.
//
// Die Vorschau selbst laesst sich in jsdom nicht sinnvoll ziehen; deshalb
// pruefen wir hier die reinen Funktionen aus `transform.ts`: Rastung,
// lokale Koordinaten, Verschieben, Drehen, Skalieren an den Eckgriffen und
// die Mausrad-Skalierung aus Sandify.

import { describe, expect, it } from 'vitest'
import {
  MIN_LAYER_SIZE,
  layerLocalFromWorld,
  moveFromPointer,
  resizeFromPointer,
  rotatedBoxCorners,
  rotationFromPointer,
  scaleByWheel,
  scaleLayerByWheel,
  snapRotation,
} from '../transform'
import type { ResizeGesture } from '../transform'

const layerAtOrigin = { x: 0, y: 0, rotation: 0 }

describe('snapRotation', () => {
  it('rastet innerhalb von 5 Grad auf 45-Grad-Schritte', () => {
    expect(snapRotation(43)).toBe(45)
    expect(snapRotation(88)).toBe(90)
    expect(snapRotation(-92)).toBe(-90)
    expect(snapRotation(182)).toBe(180)
  })

  it('laesst Winkel ausserhalb der Toleranz unveraendert', () => {
    expect(snapRotation(39)).toBe(39)
    expect(snapRotation(6)).toBe(6)
    expect(snapRotation(-24)).toBe(-24)
  })

  it('behaelt exakte Rastwerte und 0 bei', () => {
    expect(snapRotation(0)).toBe(0)
    expect(snapRotation(45)).toBe(45)
    expect(snapRotation(-180)).toBe(-180)
  })
})

describe('layerLocalFromWorld', () => {
  it('rechnet ohne Drehung nur die Verschiebung heraus', () => {
    expect(layerLocalFromWorld({ x: 13, y: 7 }, { x: 10, y: 2, rotation: 0 })).toEqual({
      x: 3,
      y: 5,
    })
  })

  it('dreht Weltkoordinaten in das lokale Layer-System', () => {
    const local = layerLocalFromWorld({ x: 10, y: 5 }, { x: 10, y: 0, rotation: 90 })
    expect(local.x).toBeCloseTo(-5, 10)
    expect(local.y).toBeCloseTo(0, 10)
  })
})

describe('rotatedBoxCorners', () => {
  const box = { left: -10, right: 10, bottom: -5, top: 5 }

  it('laesst den Rahmen ohne Drehung achsenparallel', () => {
    const corners = rotatedBoxCorners(box, { x: 0, y: 0 }, 0)
    expect(corners.find((corner) => corner.key === 'nw')).toMatchObject({ x: -10, y: 5, sx: -1, sy: 1 })
    expect(corners.find((corner) => corner.key === 'se')).toMatchObject({ x: 10, y: -5, sx: 1, sy: -1 })
  })

  it('dreht die Ecken mit dem Layer, ohne den Rahmen zu vergroessern', () => {
    const corners = rotatedBoxCorners(box, { x: 0, y: 0 }, 90)
    const nw = corners.find((corner) => corner.key === 'nw')
    expect(nw?.x).toBeCloseTo(5, 10)
    expect(nw?.y).toBeCloseTo(10, 10)
    // Die Ziehrichtung bleibt im lokalen Layer-System (nord-westlich).
    expect(nw).toMatchObject({ sx: -1, sy: 1 })
  })
})

describe('moveFromPointer', () => {
  it('addiert die Zeigerdifferenz auf die Startposition', () => {
    expect(moveFromPointer({ x: 10, y: 10 }, 5, 5, { x: 13, y: 7 })).toEqual({ x: 8, y: 2 })
  })

  it('rundet auf 0,1 mm', () => {
    expect(moveFromPointer({ x: 0, y: 0 }, 0, 0, { x: 1.234, y: -5.678 })).toEqual({
      x: 1.2,
      y: -5.7,
    })
  })
})

describe('rotationFromPointer', () => {
  it('dreht im Uhrzeigersinn als positiven Winkel (Tisch-Konvention)', () => {
    // Zeiger wandert von Osten nach Norden -> mathematisch +90 Grad,
    // der Layer dreht aber gegen den Uhrzeigersinn (-90).
    expect(rotationFromPointer({ x: 0, y: 0 }, 0, 0, { x: 0, y: 10 })).toBe(-90)
  })

  it('rastet die berechnete Drehung', () => {
    const radians = (88 * Math.PI) / 180
    const point = { x: Math.cos(radians) * 10, y: Math.sin(radians) * 10 }
    expect(rotationFromPointer({ x: 0, y: 0 }, 0, 0, point)).toBe(-90)
  })

  it('behaelt die Startdrehung bei unveraenderter Zeigerrichtung', () => {
    expect(rotationFromPointer({ x: 0, y: 0 }, 0, 30, { x: 10, y: 0 })).toBe(30)
  })
})

describe('resizeFromPointer', () => {
  const gesture: ResizeGesture = {
    sx: 1,
    sy: 1,
    startLocal: { x: 50, y: 50 },
    startWidth: 100,
    startHeight: 100,
    maintainAspectRatio: false,
  }

  it('aendert Breite und Hoehe an der gezogenen Ecke', () => {
    expect(resizeFromPointer(gesture, layerAtOrigin, { x: 60, y: 60 })).toEqual({
      width: 120,
      height: 120,
    })
  })

  it('haelt die Mindestgroesse ein', () => {
    expect(resizeFromPointer(gesture, layerAtOrigin, { x: 0, y: 0 })).toEqual({
      width: MIN_LAYER_SIZE,
      height: MIN_LAYER_SIZE,
    })
  })

  it('behaelt das Seitenverhaeltnis bei', () => {
    const wide: ResizeGesture = {
      ...gesture,
      startWidth: 100,
      startHeight: 50,
      maintainAspectRatio: true,
    }
    expect(resizeFromPointer(wide, layerAtOrigin, { x: 80, y: 50 })).toEqual({
      width: 160,
      height: 80,
    })
  })

  it('beruecksichtigt die Layer-Drehung', () => {
    const rotated = { x: 0, y: 0, rotation: 90 }
    // Der Zeiger liegt oestlich, lokal entspricht das wegen der Drehung
    // einer negativen Y-Verschiebung: die Hoehe waechst.
    const size = resizeFromPointer(
      { ...gesture, startLocal: { x: 0, y: 0 }, startWidth: 100, startHeight: 100 },
      rotated,
      { x: 10, y: 0 },
    )
    expect(size.width).toBe(100)
    expect(size.height).toBe(120)
  })
})

describe('scaleByWheel', () => {
  it('skaliert mit horizontalem Scrollen in 1-mm-Schritten', () => {
    expect(scaleByWheel(100, 1, 0)).toBe(101)
    expect(scaleByWheel(100, -1, 0)).toBe(99)
  })

  it('skaliert logarithmisch mit vertikalem Scrollen', () => {
    expect(scaleByWheel(100, 0, 100)).toBe(115)
    expect(scaleByWheel(100, 0, -100)).toBe(85)
  })

  it('haelt die Mindestgroesse ein', () => {
    expect(scaleByWheel(5, 0, -100)).toBe(MIN_LAYER_SIZE)
    expect(scaleByWheel(6, -1, 0)).toBe(MIN_LAYER_SIZE)
  })
})

describe('scaleLayerByWheel', () => {
  it('skaliert beide Kanten getrennt ohne Seitenverhaeltnis', () => {
    const result = scaleLayerByWheel(
      { width: 100, height: 50, maintainAspectRatio: false },
      1,
      0,
    )
    expect(result).toEqual({ width: 101, height: 51, aspectRatio: 101 / 51 })
  })

  it('behaelt das Seitenverhaeltnis bei', () => {
    const result = scaleLayerByWheel(
      { width: 100, height: 50, maintainAspectRatio: true },
      1,
      0,
    )
    expect(result.width).toBe(101)
    expect(result.height).toBe(50.5)
    expect(result.aspectRatio).toBeCloseTo(2, 10)
  })
})
