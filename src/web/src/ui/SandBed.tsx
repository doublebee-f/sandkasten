// Runde Sandbett-Anzeige mit animierter Kugelfurche (Canvas).
//
// Quellen:
//   original-source/sand.html, Klasse `SisyphusBallLoader`
//     (Abschnitt "5. MAGNETKUGEL-FURCHE", ca. Zeile 1000-1147)
//     - 2D-Hohenfeld: die Kugel drueckt eine Furche in den Sand und wirft
//       daneben einen Wall auf; Relief-Schattierung und metallische Kugel.
//   original-source/dune-weaver/frontend/src/pages/BrowsePage.tsx
//     - animierte Mustersimulation: die Spur waechst mit dem Fortschritt,
//       Polar-zu-Cartesian und ein Marker auf der Spur.
//   original-source/dune-weaver/modules/core/preview.py
//     - Sandflaeche als Kreis mit 90 % des Radius, darum ein dunkler Rand.
// Uebernommen: das Relief-Prinzip aus `sand.html`, die inkrementell
// wachsende Spur und die Polar-Rechnung der App.
// Angepasst: React/TypeScript; der Fortschritt kommt aus dem echten
// `/sand_status` und wird zwischen den Abfragen weich nachgezogen, statt aus
// einer erfundenen Uhr. Das Hohenfeld ist neutralgrau (unser dunkles UI) und
// wird nur dort veraendert, wo die Kugel wirklich Sand verdraengt.

import { useEffect, useRef, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import { getPatternPoints, loadPatternPoints, subscribeThumbnails, thumbnailKey } from '../pattern/thumbnails'
import type { ThrPolarPoint } from '../pattern/thrPreview'
import {
  createSandField,
  drawSteelBall,
  fieldResolution,
  livePlowRadius,
  paintSandBed,
  plowFraction,
  renderSandField,
  resetSandField,
  sandPoint,
  thrPointAt,
} from './sandRender'
import type { SandField } from './sandRender'

interface SandBedProps {
  /** Aktueller theta-Wert aus /sand_status (Radiant, kumuliert). */
  theta?: number | null
  /** Aktueller rho-Wert aus /sand_status (0..1). */
  rho?: number | null
  /** true, solange ein Muster laeuft (auch Hold). */
  running?: boolean
  /** Dateiname; ein Wechsel setzt die Spur zurueck. */
  filename?: string | null
  /** Client, um die `.thr`-Datei aus dem Musterspeicher zu holen. */
  client?: TableClient
  /** Fortschritt 0..1 (aus /sand_status, von useSmoothProgress geglaettet). */
  progress?: number | null
}

/** Notbremse gegen unbegrenztes Wachstum der Ersatzspur. */
const MAX_TRAIL = 1500

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

export function SandBed({
  theta = null,
  rho = null,
  running = false,
  filename = null,
  client,
  progress = null,
}: SandBedProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rafRef = useRef<number | null>(null)

  /** Hohenfeld und die kleine Canvas, in der es als Bild liegt. */
  const fieldRef = useRef<SandField | null>(null)
  const gridRef = useRef<HTMLCanvasElement | null>(null)
  /** Wiederverwendeter RGBA-Puffer fuer `renderSandField`. */
  const pixelsRef = useRef<Uint8ClampedArray | null>(null)
  /** Wurde das Hohenfeld seit dem letzten Bild veraendert? */
  const dirtyRef = useRef(true)
  /** Bis zu welchem Punktindex ist die Spur gepfluegt? */
  const plowedRef = useRef(0)
  /** Weich nachgezogener Fortschritt 0..1. */
  const shownRef = useRef(0)
  /** Quelle, zu der das aktuelle Hohenfeld gehoert. */
  const sourceRef = useRef<ThrPolarPoint[] | null>(null)
  const modeRef = useRef<'points' | 'trail'>('trail')
  const trailCountRef = useRef(0)
  /** Letzter Lauf- und Dateizustand fuer den Neustart der Ersatzspur. */
  const previousRunningRef = useRef(false)
  const previousFilenameRef = useRef<string | null>(null)

  const [size, setSize] = useState(0)
  const [points, setPoints] = useState<ThrPolarPoint[]>([])
  const [trail, setTrail] = useState<ThrPolarPoint[]>([])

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

  // ---- Musterdatei laden (einmal pro Datei) ----
  useEffect(() => {
    // Neues Muster: alte Spur und alte Position verwerfen.
    shownRef.current = 0

    // Eine Playlist oder ein Clear-Muster hat keine `.thr`-Datei.
    if (!client || !filename || !/\.thr$/i.test(filename)) {
      setPoints([])
      return
    }

    setPoints([])
    let cancelled = false
    void loadPatternPoints(client, filename)
      .then((loaded) => {
        if (!cancelled) setPoints(loaded)
      })
      .catch(() => {
        // Datei fehlt oder ist unlesbar: Ersatzspur aus dem Status zeigen.
        if (!cancelled) setPoints([])
      })
    return () => {
      cancelled = true
    }
  }, [client, filename])

  // ---- Neu hochgeladene Fassung derselben Datei uebernehmen ----
  // Der Dateiname bleibt gleich, deshalb wuerde der Effekt oben nicht neu
  // laufen. Der Cache meldet die Aenderung; dann tauschen wir die Punkte aus
  // und das Relief wird beim naechsten Bild neu aufgebaut.
  useEffect(() => {
    if (!filename) return
    const key = thumbnailKey(filename)
    return subscribeThumbnails(() => {
      const cached = getPatternPoints(key)
      if (!cached) return
      setPoints((current) => (current === cached ? current : cached))
    })
  }, [filename])

  // ---- Ersatzspur aus den Statusabfragen sammeln ----
  useEffect(() => {
    // Mit geladener `.thr`-Datei zeichnen wir die echte Spur - die
    // Ersatzspur waere nur Ballast.
    if (points.length > 0) {
      setTrail((current) => (current.length > 0 ? [] : current))
      previousRunningRef.current = running
      previousFilenameRef.current = filename
      return
    }

    const hasPoint =
      typeof theta === 'number' &&
      typeof rho === 'number' &&
      Number.isFinite(theta) &&
      Number.isFinite(rho)
    // Ein neues Muster oder ein neuer Lauf beginnt mit leerem Sand. Pause und
    // Stop lassen die vorhandene Spur stehen - der Sand vergisst sie nicht.
    const startedNew =
      previousFilenameRef.current !== filename || (running && !previousRunningRef.current)

    if (startedNew) {
      setTrail(hasPoint ? [{ theta, rho: clamp01(rho) }] : [])
    } else if (running && hasPoint) {
      setTrail((current) => {
        const last = current[current.length - 1]
        if (last && last.theta === theta && last.rho === clamp01(rho)) return current
        const next = [...current, { theta, rho: clamp01(rho) }]
        return next.length > MAX_TRAIL ? next.slice(next.length - MAX_TRAIL) : next
      })
    }

    previousRunningRef.current = running
    previousFilenameRef.current = filename
  }, [theta, rho, running, filename, points])

  // ---- Zeichnen, Spur pfluegen und Fortschritt weich nachziehen ----
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size <= 0) return

    // Auf hohen DPI-Werten bleiben Kanten sonst unscharf. Bei 2 ist Schluss,
    // damit der Speicher auf dem Handy nicht aus dem Ruder laeuft.
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const pixel = Math.round(size * dpr)
    if (canvas.width !== pixel) canvas.width = pixel
    if (canvas.height !== pixel) canvas.height = pixel

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Hohenfeld-Aufloesung folgt der Canvas-Groesse.
    const n = fieldResolution(pixel)
    let field = fieldRef.current
    let reset = false
    if (!field || field.n !== n) {
      field = createSandField(n)
      fieldRef.current = field
      const grid = document.createElement('canvas')
      grid.width = n
      grid.height = n
      gridRef.current = grid
      pixelsRef.current = null
      reset = true
    }

    const target = clamp01(typeof progress === 'number' && Number.isFinite(progress) ? progress : 0)
    const active: ThrPolarPoint[] = points.length > 0 ? points : trail
    const mode: 'points' | 'trail' = points.length > 0 ? 'points' : 'trail'

    // Quelle gewechselt? Dann gehoert das alte Relief nicht mehr dazu.
    if (mode !== modeRef.current) {
      modeRef.current = mode
      reset = true
    }
    if (mode === 'points') {
      if (sourceRef.current !== points) {
        sourceRef.current = points
        reset = true
      }
    } else {
      // Eine kuerzere Ersatzspur bedeutet: neuer Lauf oder Clear.
      if (trail.length < trailCountRef.current) reset = true
      trailCountRef.current = trail.length
    }

    // Echte Rueckspruenge (Neustart) leeren den Sand. Kleine Rueckschritte
    // sind Messrauschen zwischen zwei Abfragen und werden ignoriert.
    if (target < shownRef.current - 0.02) {
      shownRef.current = target
      reset = true
    }

    if (reset) {
      resetSandField(field)
      plowedRef.current = 0
      // Nach einem Neuaufbau sofort den aktuellen Tischzustand zeigen, statt
      // die ganze Spur noch einmal vorzufuehren.
      if (mode === 'points') shownRef.current = target
      dirtyRef.current = true
    }

    const grid = gridRef.current
    if (!grid) return
    const gridCtx = grid.getContext('2d')
    if (!gridCtx) return

    const hasStatusPoint =
      typeof theta === 'number' &&
      typeof rho === 'number' &&
      Number.isFinite(theta) &&
      Number.isFinite(rho)

    /** Ein Bild zeichnen: Relief aktualisieren, Sand und Kugel malen. */
    const draw = () => {
      const last = active.length - 1
      const targetIndex =
        mode === 'points' && last > 0
          ? Math.max(0, Math.min(last, shownRef.current * last))
          : Math.max(0, last)

      // Spur bis zur aktuellen Kugelposition pfluegen.
      if (active.length > 0 && targetIndex > plowedRef.current + 0.0001) {
        plowFraction(field, active, plowedRef.current, targetIndex, livePlowRadius(n))
        plowedRef.current = targetIndex
        dirtyRef.current = true
      }

      if (dirtyRef.current) {
        const buffer = renderSandField(field, pixelsRef.current ?? undefined)
        pixelsRef.current = buffer
        // ImageData kopiert den Puffer; so bleibt der Typ eindeutig (TS 7).
        const image = new ImageData(n, n)
        image.data.set(buffer)
        gridCtx.putImageData(image, 0, 0)
        dirtyRef.current = false
      }

      paintSandBed(ctx, grid, pixel)

      // Kugel: bei einer `.thr`-Datei sitzt sie am Ende der gepfluegten Spur.
      let position: { x: number; y: number } | null = null
      if (mode === 'points' && active.length > 0) {
        const point = thrPointAt(active, targetIndex)
        position = sandPoint(point.theta, point.rho)
      } else if (active.length > 0) {
        const point = active[active.length - 1]
        position = sandPoint(point.theta, point.rho)
      } else if (hasStatusPoint) {
        position = sandPoint(theta, rho)
      }

      if (position) {
        drawSteelBall(ctx, position.x * pixel, position.y * pixel, Math.max(2.5, pixel * 0.014))
      }
    }

    let last = performance.now()
    const frame = (now: number) => {
      const delta = Math.min(0.25, Math.max(0, (now - last) / 1000))
      last = now

      const difference = target - shownRef.current
      if (difference <= 0) {
        rafRef.current = null
        return
      }
      if (difference < 0.0005) {
        shownRef.current = target
      } else {
        // Exponentielles Nachziehen: bei 60 fps fluessig, ohne die echte
        // Tischposition zu verfaelschen.
        shownRef.current += difference * (1 - Math.exp(-delta / 0.12))
      }

      draw()

      if (shownRef.current < target) {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        rafRef.current = null
      }
    }

    draw()
    if (mode === 'points' && shownRef.current < target) {
      rafRef.current = requestAnimationFrame(frame)
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [size, points, progress, trail, theta, rho])

  return (
    <div
      ref={wrapRef}
      className="sand-bed"
      role="img"
      aria-label={running ? 'Sandbett mit laufendem Muster' : 'Sandbett mit Musterfortschritt'}
    >
      <canvas ref={canvasRef} className="sand-bed__canvas" />
    </div>
  )
}
