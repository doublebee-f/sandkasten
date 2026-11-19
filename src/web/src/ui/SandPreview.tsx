// Statische Sandbett-Vorschau mit echtem Relief (Canvas).
//
// Quelle: original-source/sand.html, Klasse `SisyphusBallLoader`
//         (Abschnitt "5. MAGNETKUGEL-FURCHE", ca. Zeile 1000-1147)
// Uebernommen: Hohenfeld mit Kugelfurche und aufgeworfenem Wall,
// Relief-Schattierung und metallische Kugel.
// Angepasst: React-Komponente; die Punktliste kommt entweder aus einer
// `.thr`-Datei (Polar) oder direkt aus dem Musterstudio (kartesisch). Es
// wird genau einmal gezeichnet - ohne Animation, damit viele Mini-Vorschauen
// in einer Liste bezahlbar bleiben. Die Zeichenroutine teilt sich diese
// Komponente mit dem PNG, das beim Upload auf der SD-Karte landet
// (`previewImage.ts`).
//
// Diese Komponente ist die gemeinsame Optik fuer alle kleinen Sandbett-
// Flaechen: Musterliste, Player-Leiste, Muster-Kachel und Studio-Hintergrund.

import { useEffect, useRef, useState } from 'react'
import { useSandStyle } from '../hooks/useSandStyle'
import type { ThrPolarPoint } from '../pattern/thrPreview'
import { paintSandPreview } from './sandRender'

interface SandPreviewProps {
  /** Polarpunkte aus einer `.thr`-Datei (Firmware-Konvention). */
  points?: ThrPolarPoint[]
  /** Kartesische Tischpunkte (Millimeter, Ursprung = Mitte). */
  vertices?: ReadonlyArray<{ x: number; y: number }>
  /** Tischradius fuer `vertices` (Millimeter). */
  maxRadius?: number
  /** Optionale Kugelposition aus `/sand_status` (theta/rho). */
  ball?: { theta: number; rho: number } | null
  /** Bildbeschriftung; ohne Label gilt die Flaeche als dekoraiv. */
  label?: string
}

export function SandPreview({ points, vertices, maxRadius = 1, ball = null, label }: SandPreviewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [size, setSize] = useState(0)
  // Regler der Sand-Optik sollen auch die statischen Vorschauen sofort
  // aktualisieren (der Renderer liest die Werte beim Zeichnen).
  const sandStyle = useSandStyle()

  // ---- Canvas an die tatsaechliche Groesse anpassen ----
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return

    const update = () => {
      const rect = wrap.getBoundingClientRect()
      const next = Math.round(Math.min(rect.width, rect.height))
      setSize((current) => (next > 0 && next !== current ? next : current))
    }
    update()

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [])

  // ---- Einmal zeichnen (bei neuer Groesse, neuen Punkten oder neuer Kugel) ----
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size <= 0) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const pixel = Math.round(size * dpr)
    if (canvas.width !== pixel) canvas.width = pixel
    if (canvas.height !== pixel) canvas.height = pixel

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    paintSandPreview(ctx, pixel, { points, vertices, maxRadius, ball })
  }, [size, points, vertices, maxRadius, ball?.theta, ball?.rho, sandStyle])

  return (
    <div
      ref={wrapRef}
      className="sand-preview"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <canvas ref={canvasRef} className="sand-preview__canvas" />
    </div>
  )
}
