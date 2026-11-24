// Kurze Begrüßungs-Visualisierung beim Start der Web-App.
//
// Eigenentwicklung (keine Portierung): Die Kugel zieht einmalig eine Spirale
// in ein dunkles Sandbett, danach blendet das Overlay in die Steuerung über.
// Absichtlich ohne Bibliothek und ohne Netzwerkzugriff - die Animation
// funktioniert auch im Hotspot, bevor das Board erreichbar ist. Die Pfade
// werden lokal berechnet, damit die Form ohne Bilddatei auskommt.

import { useEffect, useMemo, useState } from 'react'

/** Dauer der Zeichen-Animation und des anschließenden Ausblendens in ms. */
const DRAW_MS = 1600
const FADE_MS = 320

/**
 * Archimedische Spirale im 100x100-Bett (theta = 0 zeigt nach oben).
 *
 * Die Länge wird gleich mitgerechnet: `stroke-dasharray`/`dashoffset`
 * brauchen sie, damit die Spur wie von einer Kugel gezeichnet wächst.
 */
function buildSpiral(): { d: string; length: number } {
  const steps = 240
  const turns = 3
  const points: Array<{ x: number; y: number }> = []

  for (let index = 0; index <= steps; index++) {
    const fraction = index / steps
    const theta = fraction * turns * Math.PI * 2
    const rho = 3 + fraction * 41
    points.push({
      x: 50 + rho * Math.sin(theta),
      y: 50 - rho * Math.cos(theta),
    })
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  let length = 0
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1]
    const current = points[index]
    d += ` L ${current.x.toFixed(2)} ${current.y.toFixed(2)}`
    length += Math.hypot(current.x - previous.x, current.y - previous.y)
  }
  return { d, length: Math.ceil(length) }
}

/**
 * Start-Overlay. Wird bei jedem Laden der Seite gezeigt; bei reduzierter
 * Bewegung (Barrierefreiheit) sofort ausgeblendet.
 */
export function StartIntro() {
  const spiral = useMemo(buildSpiral, [])
  const [leaving, setLeaving] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDone(true)
      return
    }
    const fadeTimer = window.setTimeout(() => setLeaving(true), DRAW_MS)
    const doneTimer = window.setTimeout(() => setDone(true), DRAW_MS + FADE_MS)
    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(doneTimer)
    }
  }, [])

  if (done) return null

  return (
    <div
      className={leaving ? 'start-intro start-intro--leave' : 'start-intro'}
      role="status"
      aria-label="Sandtisch startet"
    >
      <svg className="start-intro__art" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <radialGradient id="intro-sand" cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#3f3f46" />
            <stop offset="100%" stopColor="#18181b" />
          </radialGradient>
          <radialGradient id="intro-ball" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="60%" stopColor="#d4d4d8" />
            <stop offset="100%" stopColor="#52525b" />
          </radialGradient>
        </defs>

        <circle cx="50" cy="50" r="46" fill="#1a1a1a" />
        <circle cx="50" cy="50" r="44" fill="url(#intro-sand)" stroke="#52525b" strokeWidth="0.5" />

        <path
          id="intro-spiral"
          d={spiral.d}
          fill="none"
          stroke="rgba(255, 255, 255, 0.72)"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeDasharray={spiral.length}
          strokeDashoffset={spiral.length}
        >
          <animate
            attributeName="stroke-dashoffset"
            from={spiral.length}
            to="0"
            dur="1.6s"
            fill="freeze"
          />
        </path>

        <circle r="2" fill="url(#intro-ball)">
          <animateMotion dur="1.6s" fill="freeze" rotate="auto">
            <mpath href="#intro-spiral" xlinkHref="#intro-spiral" />
          </animateMotion>
        </circle>
      </svg>

      <div className="start-intro__label">
        <strong>Sandtisch</strong>
        <span>Polar Sandbox</span>
      </div>
    </div>
  )
}
