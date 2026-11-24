// Symbole für die beiden Kacheln im Muster-Tab.
//
// Eigenentwicklung (keine Portierung): Vorher zeigte die Muster-Kachel eine
// Mini-Vorschau und die Playlist-Kachel ein Textzeichen. Jetzt nutzen beide
// dieselbe Art von SVG-Symbol, damit die Einträge untereinander gleich wirken.

/** Kleine Spirale als Symbol für Muster. */
export function PatternIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path
        d="M12 12c0-2 3-2 3 0 0 3-5 4-6.5 1.5C6.8 10.5 9 6 13 6c5 0 8 4.2 8 8.5C21 19.5 16.5 22 12 22"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Drei Zeilen mit Punkten als Symbol für Playlists. */
export function PlaylistIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M9 6h11M9 12h11M9 18h11" strokeLinecap="round" />
      <circle cx="5" cy="6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="5" cy="18" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  )
}
