// Umsortieren per Ziehen (Drag & Drop) fuer Touch und Maus.
//
// Warum eigenstaendig: Die HTML5-Drag-and-Drop-API funktioniert auf
// Touchgeraeten nicht zuverlaessig. Hier wird stattdessen mit Pointer-
// Events gearbeitet (Pointer Events decken Maus, Finger und Stift ab),
// inklusive `setPointerCapture`, damit der Zug auch dann weiterlaeuft, wenn
// der Finger ueber das Element hinausschiebt.
//
// Eigenentwicklung (keine Portierung); die Bedienidee stammt aus der
// Playlist-Oberflaege des Original-Prototyps
// (original-source/myversion_app_firmware/.../PlaylistView.svelte) und der
// gewohnten Reihenfolge-Logik von Streaming-Apps.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

interface RowRect {
  top: number
  height: number
}

export interface DragState {
  /** Index des gezogenen Eintrags. */
  index: number
  /** Weg des Zeigers seit dem Start (px). */
  dy: number
  /** Index, an den der Eintrag fallen wuerde. */
  target: number
  /** Gemessene Zeilen (fuer die Versatzberechnung). */
  rows: RowRect[]
  /** Abstand zwischen zwei Zeilen. */
  gap: number
}

export interface DragReorder {
  /** Ref fuer die Liste (muss auf den Container zeigen). */
  listRef: React.RefObject<HTMLUListElement | null>
  /** Aktueller Zugzustand oder null. */
  drag: DragState | null
  /** Zug starten (am Griff). */
  beginDrag: (index: number, event: ReactPointerEvent<HTMLElement>) => void
  /** Versatz einer Zeile waehrend des Zuges (px). */
  offsetFor: (index: number) => number
}

export function useDragReorder(count: number, onReorder: (from: number, to: number) => void): DragReorder {
  const listRef = useRef<HTMLUListElement | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const startY = useRef(0)
  const cleanupRef = useRef<(() => void) | null>(null)

  const setDragState = useCallback((next: DragState | null) => {
    dragRef.current = next
    setDrag(next)
  }, [])

  const beginDrag = useCallback(
    (index: number, event: ReactPointerEvent<HTMLElement>) => {
      if (count < 2) return
      event.preventDefault()
      event.stopPropagation()

      const container = listRef.current
      if (!container) return
      const elements = Array.from(container.querySelectorAll<HTMLElement>('[data-drag-row]'))
      if (elements.length !== count) return

      const rows = elements.map((element) => {
        const rect = element.getBoundingClientRect()
        return { top: rect.top, height: rect.height }
      })
      const gap = rows.length > 1 ? Math.max(0, rows[1].top - (rows[0].top + rows[0].height)) : 0

      startY.current = event.clientY
      setDragState({ index, dy: 0, target: index, rows, gap })

      const move = (moveEvent: PointerEvent) => {
        const current = dragRef.current
        if (!current) return
        const dy = moveEvent.clientY - startY.current

        // Mitte des gezogenen Eintrags bestimmen.
        const center = current.rows[current.index].top + current.rows[current.index].height / 2 + dy

        // Zielindex: wie viele der uebrigen Zeilen liegen ueber der Mitte?
        let target = 0
        for (let row = 0; row < current.rows.length; row++) {
          if (row === current.index) continue
          const rect = current.rows[row]
          if (rect.top + rect.height / 2 < center) target += 1
        }

        setDragState({ ...current, dy, target })
      }

      const end = () => {
        const current = dragRef.current
        setDragState(null)
        if (current && current.target !== current.index) {
          onReorder(current.index, current.target)
        }
      }

      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', end)
      window.addEventListener('pointercancel', end)

      cleanupRef.current = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', end)
        window.removeEventListener('pointercancel', end)
      }
    },
    [count, onReorder, setDragState],
  )

  // Aufraeumen, falls die Komponente waehrend eines Zuges verschwindet.
  useEffect(() => {
    return () => {
      cleanupRef.current?.()
      cleanupRef.current = null
    }
  }, [])

  const offsetFor = useCallback(
    (index: number): number => {
      if (!drag || index === drag.index) return 0
      const moved = drag.rows[drag.index].height + drag.gap
      if (drag.index < drag.target && index > drag.index && index <= drag.target) return -moved
      if (drag.index > drag.target && index >= drag.target && index < drag.index) return moved
      return 0
    },
    [drag],
  )

  return { listRef, drag, beginDrag, offsetFor }
}
