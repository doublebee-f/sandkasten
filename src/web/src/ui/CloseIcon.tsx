// Einheitliches Schliessen-Symbol für die grossen Dialoge.
//
// Eigenentwicklung (keine Portierung): Der LED-Editor nutzte zuvor ein
// inline-SVG, die Bibliotheks- und Playlist-Dialoge das Textzeichen "✕".
// Eine gemeinsame Komponente sorgt für dieselbe Strichstärke in allen
// Kopfzeilen und vermeidet drei kopierte SVG-Blöcke.

export function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  )
}
