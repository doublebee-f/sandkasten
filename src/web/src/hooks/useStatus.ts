// Status-Polling gegen den Tisch.
//
// Die Firmware ist bewusst stateless-HTTP (keine WebSockets, siehe
// docs/PROJEKT.md 2.1) und meldet ihre Last ueber `heap_largest`. Deshalb:
//  - ~1 Hz im Normalfall (PROJEKT.md 2.4),
//  - langsamer, wenn der Heap knapp wird,
//  - deutlich langsamer nach Fehlern (Board weg / 503 busy).

import { useCallback, useEffect, useRef, useState } from 'react'
import { TableClient, TableError } from '../api/TableClient'
import type { SandStatus } from '../api/types'

const POLL_MS = 1000
const POLL_LOW_HEAP_MS = 3000
const POLL_BUSY_MS = 8000
const POLL_ERROR_MS = 5000

/** Unter diesem groessten freien Block wird zurueckhaltender gepollt. */
const LOW_HEAP_THRESHOLD = 20_000

export interface StatusPolling {
  status: SandStatus | null
  error: string | null
  lastUpdated: number | null
  /** Sofort neu abfragen (z. B. nach Upload/Start). */
  refresh: () => void
}

export function useStatus(client: TableClient): StatusPolling {
  const [status, setStatus] = useState<SandStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const [nonce, setNonce] = useState(0)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const refresh = useCallback(() => {
    setNonce((value) => value + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let controller: AbortController | undefined

    // Demo-Betrieb (z. B. GitHub Pages): kein Netzwerk-Polling, aber ein
    // lokaler Takt, damit Kugel, Fortschritt und Playlist animiert bleiben.
    if (client.demo) {
      const tick = () => {
        void client
          .status()
          .then((next) => {
            if (cancelled) return
            setStatus(next)
            setError(null)
            setLastUpdated(Date.now())
          })
          .catch((err) => {
            if (!cancelled) setError(err instanceof Error ? err.message : String(err))
          })
      }
      tick()
      const interval = setInterval(tick, 250)
      return () => {
        cancelled = true
        clearInterval(interval)
      }
    }

    async function poll() {
      controller = new AbortController()
      try {
        const next = await client.status(controller.signal)
        if (cancelled) return

        setStatus(next)
        setError(null)
        setLastUpdated(Date.now())

        const interval = next.heap_largest < LOW_HEAP_THRESHOLD ? POLL_LOW_HEAP_MS : POLL_MS
        timer = setTimeout(poll, interval)
      } catch (err) {
        if (cancelled) return

        setError(err instanceof Error ? err.message : String(err))
        // Ein "busy: low memory" ist kein Verbindungsfehler: laenger warten.
        const busy = err instanceof TableError && err.isBusy
        timer = setTimeout(poll, busy ? POLL_BUSY_MS : POLL_ERROR_MS)
      }
    }

    void poll()

    return () => {
      cancelled = true
      controller?.abort()
      if (timer) clearTimeout(timer)
    }
  }, [client, nonce])

  return { status, error, lastUpdated, refresh }
}
