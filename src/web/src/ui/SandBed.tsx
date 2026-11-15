// Runde Sandbett-Visualisierung mit Mustervorschau, Spur und Kugel.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/SandBed.svelte
// Uebernommen: kreisrunde Buehne in Tiefviolett, Akzent-Musterspur, Kugel in
// der Akzentfarbe,
// Pulsieren waehrend eines Laufs, zwei dezente Innenringe.
// Angepasst: React statt Svelte; die Polar-zu-SVG-Rechnung folgt unserer
// Firmware-Konvention (theta = 0 zeigt nach oben, Drehung im Uhrzeigersinn):
//     x = 50 + rho * R * sin(theta)
//     y = 50 - rho * R * cos(theta)
// Das Original nutzt cos/sin mit umgekehrtem Vorzeichen. Wuerden wir das
// unveraendert uebernehmen, liefe die Kugel spiegelverkehrt zum Tisch.

import { useEffect, useRef, useState } from 'react'
import { toSvgPath } from '../pattern/geometry'
import type { Vertex } from '../pattern/geometry'

interface PolarPoint {
  theta: number
  rho: number
}

interface SandBedProps {
  /** Optionales Muster in kartesischen Tischeinheiten (maxRadius = 1). */
  vertices?: Vertex[]
  /** Aktueller theta-Wert aus /sand_status (Radiant, kumuliert). */
  theta?: number | null
  /** Aktueller rho-Wert aus /sand_status (0..1). */
  rho?: number | null
  /** true, solange ein Muster laeuft (auch Hold). */
  running?: boolean
  /** Dateiname; ein Wechsel setzt die Spur zurueck. */
  filename?: string | null
}

/** Radius der Sandflaeche im 100x100-viewBox. */
const RADIUS = 44
/** Notbremse gegen unbegrenztes Wachstum der Spur. */
const MAX_TRAIL = 1500

function clampRho(value: number): number {
  return Math.max(0, Math.min(1, value))
}

/** Polarpunkt in Bildschirmkoordinaten umrechnen (siehe Kommentar oben). */
function toScreen(point: PolarPoint): { x: number; y: number } {
  return {
    x: 50 + point.rho * RADIUS * Math.sin(point.theta),
    y: 50 - point.rho * RADIUS * Math.cos(point.theta),
  }
}

export function SandBed({ vertices, theta = null, rho = null, running = false, filename = null }: SandBedProps) {
  const [trail, setTrail] = useState<PolarPoint[]>([])
  const previousRunning = useRef(false)
  const previousFilename = useRef<string | null>(null)

  // Die Spur wird aus den Statusabfragen aufgebaut. Bei Stop oder einem neuen
  // Muster faengt sie wieder bei null an.
  useEffect(() => {
    const hasPoint = typeof theta === 'number' && typeof rho === 'number' && Number.isFinite(theta) && Number.isFinite(rho)
    const startedNew = running && (!previousRunning.current || previousFilename.current !== filename)

    if (!running || startedNew) {
      if (startedNew && hasPoint) {
        setTrail([{ theta, rho: clampRho(rho) }])
      } else {
        setTrail((current) => (current.length > 0 ? [] : current))
      }
    } else if (hasPoint) {
      setTrail((current) => {
        const last = current[current.length - 1]
        if (last && last.theta === theta && last.rho === clampRho(rho)) return current

        const next = [...current, { theta, rho: clampRho(rho) }]
        return next.length > MAX_TRAIL ? next.slice(next.length - MAX_TRAIL) : next
      })
    }

    previousRunning.current = running
    previousFilename.current = filename
  }, [theta, rho, running, filename])

  const hasPoint = typeof theta === 'number' && typeof rho === 'number' && Number.isFinite(theta) && Number.isFinite(rho)
  const currentPoint = hasPoint ? { theta, rho: clampRho(rho) } : null
  const lastPoint = trail.length > 0 ? trail[trail.length - 1] : currentPoint
  const ball = lastPoint ? toScreen(lastPoint) : { x: 50, y: 50 }

  const previewPath = vertices && vertices.length > 0 ? toSvgPath(vertices, RADIUS, 50) : ''
  const trailPath =
    trail.length > 1
      ? trail
          .map((point, index) => {
            const screen = toScreen(point)
            return `${index === 0 ? 'M' : 'L'}${screen.x.toFixed(2)} ${screen.y.toFixed(2)}`
          })
          .join(' ')
      : ''

  return (
    <div className="sand-bed">
      <div className="sand-bed__ring sand-bed__ring--outer" />
      <div className="sand-bed__ring sand-bed__ring--inner" />
      <svg viewBox="0 0 100 100" role="img" aria-label="Sandbett mit Muster und aktueller Position">
        {previewPath && <path d={previewPath} className="sand-bed__path" />}
        {trailPath && <path d={trailPath} className="sand-bed__trail" />}
        <circle
          cx={ball.x}
          cy={ball.y}
          r={3.2}
          className={`sand-bed__ball${running ? ' sand-bed__ball--running' : ''}`}
        />
      </svg>
    </div>
  )
}
