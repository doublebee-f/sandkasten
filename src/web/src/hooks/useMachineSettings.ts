// React-Zugriff auf die zentralen Maschineneinstellungen.
//
// Eigenentwicklung (keine Portierung). Der Hook abonniert den gemeinsamen
// Store, damit Studio, Muster-Kachel und Einstellungen denselben Tischradius
// sehen - auch wenn die Werte in einem anderen Tab geändert wurden.

import { useEffect, useState } from 'react'
import { getMachineSettings, subscribeMachineSettings } from '../machineSettings'
import type { MachineSettings } from '../pattern/studio/types'

export function useMachineSettings(): MachineSettings {
  const [machine, setMachine] = useState(getMachineSettings)

  useEffect(() => subscribeMachineSettings(() => setMachine(getMachineSettings())), [])

  return machine
}
