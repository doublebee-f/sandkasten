// Ring aus LEDs - live animiert oder als Standbild.
//
// Quelle: src/firmware/FluidNC/src/Leds.cpp (Wirkung der Effekte)
//         docs/firmware/COMMANDS.md (Tabelle "Effect | Speed | Intensity")
// Uebernommen: die Farbtabellen der Paletten und die Bedeutung des zweiten
// Reglers je Effekt.
// Angepasst: Die Vorschau rechnet im Browser (siehe `ledPreview.ts`), damit
// der Effekt sofort sichtbar wird - der Tisch wird dafuer nicht gefragt.
//
// Eigenentwicklung (keine Portierung).

import { useEffect, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { findEffect } from './ledOptions'
import { effectSnapshot, ledColors } from './ledPreview'

export interface LedRingProps {
  effect: string
  palette: string
  color: string
  color2: string
  brightness: number
  speed: number
  intensity: number
  /** Anzahl LEDs im Ring. */
  count?: number
  /** Standbild statt Animation. */
  snapshot?: boolean
  /** > 0: Bilder in diesem Abstand (ms) statt mit requestAnimationFrame. */
  refreshMs?: number
  /** Zusaetzliche Klassen fuer den Ring-Container. */
  className?: string
  /** Inhalt in der Ringmitte (z. B. der Ein-/Ausschalter). */
  children?: ReactNode
}

/**
 * Standbilder je Effekt merken: die Liste rendert viele Effekte, und die
 * Vorschau soll sich nicht bei jedem Tippen neu berechnen.
 */
const snapshotCache = new Map<string, string[]>()

function cachedSnapshot(effect: string, palette: string, color: string, color2: string, count: number): string[] {
  const key = `${effect}|${palette}|${color}|${color2}|${count}`
  const hit = snapshotCache.get(key)
  if (hit) return hit
  const colors = effectSnapshot(findEffect(effect), palette, count, color, color2)
  snapshotCache.set(key, colors)
  return colors
}

export function LedRing({
  effect,
  palette,
  color,
  color2,
  brightness,
  speed,
  intensity,
  count = 30,
  snapshot = false,
  refreshMs = 0,
  className,
  children,
}: LedRingProps) {
  const dots = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    const frame = { effect, palette, color, color2, brightness, speed, intensity, count }

    if (snapshot) {
      const colors = cachedSnapshot(effect, palette, color, color2, count)
      for (let index = 0; index < colors.length; index++) {
        dots.current[index]?.style.setProperty('--led-color', colors[index])
      }
      return
    }

    let frameId = 0
    let timer: number | undefined
    const start = performance.now()
    const draw = () => {
      const time = (performance.now() - start) / 1000
      const colors = ledColors({ ...frame, time })
      for (let index = 0; index < colors.length; index++) {
        dots.current[index]?.style.setProperty('--led-color', colors[index])
      }
    }

    if (refreshMs > 0) {
      // Die Liste animiert viele Ringe gleichzeitig - mit ~12 fps reicht das.
      draw()
      timer = window.setInterval(draw, refreshMs)
    } else {
      const tick = () => {
        draw()
        frameId = requestAnimationFrame(tick)
      }
      frameId = requestAnimationFrame(tick)
    }

    return () => {
      if (frameId) cancelAnimationFrame(frameId)
      if (timer !== undefined) window.clearInterval(timer)
    }
  }, [effect, palette, color, color2, brightness, speed, intensity, count, snapshot, refreshMs])

  return (
    <div className={className ? `led-preview__ring ${className}` : 'led-preview__ring'}>
      {Array.from({ length: count }, (_value, index) => (
        <span
          key={index}
          ref={(element) => {
            dots.current[index] = element
          }}
          className="led-preview__dot"
          style={{ '--led-angle': `${(index * 360) / count}deg` } as CSSProperties}
        />
      ))}
      {children}
    </div>
  )
}
