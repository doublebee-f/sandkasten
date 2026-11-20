// Weicher Fortschrittsbalken.
//
// Warum: Die Firmware meldet den Fortschritt ueber `/sand_status`, die App
// pollt mit ~1 Hz (docs/PROJEKT.md 2.4). Ein Balken, der nur diese Werte
// anzeigt, springt im Sekundentakt - das sieht hakelig aus. Wir rechnen
// deshalb zwischen zwei Abfragen hoch und zeichnen den Balken weich.
//
// Eigenentwicklung (keine Portierung).

import { useEffect, useRef, useState } from 'react'
import type { SandStatus } from '../api/types'

interface Sample {
  /** Fortschritt 0..1 (negativ = Clear-Muster). */
  progress: number
  /** Laufzeit in Sekunden. */
  elapsed: number
  /** Zeitpunkt der Abfrage (ms). */
  at: number
  /** Datei, damit ein Musterwechsel die Glättung zurücksetzt. */
  file: string
  /** true während eines Feed-Holds (Pause). */
  held: boolean
}

/** Wie oft der Balken neu gezeichnet wird (ms). */
const TICK_MS = 100

/**
 * Fortschritt in Prozent (0..100), zwischen den Abfragen hochgerechnet.
 *
 * @param status letzter Status vom Tisch
 */
export function useSmoothProgress(status: SandStatus | null): number {
  const [value, setValue] = useState(0)
  const sample = useRef<Sample | null>(null)
  const rate = useRef(0)

  // Neuer Status: Rate aus den letzten beiden Werten bestimmen.
  useEffect(() => {
    if (!status) {
      sample.current = null
      rate.current = 0
      setValue(0)
      return
    }

    const now = Date.now()
    const file = status.file ?? ''
    const previous = sample.current
    // Kein Muster mehr gemeldet (z. B. direkt nach Abschluss): sofort "Kein
    // Muster"/0 % zeigen statt den geglaetteten Endwert stehen zu lassen.
    if (!file && !status.running) {
      sample.current = null
      rate.current = 0
      setValue(0)
      return
    }
    // Pause: Firmware meldet "Hold:0"/"Hold:1", der Client normalisiert auf
    // "Hold". Waehrenddessen darf der Balken nicht weiterlaufen.
    const held = status.state === 'Hold'

    if (
      !held &&
      previous &&
      !previous.held &&
      previous.file === file &&
      status.progress >= 0 &&
      previous.progress >= 0 &&
      status.elapsed > previous.elapsed
    ) {
      const deltaProgress = status.progress - previous.progress
      const deltaElapsed = status.elapsed - previous.elapsed
      if (deltaProgress >= 0) rate.current = deltaProgress / deltaElapsed
    } else {
      // Neues Muster, Pause, Clear-Muster oder stehengebliebene Zeit: neu beginnen.
      rate.current = 0
    }

    sample.current = { progress: status.progress, elapsed: status.elapsed, at: now, file, held }
    setValue(status.progress)
  }, [status])

  // Zwischen den Abfragen hochrechnen.
  const running = Boolean(status?.running)
  const held = status?.state === 'Hold'
  const file = status?.file ?? ''
  useEffect(() => {
    if (!running || held) return
    const timer = setInterval(() => {
      const current = sample.current
      if (!current || rate.current <= 0 || current.progress < 0) return
      const ahead = (Date.now() - current.at) / 1000
      const next = Math.min(1, current.progress + rate.current * ahead)
      setValue(next)
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [running, held, file])

  if (!status || status.progress < 0) return 0
  return Math.max(0, Math.min(1, value)) * 100
}
