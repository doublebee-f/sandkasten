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
import { useSandStyle } from '../hooks/useSandStyle'
import { getPatternPoints, loadPatternPoints, subscribeThumbnails, thumbnailKey } from '../pattern/thumbnails'
import type { ThrPolarPoint } from '../pattern/thrPreview'
import {
  ballPixelRadius,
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
  /** true waehrend eines Feed-Holds: die Kugel bleibt stehen. */
  held?: boolean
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

/**
 * Erkennt einen echten Neustart anhand des Fortschritts.
 *
 * Zwischen zwei Statusabfragen kann der geglaettete Wert ein wenig zurueck-
 * fallen (die Firmware meldet z. B. den fortgeschrittenen Clear-Teil oder einen
 * quantisierten Prozentsatz). Das ist kein Neustart: der Sand bleibt liegen und
 * die Kugel wartet, bis der echte Fortschritt sie wieder einholt. Nur ein
 * Sprung nahe Null bedeutet, dass die Datei von vorne laeuft.
 */
export function isProgressRestart(previous: number, current: number): boolean {
  return current < previous - 0.5
}

export function SandBed({
  theta = null,
  rho = null,
  running = false,
  held = false,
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
  /** Laufstatus des Reliefs, um einen echten Neustart zu erkennen. */
  const runRef = useRef(running)
  /** Letzter gemeldeter Fortschritt, solange eine Datei läuft. */
  const lastProgressRef = useRef<number | null>(null)
  /** Optik, zu der das aktuelle Hohenfeld gehoert. */
  const sandStyle = useSandStyle()
  const sandStyleRef = useRef(sandStyle)

  const [size, setSize] = useState(0)
  const [points, setPoints] = useState<ThrPolarPoint[]>([])
  const [trail, setTrail] = useState<ThrPolarPoint[]>([])
  /**
   * Muster und Fortschritt, die das Bett zeigt.
   *
   * Die Firmware meldet nach Abschluss (und auch nach "Stop") keine Datei mehr
   * und progress = 0. Das Relief soll aber stehen bleiben, deshalb behalten wir
   * die letzte Datei und den letzten Stand, bis wirklich ein neues Muster
   * gestartet wird.
   */
  const [displayFile, setDisplayFile] = useState<string | null>(filename ?? null)
  const [finishedProgress, setFinishedProgress] = useState<number | null>(null)

  // ---- Letzten echten Fortschritt merken, solange eine Datei gemeldet wird ----
  // Der glätte Fortschritt kann kurz vor dem Ende schon bei 1 liegen, während
  // die Firmware noch 0,97 meldet. Beides zusammen ergibt den Stand, der beim
  // Verschwinden der Datei eingefroren wird.
  useEffect(() => {
    if (
      filename &&
      /\.thr$/i.test(filename) &&
      typeof progress === 'number' &&
      Number.isFinite(progress) &&
      progress >= 0
    ) {
      lastProgressRef.current = clamp01(progress)
    }
  }, [filename, progress])

  // ---- Datei und Fortschritt nach Abschluss halten ----
  useEffect(() => {
    if (filename && /\.thr$/i.test(filename)) {
      setDisplayFile(filename)
      setFinishedProgress(null)
      return
    }
    if (filename) {
      // Andere Quelle (z. B. ein Clear-Lauf): kein altes Muster stehen lassen.
      setDisplayFile(filename)
      setFinishedProgress(null)
      return
    }
    if (!displayFile) return

    // Keine Datei mehr: den letzten bekannten Stand einfrieren. Nahe am Ende
    // zeigen wir das vollständige Muster, sonst genau den erreichten Stand.
    setFinishedProgress((current) => {
      if (current !== null) return current
      const last = Math.max(lastProgressRef.current ?? 0, shownRef.current)
      return last >= 0.98 ? 1 : clamp01(last)
    })
  }, [filename, displayFile])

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
    // Neues Muster: alte Spur und alte Position verwerfen. Nach Abschluss
    // bleibt `displayFile` erhalten, deshalb laeuft dieser Effekt nicht erneut.
    shownRef.current = 0

    // Eine Playlist oder ein Clear-Muster hat keine `.thr`-Datei.
    if (!client || !displayFile || !/\.thr$/i.test(displayFile)) {
      setPoints([])
      return
    }

    setPoints([])
    let cancelled = false
    void loadPatternPoints(client, displayFile)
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
  }, [client, displayFile])

  // ---- Neu hochgeladene Fassung derselben Datei uebernehmen ----
  // Der Dateiname bleibt gleich, deshalb wuerde der Effekt oben nicht neu
  // laufen. Der Cache meldet die Aenderung; dann tauschen wir die Punkte aus
  // und das Relief wird beim naechsten Bild neu aufgebaut.
  useEffect(() => {
    if (!displayFile) return
    const key = thumbnailKey(displayFile)
    return subscribeThumbnails(() => {
      const cached = getPatternPoints(key)
      if (!cached) return
      setPoints((current) => (current === cached ? current : cached))
    })
  }, [displayFile])

  // ---- Ersatzspur aus den Statusabfragen sammeln ----
  useEffect(() => {
    // Mit geladener `.thr`-Datei zeichnen wir die echte Spur - die
    // Ersatzspur waere nur Ballast.
    if (points.length > 0) {
      setTrail((current) => (current.length > 0 ? [] : current))
      previousRunningRef.current = running
      previousFilenameRef.current = displayFile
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
      previousFilenameRef.current !== displayFile || (running && !previousRunningRef.current)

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
    previousFilenameRef.current = displayFile
  }, [theta, rho, running, displayFile, points])

  // ---- Zeichnen, Spur pfluegen und Fortschritt weich nachziehen ----
  useEffect(() => {
    // Die Datei ist gerade verschwunden, der eingefrorene Stand aber noch
    // nicht gesetzt: Kein Reset, kein Neuladen - die letzte Zeichnung bleibt
    // einfach stehen, bis der nächste Render den Stand wieder herstellt.
    if (!filename && displayFile && finishedProgress === null) return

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
    // Ein Regler wurde bewegt: die bisherige Furche gehoert zur alten Optik
    // und wird mit den neuen Werten neu gezeichnet.
    if (sandStyleRef.current !== sandStyle) {
      sandStyleRef.current = sandStyle
      reset = true
    }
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

    // Nach Abschluss weiter den eingefrorenen Stand zeigen, nicht den neuen
    // leeren Status progress = 0.
    const shownProgress = finishedProgress ?? progress
    const target = clamp01(typeof shownProgress === 'number' && Number.isFinite(shownProgress) ? shownProgress : 0)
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

    // Ein Lauf, der nach dem Stop wieder startet, beginnt mit frischem Sand.
    // Der Laufstatus bleibt waehrend einer Pause true, deshalb ist das der
    // zuverlaessigste Neustart-Marker - nicht ein Ruecksprung des Fortschritts.
    const restarted = running && !runRef.current
    runRef.current = running
    if (restarted || isProgressRestart(shownRef.current, target)) {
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
        drawSteelBall(ctx, position.x * pixel, position.y * pixel, ballPixelRadius(pixel))
      }
    }

    let last = performance.now()
    const frame = (now: number) => {
      const delta = Math.min(0.25, Math.max(0, (now - last) / 1000))
      last = now

      // Pause: keine weitere Bewegung, auch wenn der geglaettete Wert noch
      // hinter dem letzten Status herhinkt.
      if (held) {
        rafRef.current = null
        return
      }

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
    if (mode === 'points' && !held && shownRef.current < target) {
      rafRef.current = requestAnimationFrame(frame)
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [size, points, progress, finishedProgress, filename, displayFile, trail, theta, rho, running, held, sandStyle])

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
