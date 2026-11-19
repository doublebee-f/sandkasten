// Mini-Vorschau eines Musters als runde Sandbett-Kachel.
//
// Quelle der Bildidee: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/SandBed.svelte
//         (rundes Sandbett als Mustervorschau - hier in Miniatur, damit
//          Muster in der Liste unterscheidbar sind)
// Uebernommen: die runde Form und die Polar-Rechnung der App
// (theta = 0 zeigt nach oben).
// Angepasst: React; bevorzugt wird das fertige Vorschaubild von der
// SD-Karte (`/patterns/cached_images/...png`, siehe `previewImage.ts`).
// Fehlt es (z. B. bei Mustern von einer alten Karte), wird die `.thr` geholt
// und mit demselben Relief-Renderer wie das grosse Sandbett gezeichnet.
// So bleibt die Liste schnell und funktioniert trotzdem ohne Vorschaubild.

import { useEffect, useRef, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import {
  getPatternPoints,
  getPreviewImage,
  loadPatternPoints,
  loadPreviewImage,
  subscribeThumbnails,
  thumbnailKey,
} from '../pattern/thumbnails'
import type { ThrPolarPoint } from '../pattern/thrPreview'
import { SandPreview } from './SandPreview'
import { useInView } from './useInView'

interface PatternThumbProps {
  client: TableClient
  /** Pfad des Musters: "star.thr", "/patterns/star.thr" oder "/sd/patterns/star.thr". */
  path: string
  /** Bildbeschriftung fuer Screenreader. */
  label?: string
  /** Kantenlaenge in CSS-Pixeln; ohne Wert bestimmt CSS die Groesse. */
  size?: number
  /** Zusaetzliche Klasse, z. B. fuer die grosse Player-Kachel. */
  className?: string
}

export function PatternThumb({ client, path, label, size, className }: PatternThumbProps) {
  const key = thumbnailKey(path)
  const [ref, visible] = useInView<HTMLDivElement>()
  const [points, setPoints] = useState<ThrPolarPoint[] | undefined>(() => getPatternPoints(key))
  /** Object-URL des SD-Vorschaubilds; undefined = noch nicht geprueft. */
  const [image, setImage] = useState<string | undefined>(() => getPreviewImage(key))
  /** true, sobald die SD-Karte geantwortet hat (Bild oder "kein Bild"). */
  const [imageChecked, setImageChecked] = useState(() => Boolean(getPreviewImage(key)))
  const [failed, setFailed] = useState(false)
  /** Letzter bekannter Bildstand fuer Cache-Meldungen (ohne Render-Effekt). */
  const imageRef = useRef<string | undefined>(image)

  useEffect(() => {
    imageRef.current = image
  }, [image])

  // Anderer Pfad (z. B. nach dem Umsortieren): Cache erneut pruefen.
  useEffect(() => {
    const cachedImage = getPreviewImage(key)
    imageRef.current = cachedImage
    setImage(cachedImage)
    setImageChecked(Boolean(cachedImage))
    setPoints(getPatternPoints(key))
    setFailed(false)
  }, [key])

  // Cache-Aenderungen uebernehmen: nach einem erneuten Upload derselben Datei
  // bleiben Pfad und Bildstand sonst auf dem alten Wert stehen.
  useEffect(() => {
    return subscribeThumbnails(() => {
      const nextImage = getPreviewImage(key)
      if (nextImage) {
        imageRef.current = nextImage
        setImage(nextImage)
        setImageChecked(true)
      } else if (imageRef.current) {
        // Bild wurde verworfen (z. B. vor einem neuen Upload).
        imageRef.current = undefined
        setImage(undefined)
        setImageChecked(false)
      }

      const nextPoints = getPatternPoints(key)
      if (nextPoints) setPoints(nextPoints)
    })
  }, [key])

  // Vorschaubild von der SD-Karte holen, sobald die Kachel sichtbar ist.
  useEffect(() => {
    if (!visible || imageChecked) return
    let cancelled = false

    void loadPreviewImage(client, key)
      .then((url) => {
        if (cancelled) return
        imageRef.current = url ?? undefined
        setImage(url ?? undefined)
        setImageChecked(true)
      })
      .catch(() => {
        // Kein Bild erreichbar: die `.thr`-Punkte sind der Fallback.
        if (cancelled) return
        imageRef.current = undefined
        setImage(undefined)
        setImageChecked(true)
      })

    return () => {
      cancelled = true
    }
  }, [client, key, imageChecked, visible])

  // Ohne Bild: Datei holen und das Relief aus den echten Punkten zeichnen.
  useEffect(() => {
    if (!visible || !imageChecked || image || points || failed) return
    let cancelled = false

    void loadPatternPoints(client, key)
      .then((loaded) => {
        if (!cancelled) setPoints(loaded)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [client, key, image, imageChecked, points, failed, visible])

  const loading = !imageChecked || Boolean(!image && !points && !failed)

  return (
    <div
      ref={ref}
      className={className ? `thumb ${className}` : 'thumb'}
      style={size === undefined ? undefined : { width: size, height: size }}
      aria-hidden={label ? undefined : true}
    >
      {image ? (
        <img className="thumb__image" src={image} alt={label ?? ''} draggable={false} />
      ) : (
        <SandPreview points={points ?? []} label={label} />
      )}
      {loading && <span className="thumb__spinner" aria-hidden="true" />}
      {failed && !image && <span className="thumb__fallback" aria-hidden="true">?</span>}
    </div>
  )
}
