// Cache und Ladewarteschlange fuer Muster-Vorschauen.
//
// Zweck: Die Mini-Vorschauen und das grosse Sandbett sollen dieselben Daten
// benutzen, ohne den ESP32 mehrfach zu belasten. Gespeichert werden
//   - die ausgeduennte Polarpunktliste einer `.thr`-Datei samt Byte-Offsets
//     (kein SVG), damit Relief-Rendering und Fortschrittsumrechnung dieselbe
//     Quelle haben, und
//   - das fertige Vorschaubild von der SD-Karte (`cached_images/...png`),
//     sobald es eines gibt.
//
// Das ist eine eigene Erfindung (keine Portierung), gedacht fuer die
// Bedienung am Handy. Die Daten liegen nur im Arbeitsspeicher: Punktlisten
// sind deutlich groesser als frueher die SVG-Pfade und wuerden den
// LocalStorage schnell fuellen. Sichtbare Vorschauen werden einmal pro
// Sitzung geholt und danach sofort aus dem Cache bedient.
//
// Ablage der Bilder auf der SD-Karte: siehe `previewImagePath()` und
// `previewImage.ts` (Vorbild `original-source/dune-weaver/modules/core/
// cache_manager.py`).

import { TableError } from '../api/TableClient'
import type { TableClient } from '../api/TableClient'
import { parseThrIndexed, sampleThrIndexed } from './thrPreview'
import type { ThrIndexedPoints, ThrPolarPoint } from './thrPreview'

/** Hoechstens so viele Punktlisten gleichzeitig behalten. */
const MAX_ENTRIES = 12

/** Hoechstens so viele Vorschaubilder gleichzeitig als Object-URL halten. */
const MAX_IMAGES = 24

/**
 * Laufzeit-Cache fuer Punktlisten samt Byte-Offsets (ohne weiteren SD-Abruf).
 *
 * Die Offsets werden mitgespeichert, weil `/sand_status.progress` byte-basiert
 * ist. Quelle: original-source/dune-weaver-firmware/FluidNC/src/SandStatus.cpp
 * (`executed_percent()`). Wuerden wir nur die Punkte behalten, muesste die
 * Live-Anzeige den Firmware-Fortschritt auf unsere ausgeduennten Array-Indizes
 * umrechnen - bei
 * Kommentarzeilen und unterschiedlich langen Winkelzahlen waere das falsch.
 */
const memory = new Map<string, ThrIndexedPoints>()

/** Fertige Vorschaubilder: Schluessel -> Object-URL. */
const images = new Map<string, string>()

/** Pfade, fuer die die SD-Karte bereits "kein Bild" gemeldet hat. */
const missingImages = new Set<string>()

/** Laufende Bildabrufe, damit dieselbe Datei nicht mehrfach geholt wird. */
const imagePending = new Map<string, Promise<string | null>>()

/**
 * Abonnenten fuer Cache-Aenderungen.
 *
 * Das Sandbett und die Mini-Vorschauen haengen an diesem Signal: Wird
 * dieselbe Datei neu hochgeladen, aendert sich der Dateiname nicht - ohne
 * Meldung wuerde die alte Spur stehen bleiben.
 */
type ThumbnailListener = () => void
const listeners = new Set<ThumbnailListener>()

export function subscribeThumbnails(listener: ThumbnailListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notifyThumbnails(): void {
  for (const listener of listeners) listener()
}

// ---------------------------------------------------------------------------
// Pfade
// ---------------------------------------------------------------------------

/**
 * Schluessel eines Musterpfads normalisieren.
 *
 * Der Katalog liefert Pfade relativ zu `/patterns` ("star.thr"), eine
 * Playlist dagegen absolute Pfade ("/patterns/star.thr"), und
 * `/sand_status` meldet die laufende Datei mit SD-Praefix
 * ("/sd/patterns/star.thr"). Alle drei muessen auf denselben Cache-Eintrag
 * zeigen - sonst holt die Live-Anzeige eine nicht existierende Datei und
 * zeigt hilfsweise die generische Statusspur.
 */
export function thumbnailKey(path: string): string {
  let value = path.trim().replace(/\\/g, '/')
  value = value.replace(/\/{2,}/g, '/').replace(/^\/+/, '')
  value = value.replace(/^sd\//i, '')
  value = value.replace(/^patterns\//i, '')
  return value.replace(/^\/+/, '')
}

/** Vollstaendiger Firmware-Pfad zu einem Muster. */
export function patternFilePath(path: string): string {
  const relative = thumbnailKey(path)
  return `/patterns/${relative}`
}

/**
 * Ablagepfad des Vorschaubilds auf der SD-Karte.
 *
 * `/patterns/custom/star.thr` -> `/patterns/cached_images/custom/star.png`.
 * Die Unterordnerstruktur entspricht der der Muster (wie bei Dune Weaver),
 * damit gleichnamige Muster in verschiedenen Ordnern kollisionsfrei bleiben.
 */
export function previewImagePath(path: string): string {
  const relative = thumbnailKey(path).replace(/\.thr$/i, '')
  return `/patterns/cached_images/${relative}.png`
}

// ---------------------------------------------------------------------------
// Punktlisten
// ---------------------------------------------------------------------------

/** Zwischengespeicherte Punkte samt Byte-Offsets lesen (oder undefined). */
export function getPatternIndex(key: string): ThrIndexedPoints | undefined {
  const cached = memory.get(key)
  if (!cached) return undefined
  // Frisch benutzte Eintraege nach hinten: so fliegt der aelteste zuerst.
  memory.delete(key)
  memory.set(key, cached)
  return cached
}

/** Zwischengespeicherte Punkte fuer einen Schluessel lesen (oder undefined). */
export function getPatternPoints(key: string): ThrPolarPoint[] | undefined {
  return getPatternIndex(key)?.points
}

/** Punkte samt Offset-Tabelle merken; aeltere Eintraege fallen zuerst raus. */
function setPatternIndex(key: string, index: ThrIndexedPoints): void {
  const bounded = sampleThrIndexed(index)
  memory.delete(key)
  memory.set(key, bounded)
  while (memory.size > MAX_ENTRIES) {
    const oldest = memory.keys().next().value
    if (oldest === undefined) break
    memory.delete(oldest)
  }
  notifyThumbnails()
}

/**
 * Punktliste merken.
 *
 * Die Offsets sind optional: Das Musterstudio kennt frisch erzeugte Punkte noch
 * nicht als Datei. Dann nehmen wir eine lineare 1-basierte Tabelle, damit der
 * Fortschritt wenigstens gleichmaessig auf die Punkte verteilt wird. Sobald die
 * Datei von der SD-Karte gelesen wird, überschreiben die echten Byte-Positionen
 * diese Naeherung.
 */
export function setPatternPoints(
  key: string,
  points: ThrPolarPoint[],
  offsets?: number[],
  totalBytes?: number,
): void {
  setPatternIndex(key, {
    points,
    offsets: offsets ?? points.map((_, index) => index + 1),
    totalBytes: totalBytes ?? points.length,
  })
}

/**
 * Alle Vorschau-Daten eines Musters verwerfen.
 *
 * Wird vor einem erneuten Upload mit demselben Dateinamen aufgerufen. Die
 * Punkte selbst setzt der Aufrufer danach neu; wichtig ist hier vor allem,
 * dass das alte Bild nicht weiter angezeigt wird.
 */
export function invalidatePattern(path: string): void {
  const key = thumbnailKey(path)
  dropImage(key)
  missingImages.delete(key)
  notifyThumbnails()
}

// ---------------------------------------------------------------------------
// Vorschaubilder von der SD-Karte
// ---------------------------------------------------------------------------

/** Bild-URL aus dem Cache lesen und als zuletzt benutzt markieren. */
export function getPreviewImage(path: string): string | undefined {
  const key = thumbnailKey(path)
  const url = images.get(key)
  if (!url) return undefined
  images.delete(key)
  images.set(key, url)
  return url
}

/**
 * Vorschaubild lokal merken (z. B. direkt nach dem Upload).
 *
 * Der Blob bleibt im Browser; die Bilddatei liegt bereits auf der SD-Karte.
 */
export function setPreviewImage(path: string, blob: Blob): string {
  const key = thumbnailKey(path)
  const url = URL.createObjectURL(blob)
  rememberImage(key, url)
  missingImages.delete(key)
  notifyThumbnails()
  return url
}

function rememberImage(key: string, url: string): void {
  dropImage(key)
  images.set(key, url)
  while (images.size > MAX_IMAGES) {
    const oldest = images.keys().next().value
    if (oldest === undefined) break
    dropImage(oldest)
  }
}

function dropImage(key: string): void {
  const url = images.get(key)
  if (!url) return
  images.delete(key)
  URL.revokeObjectURL(url)
}

/**
 * Vorschaubild von der SD-Karte holen.
 *
 * Ergebnis:
 *   - `string` = Object-URL des Bildes,
 *   - `null`   = auf der SD-Karte liegt (noch) kein Bild.
 *
 * Ein 404 wird fuer die Sitzung gemerkt, damit nicht jede Kachel dieselbe
 * fehlende Datei erneut anfragt. Andere Fehler (z. B. 503 unter Speicherdruck)
 * werden weitergereicht; die UI faellt dann auf die `.thr`-Punkte zurueck.
 */
export function loadPreviewImage(client: TableClient, path: string): Promise<string | null> {
  const key = thumbnailKey(path)
  const cached = getPreviewImage(key)
  if (cached) return Promise.resolve(cached)
  if (missingImages.has(key)) return Promise.resolve(null)

  const running = imagePending.get(key)
  if (running) return running

  const task = enqueue(async () => {
    const cachedNow = getPreviewImage(key)
    if (cachedNow) return cachedNow
    if (missingImages.has(key)) return null

    try {
      const blob = await client.fetchBlob(previewImagePath(key))
      const url = URL.createObjectURL(blob)
      rememberImage(key, url)
      notifyThumbnails()
      return url
    } catch (error) {
      if (error instanceof TableError && error.status === 404) {
        missingImages.add(key)
        return null
      }
      throw error
    }
  }).finally(() => {
    imagePending.delete(key)
  })

  imagePending.set(key, task)
  return task
}

// ---------------------------------------------------------------------------
// Laden der `.thr`-Datei
// ---------------------------------------------------------------------------

/**
 * `.thr`-Datei laden, parsen, ausduennen und im Cache ablegen.
 *
 * Mehrere Aufrufe fuer dieselbe Datei teilen sich den laufenden Abruf, damit
 * eine Playlist mit gleichem Cover nicht mehrere Verbindungen gleichzeitig
 * oeffnet.
 */
const pending = new Map<string, Promise<ThrIndexedPoints>>()

/**
 * `.thr`-Datei laden und mit den echten Byte-Offsets im Cache ablegen.
 *
 * Die Offsets bleiben auch nach dem Ausduennen die Positionen in der
 * Originaldatei, damit der Firmware-Fortschritt weiter darauf passt.
 */
export function loadPatternIndex(client: TableClient, path: string): Promise<ThrIndexedPoints> {
  const key = thumbnailKey(path)
  const cached = getPatternIndex(key)
  if (cached) return Promise.resolve(cached)

  const running = pending.get(key)
  if (running) return running

  const task = enqueue(async () => {
    const cachedNow = getPatternIndex(key)
    if (cachedNow) return cachedNow
    const text = await client.fetchFile(patternFilePath(key))
    const index = parseThrIndexed(text)
    setPatternIndex(key, index)
    return getPatternIndex(key) ?? index
  }).finally(() => {
    pending.delete(key)
  })

  pending.set(key, task)
  return task
}

/** Nur die Punkte laden (bestehende Aufrufer der Mini-Vorschauen). */
export function loadPatternPoints(client: TableClient, path: string): Promise<ThrPolarPoint[]> {
  return loadPatternIndex(client, path).then((index) => index.points)
}

// ---------------------------------------------------------------------------
// Ladestrategie
// ---------------------------------------------------------------------------

/**
 * Wie viele Dateien gleichzeitig geholt werden.
 *
 * Der ESP32 ist single-threaded und die SD-Karte langsam: wenige parallele
 * Anfragen sind schneller und schonender als viele hintereinander.
 */
const MAX_PARALLEL = 3

let active = 0
const waiting: Array<() => void> = []

/** Einen Platz belegen (wartet, wenn alle belegt sind). */
function acquire(): Promise<void> {
  if (active < MAX_PARALLEL) {
    active += 1
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => waiting.push(resolve))
}

/** Platz wieder freigeben; wartende Aufgaben erben ihn direkt. */
function release(): void {
  const next = waiting.shift()
  if (next) next()
  else active -= 1
}

/** Aufgabe einreihen; wartet, bis ein Platz frei ist. */
export async function enqueue<T>(task: () => Promise<T>): Promise<T> {
  await acquire()
  try {
    return await task()
  } finally {
    release()
  }
}
