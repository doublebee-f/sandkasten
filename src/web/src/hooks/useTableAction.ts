// Kleiner Helfer für Tisch-Aktionen (Homing, Pause, Stop, ...).
//
// Jede Aktion bekommt ein Label, zeigt waehrenddessen einen Busy-Zustand und
// schreibt danach eine kurze Erfolgs- oder Fehlermeldung. So muessen die
// einzelnen Panels diese Logik nicht mehrfach implementieren.

import { useCallback, useState } from 'react'

export interface TableAction {
  /** Label der gerade laufenden Aktion oder null. */
  busy: string | null
  /** Letzte Meldung (Erfolg oder Fehler). */
  message: string | null
  /** Aktion ausfuehren, Meldung setzen und danach den Status neu pollen. */
  run: (label: string, action: () => Promise<unknown>) => Promise<void>
  /** Meldung von aussen setzen (z. B. fuer Hinweise ohne Tisch-Aktion). */
  setMessage: (message: string | null) => void
}

export function useTableAction(refresh?: () => void): TableAction {
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const run = useCallback(
    async (label: string, action: () => Promise<unknown>) => {
      setBusy(label)
      setMessage(null)
      try {
        await action()
        setMessage(`${label}: ok`)
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        setMessage(`${label}: ${detail}`)
      } finally {
        setBusy(null)
        refresh?.()
      }
    },
    [refresh],
  )

  return { busy, message, run, setMessage }
}
