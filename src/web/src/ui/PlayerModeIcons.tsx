// Kleine Symbole für Shuffle und Wiederholung im Player.
//
// Eigenentwicklung (einfache SVG-Pfade im Stil der vorhandenen Player-Icons).

import type { RepeatMode } from './playerModes'

export function ShuffleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 6h3.5c2 0 3 2 5 6s3 6 5 6H21" strokeLinecap="round" />
      <path d="M18 3l3 3-3 3M18 15l3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 18h3.5c1.4 0 2.4-1 3.3-2.4M14 8.4c.9-1.4 1.9-2.4 3.2-2.4H21" strokeLinecap="round" />
    </svg>
  )
}

export function RepeatIcon({ mode }: { mode: RepeatMode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path
        d="M4 9V7a3 3 0 0 1 3-3h10l-2.5-2.5M20 15v2a3 3 0 0 1-3 3H7l2.5 2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M17 4l3 3-3 3M7 20l-3-3 3-3" strokeLinecap="round" strokeLinejoin="round" />
      {mode === 'one' && (
        <text x="12" y="16" textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor" stroke="none">
          1
        </text>
      )}
    </svg>
  )
}
