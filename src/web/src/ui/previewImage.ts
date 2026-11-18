// Vorschaubild (PNG) fuer die SD-Karte.
//
// Zweck: Beim Hochladen eines Musters legt die App neben der `.thr`-Datei
// auch ein fertiges Vorschaubild ab. Damit muss der ESP32 spaeter nicht fuer
// jede Kachel eine moeglicherweise mehrere Megabyte grosse `.thr` ausliefern;
// die Musterliste laedt nur noch das kleine Bild.
//
// Quelle der Ablage und Groesse:
//   original-source/dune-weaver/modules/core/cache_manager.py
//     (`CACHE_DIR = <patterns>/cached_images`, Unterordner wie die Muster,
//      Dateiendung `.webp`)
//   original-source/dune-weaver-firmware/PORTING.md
//     (Vorschauen werden host-seitig mit 512x512 vorgerendert und auf der SD
//      abgelegt; nie auf dem ESP32 zur Anzeigezeit)
// Uebernommen: der Ablageort `/patterns/cached_images/...` mit derselben
// Unterordnerstruktur wie die Muster und die Kantenlaenge 512 px.
// Angepasst: PNG statt WebP, weil der Browser das ohne Zusatzbibliothek aus
// einer Canvas erzeugen kann; gezeichnet wird mit unserem Relief-Renderer
// (`sandRender.ts`, `SF-016`), nicht mit Pillow.

import type { ThrPolarPoint } from '../pattern/thrPreview'
import { paintSandPreview } from './sandRender'

/** Kantenlaenge des gespeicherten Vorschaubilds in Pixeln. */
export const PREVIEW_IMAGE_SIZE = 512

export interface PreviewImageSource {
  /** Polarpunkte aus einer `.thr`-Datei. */
  points?: ThrPolarPoint[]
  /** Kartesische Tischpunkte aus dem Musterstudio (Millimeter). */
  vertices?: ReadonlyArray<{ x: number; y: number }>
  /** Tischradius fuer `vertices` (Millimeter). */
  maxRadius?: number
  /** Kantenlaenge; Standard ist `PREVIEW_IMAGE_SIZE`. */
  size?: number
}

/**
 * Vorschaubild als PNG erzeugen.
 *
 * Es wird bewusst ohne Kugel gezeichnet: Das Bild zeigt das fertige Muster,
 * nicht die aktuelle Werkzeugposition.
 */
export async function createPreviewImage(source: PreviewImageSource): Promise<Blob> {
  const size = Math.max(64, Math.round(source.size ?? PREVIEW_IMAGE_SIZE))
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas fuer das Vorschaubild nicht verfuegbar')

  paintSandPreview(ctx, size, {
    points: source.points,
    vertices: source.vertices,
    maxRadius: source.maxRadius,
    ball: null,
  })

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png')
  })
  if (!blob) throw new Error('Vorschaubild konnte nicht erzeugt werden')
  return blob
}
