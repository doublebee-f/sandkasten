// Mock der Sandtisch-Firmware fuer die Entwicklung ohne Hardware.
//
// Warum: Ohne Board (und ohne SD-Karte) laesst sich die App sonst nicht
// durchklicken. Dieser Vite-Plugin-Middleware beantwortet die dokumentierten
// Routen mit plausiblen Daten. Der Vertrag stammt aus:
//   docs/PROJEKT.md, Teil A, Abschnitt 2 (API-Routen, Status-JSON)
//   original-source/dune-weaver-firmware/API.md (Upload-Mechanik, /sand_patterns)
//   src/firmware/FluidNC/src/WebUI/WebServer.cpp (LED- und Playlist-Routen)
//
// Bewusst KEIN Ersatz fuer die Firmware: nur die von der App benoetigten
// Routen. Playlists und Muster leben ausschliesslich im Speicher des
// Dev-Servers und sind nach einem Neustart wieder weg.

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import type { ThrIndexedPoints } from '../src/pattern/thrPreview.ts'
import { parseThrIndexed, pointIndexForProgress, thrPointAt } from '../src/pattern/thrPreview.ts'

/** Ein Muster im Mock-Speicher ("/patterns/spiral.thr" -> Inhalt). */
interface MockPattern {
  path: string
  content: string
  size: number
}

/** Eine Playlist: Dateiname, Musterpfade und die #-Direktiven aus der Datei. */
interface MockPlaylist {
  filename: string
  /** Originaltext, damit die App die Einstellungen beim Laden wiederliest. */
  content: string
  items: string[]
  shuffle: boolean
  loop: boolean
}

/** Binaerdatei auf der "SD-Karte" (z. B. ein Vorschaubild). */
interface MockAsset {
  path: string
  data: Buffer
  contentType: string
}

interface MockState {
  patterns: Map<string, MockPattern>
  /** Nicht-Text-Dateien wie `/patterns/cached_images/x.png`. */
  assets: Map<string, MockAsset>
  playlists: Map<string, MockPlaylist>
  /** App-Einstellungen wie `/sand_settings` sie zurueckgibt (alles Strings). */
  settings: Record<string, string>
  running: boolean
  file: string
  startedMs: number
  durationMs: number
  paused: boolean
  /** Zeitpunkt des Pause-Drucks (Fortschritt und elapsed bleiben stehen). */
  pausedAtMs: number
  /** Basis-Feedrate in mm/min, live ueber /sand_feed?mm= aenderbar. */
  feed: number
  /** Letzte manuell angefahrene Position (nur im Leerlauf genutzt). */
  manualTheta: number
  manualRho: number
  /** Letzte gemeldete Position, damit Stop/Skip die Kugel nicht zuruecksetzt. */
  lastTheta: number
  lastRho: number
  /** Homing-Parameter, wie sie /sand_settings meldet (Strings). */
  homingMode: string
  thetaOffset: number
  /** Punkte der laufenden `.thr` samt Byte-Offsets (Quelle fuer θ/ρ). */
  activeIndex: ThrIndexedPoints | null
  /** Playlist-Wiedergabe (leer = keine aktive Playlist). */
  playlistActive: boolean
  playlistName: string
  playlistItems: string[]
  playlistIndex: number
  playlistLast: string
  /** Aus der Playlist-Datei gelesene Wiedergabe-Optionen. */
  playlistShuffle: boolean
  playlistLoop: boolean
}

const STATUS_IDLE = 'Idle'
const STATUS_RUN = 'Run'

/** Letzten Pfadbestandteil liefern ("/patterns/a.thr" -> "a.thr"). */
function baseName(path: string): string {
  return path.split('/').filter(Boolean).pop() ?? path
}

/** Dateiendung entfernen ("demo.txt" -> "demo"). */
function withoutExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

/** Ablagepfad des Vorschaubilds zu einem Muster (wie im Client). */
function previewAssetPath(patternPath: string): string {
  const relative = patternPath.replace(/^\/patterns\//, '').replace(/\.thr$/i, '')
  return `/patterns/cached_images/${relative}.png`
}

/** Content-Type anhand der Endung; reicht fuer Bilder und Text. */
function contentTypeFor(path: string): string {
  const lower = path.toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.txt') || lower.endsWith('.thr')) return 'text/plain'
  return 'application/octet-stream'
}

/** Binaerdatei mit passendem Typ ausliefern (fuer Vorschaubilder). */
function sendBuffer(res: ServerResponse, code: number, data: Buffer, contentType: string) {
  res.statusCode = code
  res.setHeader('Content-Type', contentType)
  res.setHeader('Cache-Control', 'no-cache')
  res.end(data)
}

/** `on|true|yes|1` / `off|false|no|0` wie die Firmware (unbekannter Wert = null). */
function parseOnOff(value: string): boolean | null {
  const text = value.trim().toLowerCase()
  if (text === 'on' || text === 'true' || text === 'yes' || text === '1') return true
  if (text === 'off' || text === 'false' || text === 'no' || text === '0') return false
  return null
}

/**
 * Playlist-Text wie ihn die Firmware liest: eine Zeile pro Muster,
 * `#`-Direktiven fuer Wiedergabeoptionen, ein fehlender fuehrender `/` wird
 * ergaenzt.
 *
 * Quelle: original-source/dune-weaver-firmware/FluidNC/src/PlaylistParse.cpp
 *         (`parse_directive()` und `clean_line()` aus dem Repo
 *         `dune-weaver-firmware`)
 */
export function parsePlaylistContent(content: string): {
  items: string[]
  shuffle: boolean
  loop: boolean
} {
  const items: string[] = []
  let shuffle = false
  let loop = false

  for (const raw of content.split(/\r?\n/)) {
    const directive = /^\s*#\s*([a-z_]+)\s*=\s*(\S+)/i.exec(raw)
    if (directive) {
      const key = directive[1].toLowerCase()
      const value = directive[2]
      const flag = parseOnOff(value)
      if (key === 'shuffle' && flag !== null) shuffle = flag
      else if (key === 'repeat' && flag !== null) loop = flag
      else if (key === 'mode') {
        if (value.trim().toLowerCase() === 'loop') loop = true
        else if (value.trim().toLowerCase() === 'single') loop = false
        else if (flag !== null) loop = flag
      }
      // Alle anderen Direktiven (pause, clear, ...) sind reine Playlist-
      // Einstellungen und haben auf den Mock-Ablauf keinen Einfluss.
      continue
    }

    const line = raw.split('#')[0].trim()
    if (!line) continue
    items.push(line.startsWith('/') ? line : `/${line}`)
  }
  return { items, shuffle, loop }
}

export function createState(): MockState {
  const state: MockState = {
    patterns: new Map(),
    assets: new Map(),
    playlists: new Map(),
    settings: {
      'THR/Feed': '500',
      'LED/Effect': 'rainbow',
      'LED/Palette': 'rainbow',
      'LED/Color': 'FFB060',
      'LED/Color2': '0040FF',
      'LED/Brightness': '40',
      'LED/Speed': '50',
      'LED/Intensity': '128',
      'LED/RunEffect': 'none',
      'LED/IdleEffect': 'none',
      'LED/Direction': 'cw',
      'LED/Align': '0',
      'LED/BallSize': '8',
      'LED/BallBg': 'off',
      'LED/BallBright': '200',
      'LED/BallBgBright': '40',
      'Playlist/Mode': 'sequential',
      'Playlist/Shuffle': '0',
      // Wie im Prototyp geplant: Crash-Homing gegen den Mittelanschlag.
      'Sand/HomingMode': 'crash',
      'Sand/ThetaOffset': '0',
    },
    running: false,
    file: '',
    startedMs: 0,
    durationMs: 20000,
    paused: false,
    pausedAtMs: 0,
    feed: 500,
    manualTheta: 0,
    manualRho: 0,
    lastTheta: 0,
    lastRho: 0,
    homingMode: 'crash',
    thetaOffset: 0,
    activeIndex: null,
    playlistActive: false,
    playlistName: '',
    playlistItems: [],
    playlistIndex: 0,
    playlistLast: '',
    playlistShuffle: false,
    playlistLoop: false,
  }

  // Ein Beispielmuster, damit die Bibliothek nie leer ist.
  state.patterns.set('/patterns/beispiel.thr', {
    path: '/patterns/beispiel.thr',
    content: '# Beispielmuster\n0.00000 0.00000\n0.00000 0.50000\n3.14159 0.50000\n',
    size: 74,
  })
  const demoPlaylist = '# repeat=off\n# shuffle=off\n/patterns/beispiel.thr\n'
  state.playlists.set('demo.txt', {
    filename: 'demo.txt',
    content: demoPlaylist,
    items: parsePlaylistContent(demoPlaylist).items,
    shuffle: false,
    loop: false,
  })

  // Ein paar Muster mit unterschiedlicher Form, damit die Vorschauen im
  // Mock etwas zeigen (Spirale, Stern, Lissajous, Raster).
  const demo = (name: string, points: Array<[number, number]>): void => {
    const content = points.map(([theta, rho]) => `${theta.toFixed(5)} ${rho.toFixed(5)}`).join('\n')
    state.patterns.set(`/patterns/${name}.thr`, {
      path: `/patterns/${name}.thr`,
      content: `# ${name}\n${content}\n`,
      size: content.length,
    })
  }

  const spiral: Array<[number, number]> = []
  for (let index = 0; index <= 400; index++) {
    const t = index / 400
    spiral.push([t * Math.PI * 8, t * 0.95])
  }
  demo('spirale', spiral)

  const star: Array<[number, number]> = []
  for (let index = 0; index <= 300; index++) {
    const t = index / 300
    const angle = t * Math.PI * 2 * 5
    const radius = 0.25 + 0.7 * Math.abs(Math.cos(angle * 2.5))
    star.push([angle, radius])
  }
  demo('stern', star)

  const lissajous: Array<[number, number]> = []
  for (let index = 0; index <= 500; index++) {
    const t = (index / 500) * Math.PI * 2
    lissajous.push([t, Math.min(1, Math.abs(Math.sin(t * 3) * 0.6 + Math.cos(t * 2) * 0.35))])
  }
  demo('lissajous', lissajous)

  const raster: Array<[number, number]> = []
  for (let row = 0; row <= 8; row++) {
    for (let col = 0; col <= 40; col++) {
      const x = (col / 40) * 2 - 1
      const y = (row / 8) * 2 - 1
      raster.push([Math.atan2(x, y) + Math.PI, Math.sqrt(x * x + y * y)])
    }
  }
  demo('raster', raster)

  return state
}

/** Request-Body komplett einlesen (Uploads sind hier klein). */
function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

interface MultipartPart {
  name: string
  filename?: string
  data: Buffer
}

/**
 * Minimaler Multipart-Parser. Reicht fuer den Mock, weil nur unser eigener
 * Client hochlaedt. Die echte Firmware wertet `filename` als Zielpfad aus.
 */
function parseMultipart(body: Buffer, boundary: string): MultipartPart[] {
  const delimiter = Buffer.from(`--${boundary}`)
  const parts: MultipartPart[] = []
  let pos = body.indexOf(delimiter)

  while (pos !== -1) {
    const partStart = pos + delimiter.length
    // "--" direkt nach dem Delimiter beendet den Body.
    if (body.subarray(partStart, partStart + 2).toString() === '--') break

    const headerEnd = body.indexOf('\r\n\r\n', partStart)
    if (headerEnd === -1) break

    const next = body.indexOf(delimiter, headerEnd)
    if (next === -1) break

    const headerText = body.subarray(partStart, headerEnd).toString('utf8')
    const nameMatch = /name="([^"]*)"/i.exec(headerText)
    const fileMatch = /filename="([^"]*)"/i.exec(headerText)

    // Vor dem naechsten Delimiter steht noch das abschliessende CRLF.
    let dataEnd = next
    if (body.subarray(dataEnd - 2, dataEnd).toString() === '\r\n') dataEnd -= 2

    parts.push({
      name: nameMatch ? nameMatch[1] : '',
      filename: fileMatch ? fileMatch[1] : undefined,
      data: body.subarray(headerEnd + 4, dataEnd),
    })

    pos = next
  }

  return parts
}

function sendJson(res: ServerResponse, code: number, value: unknown) {
  const payload = JSON.stringify(value)
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-cache')
  res.end(payload)
}

function sendText(res: ServerResponse, code: number, text: string) {
  res.statusCode = code
  res.setHeader('Content-Type', 'text/plain')
  res.end(text)
}

/** Winkel auf [0, 2pi) wie die Firmware (die `.thr` zaehlt kumuliert). */
function normalizeAngle(theta: number): number {
  const full = Math.PI * 2
  return ((theta % full) + full) % full
}

/**
 * Kugelposition zum Byte-Fortschritt aus der echten `.thr`-Datei.
 *
 * Frueher wurde hier eine erfundene Spirale (`progress * 40pi`) gemeldet. Die
 * App gleicht die Meldung aber mit den Punkten der Datei ab; dabei sprang die
 * Kugel, weil beide Quellen nichts miteinander zu tun hatten. Jetzt liest der
 * Mock dieselbe Datei und rechnet den Fortschritt ueber die Byte-Offsets in
 * einen Punktindex um - wie `SandStatus.cpp` es in der Firmware tut.
 */
function positionAt(state: MockState, progress: number): { theta: number; rho: number } {
  const index = state.activeIndex
  if (index && index.points.length > 0) {
    const point = thrPointAt(index.points, pointIndexForProgress(index, progress))
    return { theta: normalizeAngle(point.theta), rho: Math.max(0, Math.min(1, point.rho)) }
  }
  // Unbekannte Datei: wenigstens eine gleichmaessige Bewegung, statt dass die
  // Kugel auf der Stelle steht.
  return { theta: normalizeAngle(progress * Math.PI * 2), rho: progress }
}

/** Status-JSON im Format aus docs/PROJEKT.md, Abschnitt 2.3. */
export function buildStatus(state: MockState) {
  // Waehrend einer Pause zhlt die Zeit nicht weiter - sonst wuerde die App
  // nach dem Weiterlaufen einen Sprung im Fortschritt sehen.
  const nowMs = state.paused && state.pausedAtMs > 0 ? state.pausedAtMs : Date.now()
  let progress = state.running ? Math.min(1, Math.max(0, (nowMs - state.startedMs) / state.durationMs)) : 0

  // Muster zu Ende: entweder das naechste Playlist-Element starten oder alles
  // anhalten. So verhaelt sich der Mock wie der Playlist-Runner der Firmware.
  if (state.running && progress >= 1 && !state.paused) {
    finishCurrentItem(state)
    progress = 0
  }

  const position = positionAt(state, progress)
  // Nur im Lauf aktualisieren: im Leerlauf wuerde der Fallback (0/0) die
  // gemerkte letzte Position ueberschreiben und beim naechsten Stop die Kugel
  // ins Zentrum springen lassen.
  if (state.running) {
    state.lastTheta = position.theta
    state.lastRho = position.rho
  }
  const elapsedMs = state.running ? Math.max(0, nowMs - state.startedMs) : 0
  // Der Mock simuliert die beiden Potis nicht als ADC-Werte, sondern nur als
  // sichtbare Wirkung im Status (Feed-Override). So laesst sich die
  // Poti-Beobachtung im Testbereich auch ohne Board ausprobieren.
  const potiWave = (Math.sin(Date.now() / 1400) + 1) / 2
  const uptime = Math.floor(process.uptime())
  const ledEffect = state.settings['LED/Effect'] ?? 'rainbow'
  const ledBrightness = Number(state.settings['LED/Brightness'] ?? 40)
  const nextItem = state.playlistItems[state.playlistIndex + 1] ?? ''
  // Wie die Firmware: der passende Zustands-Hook ueberstimmt den manuellen
  // Effekt, solange er nicht auf "none" steht.
  const machineState = state.paused ? 'Hold:0' : state.running ? STATUS_RUN : STATUS_IDLE
  const runHook = state.settings['LED/RunEffect'] ?? 'none'
  const idleHook = state.settings['LED/IdleEffect'] ?? 'none'
  // Hold zaehlt in der Firmware zur Idle-Kategorie (LedHook: Idle/Hold).
  const idleCategory = !state.running || state.paused
  const hookActive = idleCategory ? idleHook : runHook
  const override = hookActive !== 'none' ? (idleCategory ? 'idle' : 'run') : undefined

  return {
    // Wie die echte Firmware (Report.cpp, state_name()): Hold mit Detailbit.
    state: machineState,
    kinematics: 'ThetaRho',
    theta: state.running ? position.theta : state.manualTheta,
    rho: state.running ? position.rho : state.manualRho,
    feed: state.feed,
    feed_override: Math.round(96 + potiWave * 8),
    running: state.running,
    file: state.running ? `/sd${state.file}` : '',
    progress: state.running ? progress : 0,
    elapsed: Math.floor(elapsedMs / 1000),
    playlist: {
      active: state.playlistActive,
      index: state.playlistIndex,
      total: state.playlistItems.length,
      name: state.playlistName,
      next: nextItem ? baseName(nextItem) : '',
      last: state.playlistLast,
      clearing: false,
      quiet: false,
      pause_remaining: 0,
      pause_total: 0,
    },
    led: {
      effect: ledEffect,
      active: hookActive !== 'none' ? hookActive : ledEffect,
      brightness: Number.isFinite(ledBrightness) ? ledBrightness : 40,
      rgbw: false,
      ...(override ? { override } : {}),
    },
    sd_ok: true,
    last_reset: 'power_on',
    uptime,
    heap: 145000,
    heap_min: 98000,
    heap_largest: 60000,
    fw: 'mock-0.1',
    mcu: 'esp32',
    mac: 'a0:b1:c2:d3:e4:f5',
    hostname: 'MOCK-SANDTISCH',
    time: { epoch: Math.floor(Date.now() / 1000), synced: true, local: new Date().toISOString(), tz: 'CET-1CEST' },
  }
}

/** Letzte gemeldete Kugelposition als Leerlauf-Position uebernehmen. */
function rememberLastPosition(state: MockState): void {
  state.manualTheta = state.lastTheta
  state.manualRho = state.lastRho
}

/** Musterreihenfolge mischen, wie die Firmware es pro Shuffle-Pass tut. */
function shuffled(items: string[]): string[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    const swap = result[index]
    result[index] = result[other]
    result[other] = swap
  }
  return result
}

/** Aktuelles Muster beenden und ggf. das naechste Playlist-Element starten. */
function finishCurrentItem(state: MockState) {
  rememberLastPosition(state)

  if (state.playlistActive && state.playlistIndex + 1 < state.playlistItems.length) {
    state.playlistLast = baseName(state.file)
    state.playlistIndex += 1
    startRun(state, state.playlistItems[state.playlistIndex])
    return
  }

  // Endlos: statt anzuhalten beginnt die Playlist von vorn. Bei Shuffle wird
  // fuer jede Runde neu gemischt (wie `$Playlist/Shuffle` in der Firmware).
  if (state.playlistActive && state.playlistLoop && state.playlistItems.length > 0) {
    state.playlistLast = baseName(state.file)
    state.playlistIndex = 0
    if (state.playlistShuffle) state.playlistItems = shuffled(state.playlistItems)
    startRun(state, state.playlistItems[0])
    return
  }

  if (state.playlistActive) {
    state.playlistLast = baseName(state.file)
    state.playlistActive = false
    state.playlistName = ''
    state.playlistItems = []
    state.playlistIndex = 0
  }

  state.running = false
  state.paused = false
  state.pausedAtMs = 0
  state.file = ''
  state.activeIndex = null
}

export function startRun(state: MockState, path: string) {
  state.running = true
  state.paused = false
  state.pausedAtMs = 0
  state.file = path.startsWith('/') ? path : `/${path}`
  state.startedMs = Date.now()

  // Laufzeit aus der Datei statt aus einer festen 15 s: der Mock rechnet
  // einen Punkt bei 500 mm/min mit etwa 120 ms (Zeitraffer fuer die Entwicklung).
  // So laufen lange Muster spuerbar laenger, und die Feedrate wirkt sich aus.
  const pattern = state.patterns.get(state.file)
  state.activeIndex = pattern ? parseThrIndexed(pattern.content) : null
  const start = positionAt(state, 0)
  state.lastTheta = start.theta
  state.lastRho = start.rho
  const count = state.activeIndex?.points.length ?? 0
  const perPointMs = 120 * (500 / Math.max(50, state.feed))
  state.durationMs =
    count > 0 ? Math.max(10000, Math.min(600000, Math.round(count * perPointMs))) : 15000
}

/** Playlist per Namen starten (mit oder ohne ".txt"). */
export function startPlaylist(state: MockState, name: string): boolean {
  const wanted = name.trim()
  if (!wanted) return false

  const key = state.playlists.has(wanted)
    ? wanted
    : state.playlists.has(`${wanted}.txt`)
      ? `${wanted}.txt`
      : [...state.playlists.keys()].find((entry) => withoutExtension(entry) === withoutExtension(wanted))

  if (!key) return false
  const playlist = state.playlists.get(key)
  if (!playlist || playlist.items.length === 0) return false

  state.playlistActive = true
  state.playlistName = withoutExtension(playlist.filename)
  state.playlistShuffle = playlist.shuffle
  state.playlistLoop = playlist.loop
  state.playlistItems = playlist.shuffle ? shuffled(playlist.items) : [...playlist.items]
  state.playlistIndex = 0
  state.playlistLast = ''
  startRun(state, state.playlistItems[0])
  return true
}

/** Einzelnes Muster starten; eine laufende Playlist wird beendet. */
function startSingle(state: MockState, path: string) {
  state.playlistActive = false
  state.playlistName = ''
  state.playlistItems = []
  state.playlistIndex = 0
  state.playlistShuffle = false
  state.playlistLoop = false
  startRun(state, path)
}

/** Naechstes Playlist-Element oder kompletter Stop. */
function skipPlaylist(state: MockState) {
  if (!state.playlistActive) {
    stopAll(state)
    return
  }
  state.playlistLast = baseName(state.file)
  if (state.playlistIndex + 1 < state.playlistItems.length) {
    state.playlistIndex += 1
    startRun(state, state.playlistItems[state.playlistIndex])
    return
  }
  if (state.playlistLoop) {
    state.playlistIndex = 0
    if (state.playlistShuffle) state.playlistItems = shuffled(state.playlistItems)
    startRun(state, state.playlistItems[0])
    return
  }
  stopAll(state)
}

export function stopAll(state: MockState) {
  rememberLastPosition(state)
  state.running = false
  state.paused = false
  state.pausedAtMs = 0
  state.file = ''
  state.activeIndex = null
  state.playlistActive = false
  state.playlistName = ''
  state.playlistItems = []
  state.playlistIndex = 0
  state.playlistLast = ''
  state.playlistShuffle = false
  state.playlistLoop = false
}

/** Effekt-IDs der Firmware (nur fuer die Mock-Validierung der Hooks). */
const MOCK_LED_EFFECTS = new Set([
  'off', 'static', 'rainbow', 'breathe', 'colorloop', 'theater', 'scan', 'running', 'sine',
  'gradient', 'sinelon', 'twinkle', 'sparkle', 'fire', 'candle', 'meteor', 'bouncing',
  'wipe', 'dualscan', 'juggle', 'multicomet', 'glitter', 'dissolve', 'ripple', 'drip',
  'lightning', 'fireworks', 'plasma', 'heartbeat', 'strobe', 'police', 'chase', 'railway',
  'pacifica', 'aurora', 'pride', 'colorwaves', 'bpm', 'ball',
])

/** `/sand_led`-Query auf die gespeicherten `LED/...`-Schluessel abbilden. */
const LED_SETTING_KEYS: Record<string, string> = {
  effect: 'LED/Effect',
  palette: 'LED/Palette',
  color: 'LED/Color',
  color2: 'LED/Color2',
  brightness: 'LED/Brightness',
  speed: 'LED/Speed',
  intensity: 'LED/Intensity',
  runeffect: 'LED/RunEffect',
  idleeffect: 'LED/IdleEffect',
  direction: 'LED/Direction',
  align: 'LED/Align',
  size: 'LED/BallSize',
  bg: 'LED/BallBg',
  fgbright: 'LED/BallBright',
  bgbright: 'LED/BallBgBright',
}

/** Baut das Middleware-Verhalten fuer einen Dev-Server-Lebenszyklus. */
function createHandler() {
  const state = createState()

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const route = url.pathname

    if (route === '/sand_status') {
      sendJson(res, 200, buildStatus(state))
      return
    }

    if (route === '/sand_patterns') {
      // Laut API.md: JSON-Array von Pfaden relativ zu /patterns.
      const items = [...state.patterns.keys()]
        .filter((path) => /\.thr$/i.test(path))
        .map((path) => path.replace(/^\/patterns\//, ''))
        .sort()
      sendJson(res, 200, items)
      return
    }

    if (route === '/sand_playlists') {
      // Die Firmware liefert Dateinamen mit ".txt" (streamDirJson).
      sendJson(res, 200, [...state.playlists.keys()].sort())
      return
    }

    if (route === '/sand_settings') {
      sendJson(res, 200, state.settings)
      return
    }

    // Diagnose-Routen laut docs/firmware/API.md. Der Mock liefert nur
    // plausible Beispieltexte; echte Crash-Daten gibt es nur vom Board.
    if (route === '/sand_bootlog') {
      sendText(
        res,
        200,
        [
          'Sandtisch-Mock: Boot-Log (kein echtes Board).',
          `HomingMode=${state.settings['Sand/HomingMode']}`,
          `ThetaOffset=${state.settings['Sand/ThetaOffset']}`,
          `Feed=${state.feed}`,
          'startup: ok',
        ].join('\n') + '\n',
      )
      return
    }

    if (route === '/sand_log') {
      sendText(
        res,
        200,
        [
          `[+${Math.floor(process.uptime())}] mock: status ok`,
          `[+${Math.floor(process.uptime())}] mock: sd ok`,
          `[+${Math.floor(process.uptime())}] mock: state ${state.running ? 'Run' : 'Idle'}`,
        ].join('\n') + '\n',
      )
      return
    }

    if (route === '/sand_coredump') {
      sendJson(res, 200, { present: false })
      return
    }

    if (route === '/sand_time') {
      sendJson(res, 200, {
        epoch: Math.floor(Date.now() / 1000),
        synced: true,
        local: new Date().toISOString(),
        tz: 'CET-1CEST',
      })
      return
    }

    // Absolute Position (nur Leerlauf in der Firmware). Der Mock merkt sich
    // die Werte, damit /sand_status sie im Testbereich anzeigen kann.
    if (route === '/sand_goto') {
      const theta = Number(url.searchParams.get('theta'))
      const rho = Number(url.searchParams.get('rho'))
      if (url.searchParams.has('theta') && Number.isFinite(theta)) state.manualTheta = theta
      if (url.searchParams.has('rho') && Number.isFinite(rho)) {
        state.manualRho = Math.min(1, Math.max(0, rho))
      }
      sendText(res, 200, 'ok')
      return
    }

    // Datei-Handler der Firmware: `GET /sd/<pfad>` liefert den Inhalt
    // (z. B. `/sd/patterns/beispiel.thr`). Quelle: API.md, "Fetch a file".
    if (route.startsWith('/sd/')) {
      const filePath = route.slice(3)

      // Vorschaubilder und andere Binaerdateien zuerst: sie liegen zwar unter
      // `/patterns/...`, sind aber keine `.thr`-Muster.
      const asset = state.assets.get(filePath)
      if (asset) {
        sendBuffer(res, 200, asset.data, asset.contentType)
        return
      }

      if (filePath.startsWith('/patterns/')) {
        const pattern = state.patterns.get(filePath)
        if (!pattern) {
          sendText(res, 404, 'not found')
          return
        }
        sendText(res, 200, pattern.content)
        return
      }

      if (filePath.startsWith('/playlists/')) {
        const playlist = state.playlists.get(baseName(filePath))
        if (!playlist) {
          sendText(res, 404, 'not found')
          return
        }
        // Originaltext zurueckgeben: die App liest daraus shuffle/repeat/pause
        // wieder, wenn sie die Playlist zum Bearbeiten oeffnet.
        sendText(res, 200, playlist.content)
        return
      }

      sendText(res, 404, 'not found')
      return
    }

    if (route === '/sand_led') {
      const applied: string[] = []
      for (const [param, settingKey] of Object.entries(LED_SETTING_KEYS)) {
        if (!url.searchParams.has(param)) continue
        const value = url.searchParams.get(param) ?? ''
        if (param === 'color' || param === 'color2') {
          // Farben kommen als RRGGBB (ohne #) - so erwartet es die Firmware.
          const hex = value.replace(/^#/, '').toUpperCase()
          if (!/^[0-9A-F]{6}$/.test(hex)) {
            sendText(res, 400, `rejected: ${param}`)
            return
          }
          state.settings[settingKey] = hex
        } else if (param === 'brightness' || param === 'speed' || param === 'intensity' || param === 'size' || param === 'fgbright' || param === 'bgbright') {
          const numeric = Number(value)
          if (!Number.isFinite(numeric) || numeric < 0 || numeric > 255) {
            sendText(res, 400, `rejected: ${param}`)
            return
          }
          state.settings[settingKey] = String(Math.round(numeric))
        } else if (param === 'runeffect' || param === 'idleeffect' || param === 'bg') {
          if (value !== 'none' && !MOCK_LED_EFFECTS.has(value)) {
            sendText(res, 400, `rejected: ${param}`)
            return
          }
          state.settings[settingKey] = value
        } else {
          state.settings[settingKey] = value
        }
        applied.push(param)
      }

      if (applied.length === 0) {
        sendText(res, 400, 'no LED args (effect|palette|color|color2|brightness|speed|intensity|runeffect|idleeffect)')
        return
      }
      sendText(res, 200, 'ok')
      return
    }

    if (route === '/sand_stop' || route === '/sand_home') {
      stopAll(state)
      sendText(res, 200, 'ok')
      return
    }

    if (route === '/sand_pause') {
      if (state.running && !state.paused) state.pausedAtMs = Date.now()
      state.paused = true
      sendText(res, 200, 'ok')
      return
    }

    if (route === '/sand_resume') {
      if (state.paused && state.pausedAtMs > 0) {
        // Pausenzeit vom Start abziehen: der Fortschritt laeuft dort weiter,
        // wo er angehalten wurde (wie bei der echten Feed-Hold/Cycle-Start).
        state.startedMs += Date.now() - state.pausedAtMs
        state.pausedAtMs = 0
      }
      state.paused = false
      sendText(res, 200, 'ok')
      return
    }

    // Live-Feed wie in WebServer.cpp handleSandFeed(): mm setzt den Basiswert,
    // pct skaliert nur den Override. Fuer den Mock reicht mm.
    if (route === '/sand_feed') {
      const mm = Number(url.searchParams.get('mm'))
      if (url.searchParams.has('mm')) {
        if (!Number.isFinite(mm) || mm < 0 || mm > 100000) {
          sendText(res, 400, 'mm out of range (0..100000)')
          return
        }
        state.feed = Math.round(mm)
        state.settings['THR/Feed'] = String(state.feed)
      }
      sendText(res, 200, 'ok')
      return
    }

    if (route === '/command') {
      const plain = url.searchParams.get('plain') ?? url.searchParams.get('cmd') ?? ''

      if (plain === '$Playlist/Stop') {
        stopAll(state)
        sendText(res, 200, 'ok')
        return
      }
      if (plain === '$Playlist/Skip') {
        skipPlaylist(state)
        sendText(res, 200, 'ok')
        return
      }

      // Freigabe nach Alarm: der Mock kennt keinen Alarm, nimmt das Kommando
      // aber wie die Firmware ohne Aenderung an.
      if (plain === '$X' || plain === '$Sand/Unlock') {
        sendText(res, 200, 'ok')
        return
      }

      const homingMode = /^\$Sand\/HomingMode=(crash|sensor)$/.exec(plain)
      if (homingMode) {
        state.homingMode = homingMode[1]
        state.settings['Sand/HomingMode'] = homingMode[1]
        sendText(res, 200, 'ok')
        return
      }

      const thetaOffset = /^\$Sand\/ThetaOffset=(-?\d+)$/.exec(plain)
      if (thetaOffset) {
        state.thetaOffset = Number(thetaOffset[1])
        state.settings['Sand/ThetaOffset'] = thetaOffset[1]
        sendText(res, 200, 'ok')
        return
      }

      // Jog im Testbereich: X = theta-Motor, Y = rho-Motor (Motor-mm). Der
      // Mock rechnet das nur approx. auf die angezeigten Achswerte um.
      const jog = /^\$J=G9[01]\s+(.*)$/.exec(plain)
      if (jog) {
        for (const token of jog[1].split(/\s+/)) {
          const axis = /^([XY])(-?[\d.]+)$/.exec(token)
          if (!axis) continue
          const value = Number(axis[2])
          if (!Number.isFinite(value)) continue
          if (axis[1] === 'X') state.manualTheta += value / 100
          else state.manualRho = Math.min(1, Math.max(0, state.manualRho + value / 1000))
        }
        sendText(res, 200, 'ok')
        return
      }

      const playlistRun = /^\$Playlist\/Run=(.+)$/.exec(plain)
      if (playlistRun) {
        if (!startPlaylist(state, playlistRun[1])) {
          sendText(res, 500, 'Error: playlist not found')
          return
        }
        sendText(res, 200, 'ok')
        return
      }

      const runMatch = /^\$Sand\/Run=([^\s]+)/.exec(plain) ?? /^\$SD\/Run=([^\s]+)/.exec(plain)
      if (runMatch) {
        startSingle(state, runMatch[1])
        sendText(res, 200, 'ok')
        return
      }
      sendText(res, 200, 'ok')
      return
    }

    if (route === '/upload') {
      if (req.method === 'POST') {
        const contentType = req.headers['content-type'] ?? ''
        const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType)
        const boundary = boundaryMatch?.[1] ?? boundaryMatch?.[2]

        if (!boundary) {
          sendJson(res, 400, { status: 'Invalid upload', error: { code: '8', message: 'missing multipart boundary' } })
          return
        }

        const body = await readBody(req)
        for (const part of parseMultipart(body, boundary)) {
          if (!part.filename) continue // reines Groessenfeld "<pfad>S"
          const target = part.filename.startsWith('/') ? part.filename : `/${part.filename}`

          if (target.startsWith('/playlists/')) {
            const filename = baseName(target)
            const content = part.data.toString('utf8')
            const parsed = parsePlaylistContent(content)
            state.playlists.set(filename, {
              filename,
              content,
              items: parsed.items,
              shuffle: parsed.shuffle,
              loop: parsed.loop,
            })
            continue
          }

          // Bilder (Vorschauen) binaer ablegen; Textmuster bleiben lesbar.
          if (/\.(png|webp|jpe?g)$/i.test(target)) {
            state.assets.set(target, {
              path: target,
              data: Buffer.from(part.data),
              contentType: contentTypeFor(target),
            })
            continue
          }

          // Alles andere landet (wie bei der Firmware) unter /patterns.
          state.patterns.set(target, {
            path: target,
            content: part.data.toString('utf8'),
            size: part.data.length,
          })
        }
        sendJson(res, 200, {
          status: 'ok',
          files: [
            ...[...state.patterns.values()].map((p) => ({ name: p.path.split('/').pop() ?? p.path, size: p.size })),
            ...[...state.playlists.values()].map((p) => ({ name: p.filename, size: 0 })),
          ],
          path: '/',
          total: '32 GB',
          used: '1 GB',
          occupation: 3,
        })
        return
      }

      // Datei-Operationen: ?path=...&action=delete&filename=...
      const action = url.searchParams.get('action')
      const filename = url.searchParams.get('filename') ?? ''
      const dir = url.searchParams.get('path') ?? '/patterns'

      if (action === 'delete') {
        if (dir.startsWith('/playlists')) {
          state.playlists.delete(filename)
        } else {
          const patternPath = `${dir}/${filename}`.replace(/\/+/g, '/')
          state.patterns.delete(patternPath)
          // Das zugehoerige Vorschaubild auf der SD-Karte mit entfernen.
          state.assets.delete(previewAssetPath(patternPath))
        }
      }

      sendJson(res, 200, { status: action ? `${filename} ${action}d` : 'ok', path: dir, total: '32 GB', used: '1 GB', occupation: 3 })
      return
    }

    if (route.startsWith('/sand_')) {
      sendText(res, 404, 'mock: route not implemented')
      return
    }

    next()
  }
}

/** Vite-Plugin: haengt den Mock vor den Dev-Server. */
export function firmwareMock(): Plugin {
  return {
    name: 'sandtable-firmware-mock',
    apply: 'serve',
    configureServer(server) {
      const handler = createHandler()
      server.middlewares.use((req, res, next) => {
        void handler(req, res, next)
      })
    },
  }
}
