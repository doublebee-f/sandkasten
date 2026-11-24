// Kleines, einheitliches Plus-Symbol für die Hinzufügen-Knöpfe.
//
// Eigenentwicklung (keine Portierung): Die Knöpfe in Musterbibliothek,
// Playlist-Verwaltung und Musterstudio sollen gleich aussehen. Ein SVG statt
// des Textzeichens "+" ergibt eine gleichmäßige Strichstärke auf allen
// Geräten und bleibt bei jeder Skalierung scharf.

export function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  )
}
