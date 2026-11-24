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
//
// Erweitert (Eigenentwicklung): Die Firmware meldet den Fortschritt in
// Datei-Bytes, nicht in Punkten.
// Quelle: original-source/dune-weaver-firmware/FluidNC/src/SandStatus.cpp
//         (`executed_percent()`)
// Deshalb rechnen wir ihn über die Byte-Offsets des gecachten `.thr` in einen
// Punktindex um. Kugel und Furche teilen sich seither **dieselbe** Position
// auf diesem Pfad: θ/ρ korrigiert nur weich den Versatz zum Byte-Fortschritt,
// statt die Kugel alleine zum nächsten Sample zu ziehen. Das verhindert die
// Sprünge zwischen gemeldeter Kugel und bereits gepflügter Spur. Mit
// eingeschaltetem Debug-Marker lassen sich Meldung und Pfadposition vergleichen.

import { useEffect, useRef, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import { useSandStyle } from '../hooks/useSandStyle'
import { getPatternIndex, loadPatternIndex, subscribeThumbnails, thumbnailKey } from '../pattern/thumbnails'
import type { ThrIndexedPoints, ThrPolarPoint } from '../pattern/thrPreview'
import { pointIndexForProgress, statusIndexOffset } from '../pattern/thrPreview'
import {
  ballPixelRadius,
  createSandField,
  drawPositionDebug,
  drawSteelBall,
  fieldResolution,
  livePlowRadius,
  paintSandBed,
  plowFraction,
  relaxSandField,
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
  /** Ungeglätteter Fortschritt aus /sand_status (nur für die Positionskorrektur). */
  rawProgress?: number | null
  /** Gemeldete und abgeleitete Kugelposition zum Kalibrieren anzeigen. */
  debug?: boolean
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
  rawProgress = null,
  debug = false,
}: SandBedProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rafRef = useRef<number | null>(null)

  /** Hohenfeld und die kleine Canvas, in der es als Bild liegt. */
  const fieldRef = useRef<SandField | null>(null)
  const gridRef = useRef<HTMLCanvasElement | null>(null)
  /** Wiederverwendeter RGBA-Puffer fuer `renderSandField`. */
  const pixelsRef = useRef<Uint8ClampedArray | null>(null)
  /** Wiederverwendetes ImageData: im hohen Modus waere ein Neues pro Frame 4 MB Muell. */
  const imageRef = useRef<ImageData | null>(null)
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
  /** Datei zum Zeitpunkt des letzten Laufstatus-Wechsels. */
  const runFileRef = useRef<string | null>(filename ?? null)
  /** Letzter gemeldeter Fortschritt, solange eine Datei läuft. */
  const lastProgressRef = useRef<number | null>(null)
  /**
   * Weicher Versatz zwischen der gemeldeten Kugelposition und dem
   * byte-basierten Fortschritt. Nur dieser Wert wird korrigiert - die Kugel
   * selbst sitzt immer am Ende der gepfluegten Spur.
   */
  const statusOffsetRef = useRef(0)
  /** θ/ρ-Meldung, zu der der aktuelle Versatz berechnet wurde. */
  const statusKeyRef = useRef<string | null>(null)
  /** Schluessel der Musterdatei, deren Punkte gerade im State liegen. */
  const loadedKeyRef = useRef<string | null>(null)
  /** Optik, zu der das aktuelle Hohenfeld gehoert. */
  const sandStyle = useSandStyle()
  const sandStyleRef = useRef(sandStyle)

  const [size, setSize] = useState(0)
  /** Musterdatei mit Byte-Offsets; daraus leiten sich die Punkte ab. */
  const [patternIndex, setPatternIndex] = useState<ThrIndexedPoints | null>(null)
  const points = patternIndex?.points ?? []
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
    if (filename) {
      // Neue Datei (oder eine andere Quelle wie ein Clear-Lauf): die alte
      // Einfrierung ist hinfällig.
      setDisplayFile(filename)
      setFinishedProgress(null)
      return
    }
    if (!displayFile) return

    // Zwischen zwei Playlist-Einträgen meldet die Firmware kurz keine Datei.
    // Würden wir sofort umschalten, verschwände das Muster für einen Moment.
    // Erst nach einer kurzen Gnadenfrist den letzten Stand einfrieren; kommt
    // vorher ein neuer Dateiname, wird der Timer von diesem Effekt entfernt.
    const timer = window.setTimeout(() => {
      setFinishedProgress((current) => {
        if (current !== null) return current
        const last = Math.max(lastProgressRef.current ?? 0, shownRef.current)
        return last >= 0.98 ? 1 : clamp01(last)
      })
    }, 700)
    return () => window.clearTimeout(timer)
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
    statusOffsetRef.current = 0
    statusKeyRef.current = null

    // Eine Playlist oder ein Clear-Muster hat keine `.thr`-Datei.
    if (!client || !displayFile || !/\.thr$/i.test(displayFile)) {
      loadedKeyRef.current = null
      setPatternIndex(null)
      return
    }

    const key = thumbnailKey(displayFile)
    // Die alte Punktliste stehen lassen, bis die neue Datei da ist. Frueher
    // wurde hier sofort `null` gesetzt: das Sandbett wurde kurz leer und das
    // Muster schien zu verschwinden, bis der SD-Abruf zuruck war.
    if (loadedKeyRef.current === key) return

    let cancelled = false
    void loadPatternIndex(client, displayFile)
      .then((loaded) => {
        if (cancelled) return
        loadedKeyRef.current = key
        setPatternIndex(loaded)
      })
      .catch(() => {
        // Datei fehlt oder ist unlesbar: Ersatzspur aus dem Status zeigen.
        if (cancelled) return
        loadedKeyRef.current = null
        setPatternIndex(null)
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
      const cached = getPatternIndex(key)
      if (!cached) return
      setPatternIndex((current) => {
        if (current === cached) return current
        loadedKeyRef.current = key
        return cached
      })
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

    // Hohenfeld-Aufloesung folgt der Canvas-Groesse. Der Qualitaets-Schalter
    // in der Sand-Optik erlaubt bewusst die gleiche Ueberabtastung wie in der
    // statischen Vorschau (mit entsprechend hoeherem Frame-Aufwand).
    const highQuality = sandStyle.highResolution
    const n = fieldResolution(pixel, highQuality)
    let field = fieldRef.current
    let reset = false
    // Ein Regler wurde bewegt: die bisherige Furche gehoert zur alten Optik
    // und wird mit den neuen Werten neu gezeichnet. Das Feld wird dabei neu
    // angelegt, damit auch das Korn die geaenderte Staerke bekommt (ein
    // vorhandenes Feld traegt das Korn noch aus dem alten Stil).
    const styleChanged = sandStyleRef.current !== sandStyle
    if (styleChanged) {
      sandStyleRef.current = sandStyle
      reset = true
    }
    if (!field || field.n !== n || styleChanged) {
      field = createSandField(n)
      fieldRef.current = field
      const grid = document.createElement('canvas')
      grid.width = n
      grid.height = n
      gridRef.current = grid
      pixelsRef.current = null
      imageRef.current = null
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
    // Pausen halten `running` auf true, deshalb taugt der Wechsel false -> true
    // als Marker - aber nur zusammen mit einem Start nahe 0 oder neuer Datei.
    // Ein einzelner ausgebliebener Statuspoll darf das Relief nicht leeren:
    // nur ein Start nahe 0 oder mit neuer Datei ist ein echter Neustart.
    const restarted =
      running && !runRef.current && (target <= 0.02 || displayFile !== runFileRef.current)
    runRef.current = running
    runFileRef.current = displayFile
    if (restarted || isProgressRestart(shownRef.current, target)) {
      shownRef.current = target
      reset = true
    }

    if (reset) {
      resetSandField(field)
      plowedRef.current = 0
      statusOffsetRef.current = 0
      statusKeyRef.current = null
      // Nach einem Neuaufbau sofort den aktuellen Tischzustand zeigen, statt
      // die ganze Spur noch einmal vorzufuehren.
      if (mode === 'points') shownRef.current = target
      dirtyRef.current = true
    }

    const grid = gridRef.current
    if (!grid) return
    const gridCtx = grid.getContext('2d')
    if (!gridCtx) return

    const statusTheta = typeof theta === 'number' && Number.isFinite(theta) ? theta : null
    const statusRho = typeof rho === 'number' && Number.isFinite(rho) ? rho : null
    const statusPoint =
      statusTheta !== null && statusRho !== null
        ? { theta: statusTheta, rho: statusRho }
        : null

    // θ/ρ nur bei einer echten neuen Statusmeldung auswerten. `progress`
    // aktualisiert sich zehnmal pro Sekunde, θ/ρ dagegen nur mit dem Poll;
    // sonst wuerde der gleiche Winkel gegen einen weitergewanderten Hint
    // verglichen und der Versatz staendig nach hinten korrigiert.
    const canCorrectStatus =
      mode === 'points' &&
      patternIndex !== null &&
      points.length > 1 &&
      Boolean(filename) &&
      /\.thr$/i.test(filename ?? '') &&
      typeof rawProgress === 'number' &&
      rawProgress >= 0 &&
      finishedProgress === null &&
      statusPoint !== null
    if (canCorrectStatus && statusPoint) {
      const key = `${displayFile ?? ''}|${statusPoint.theta}|${statusPoint.rho}`
      if (statusKeyRef.current !== key) {
        statusKeyRef.current = key
        // Der Hint nimmt den *rohen* Fortschritt dieser Meldung. Zwischen den
        // Meldungen wandert die Kugel dann mit dem geglaetteten Fortschritt
        // weiter, statt auf der alten θ/ρ-Position zu stehen zu bleiben.
        const hintSource =
          typeof rawProgress === 'number' && Number.isFinite(rawProgress) && rawProgress >= 0
            ? rawProgress
            : target
        const hint = pointIndexForProgress(patternIndex, clamp01(hintSource))
        statusOffsetRef.current = statusIndexOffset(
          points,
          statusPoint.theta,
          statusPoint.rho,
          hint,
          statusOffsetRef.current,
        )
      }
    } else {
      statusKeyRef.current = null
    }

    /** Ein Bild zeichnen: Relief aktualisieren, Sand und Kugel malen. */
    const draw = () => {
      const lastIndex = active.length - 1
      // Fortschritt ist byte-basiert: über die Offset-Tabelle in einen
      // Punktindex umrechnen statt 0..1 mit der Punktzahl zu multiplizieren.
      const progressIndex =
        mode === 'points' && patternIndex && lastIndex > 0
          ? pointIndexForProgress(patternIndex, shownRef.current)
          : Math.max(0, lastIndex)

      // Kugel und Furche teilen sich eine Position. Die gemeldete θ/ρ-Position
      // korrigiert nur weich den Versatz zum Byte-Fortschritt; sie zieht die
      // Kugel nicht mehr aus der bereits gepfluegten Spur heraus.
      const correctedIndex =
        mode === 'points' ? progressIndex + statusOffsetRef.current : progressIndex
      const targetIndex = Math.max(
        plowedRef.current,
        Math.max(0, Math.min(lastIndex, correctedIndex)),
      )

      // Spur bis zur aktuellen Kugelposition pfluegen.
      if (active.length > 0 && targetIndex > plowedRef.current + 0.0001) {
        plowFraction(field, active, plowedRef.current, targetIndex, livePlowRadius(n, highQuality))
        plowedRef.current = targetIndex
        dirtyRef.current = true
      }

      if (dirtyRef.current) {
        const buffer = renderSandField(field, pixelsRef.current ?? undefined)
        pixelsRef.current = buffer
        // ImageData kopiert den Puffer; so bleibt der Typ eindeutig (TS 7).
        // Das ImageData selbst wird wiederverwendet und nur bei neuer
        // Feldgroesse ersetzt - sonst entstuende pro Frame ein 4-MB-Objekt.
        let image = imageRef.current
        if (!image || image.width !== n || image.height !== n) {
          image = new ImageData(n, n)
          imageRef.current = image
        }
        image.data.set(buffer)
        gridCtx.putImageData(image, 0, 0)
        dirtyRef.current = false
      }

      paintSandBed(ctx, grid, pixel)

      // Die Kugel sitzt am Ende der gerade gezeichneten Spur - nicht an der
      // rohen θ/ρ-Meldung. Nur so koennen beide nicht auseinanderlaufen.
      const derivedPoint =
        mode === 'points' && points.length > 0
          ? thrPointAt(points, plowedRef.current)
          : active.length > 0
            ? active[active.length - 1]
            : null
      const derived = derivedPoint ? sandPoint(derivedPoint.theta, derivedPoint.rho) : null
      const reported = statusPoint ? sandPoint(statusPoint.theta, statusPoint.rho) : null

      if (derived) {
        drawSteelBall(ctx, derived.x * pixel, derived.y * pixel, ballPixelRadius(pixel))
      }
      if (debug) drawPositionDebug(ctx, pixel, reported, derived)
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

      // Optionales Verblassen alter Furchen (Standard 0 = Furche bleibt).
      if (relaxSandField(field, delta)) dirtyRef.current = true

      const difference = target - shownRef.current
      if (difference <= 0) {
        // Bei eingeschalteter Rückfederung weiterzeichnen, bis das Feld wieder
        // eben ist - sonst die Animation beenden.
        if (sandStyle.relaxation > 0 && dirtyRef.current) {
          draw()
          rafRef.current = requestAnimationFrame(frame)
        } else {
          rafRef.current = null
        }
        return
      }
      if (difference < 0.0005) {
        shownRef.current = target
      } else {
        // Exponentielles Nachziehen nur fuer den Sandfortschritt; die Zeit-
        // konstante ist ein Stilwert. `useSmoothProgress` glättet den Status
        // schon, eine zweite lange Glättung zöge die Spur hinterher.
        shownRef.current += difference * (1 - Math.exp(-delta / sandStyle.followTau))
      }

      draw()

      if (shownRef.current < target) {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        rafRef.current = null
      }
    }

    draw()
    if (!held && ((mode === 'points' && shownRef.current < target) || sandStyle.relaxation > 0)) {
      rafRef.current = requestAnimationFrame(frame)
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [size, points, patternIndex, progress, rawProgress, finishedProgress, filename, displayFile, trail, theta, rho, running, held, sandStyle, debug])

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
