// Kleiner Helfer: meldet, sobald ein Element sichtbar wird.
//
// Zweck: Die Mini-Vorschauen der Muster sollen erst dann vom Tisch geholt
// werden, wenn sie wirklich zu sehen sind. Der ESP32 ist langsam - ein
// Musterkatalog mit 100 Dateien darf beim Scrollen nicht 100 Anfragen
// ausloesen.

import { useEffect, useRef, useState } from 'react'

export function useInView<T extends HTMLElement>(
  rootMargin = '240px',
): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element || visible) return
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [rootMargin, visible])

  return [ref, visible]
}
