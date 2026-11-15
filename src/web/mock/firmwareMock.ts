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

/** Ein Muster im Mock-Speicher ("/patterns/spiral.thr" -> Inhalt). */
interface MockPattern {
  path: string
  content: string
  size: number
}

/** Eine Playlist: Dateiname (mit .txt) und die Musterpfade aus der Datei. */
interface MockPlaylist {
  filename: string
  items: string[]
}

interface MockState {
  patterns: Map<string, MockPattern>
  playlists: Map<string, MockPlaylist>
  /** App-Einstellungen wie `/sand_settings` sie zurueckgibt (alles Strings). */
  settings: Record<string, string>
  running: boolean
  file: string
  startedMs: number
  durationMs: number
  paused: boolean
  /** Basis-Feedrate in mm/min, live ueber /sand_feed?mm= aenderbar. */
  feed: number
  /** Playlist-Wiedergabe (leer = keine aktive Playlist). */
  playlistActive: boolean
  playlistName: string
  playlistItems: string[]
  playlistIndex: number
  playlistLast: string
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

/**
 * Playlist-Text wie ihn die Firmware liest: eine Zeile pro Muster,
 * `#`-Kommentare und Leerzeilen werden ignoriert, ein fehlender fuehrender
 * `/` wird ergaenzt. Quelle: PlaylistParse.cpp, `clean_line()`.
 */
function parsePlaylistContent(content: string): string[] {
  const items: string[] = []
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim()
    if (!line) continue
    items.push(line.startsWith('/') ? line : `/${line}`)
  }
  return items
}

function createState(): MockState {
  const state: MockState = {
    patterns: new Map(),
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
      'Playlist/Mode': 'sequential',
      'Playlist/Shuffle': '0',
    },
    running: false,
    file: '',
    startedMs: 0,
    durationMs: 20000,
    paused: false,
    feed: 500,
    playlistActive: false,
    playlistName: '',
    playlistItems: [],
    playlistIndex: 0,
    playlistLast: '',
  }

  // Ein Beispielmuster, damit die Bibliothek nie leer ist.
  state.patterns.set('/patterns/beispiel.thr', {
    path: '/patterns/beispiel.thr',
    content: '# Beispielmuster\n0.00000 0.00000\n0.00000 0.50000\n3.14159 0.50000\n',
    size: 74,
  })
  state.playlists.set('demo.txt', { filename: 'demo.txt', items: ['/patterns/beispiel.thr'] })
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

/** Status-JSON im Format aus docs/PROJEKT.md, Abschnitt 2.3. */
function buildStatus(state: MockState) {
  let progress = state.running ? Math.min(1, (Date.now() - state.startedMs) / state.durationMs) : 0

  // Muster zu Ende: entweder das naechste Playlist-Element starten oder alles
  // anhalten. So verhaelt sich der Mock wie der Playlist-Runner der Firmware.
  if (state.running && progress >= 1 && !state.paused) {
    finishCurrentItem(state)
    progress = 0
  }

  const elapsedMs = state.running ? Date.now() - state.startedMs : 0
  const uptime = Math.floor(process.uptime())
  const ledEffect = state.settings['LED/Effect'] ?? 'rainbow'
  const ledBrightness = Number(state.settings['LED/Brightness'] ?? 40)
  const nextItem = state.playlistItems[state.playlistIndex + 1] ?? ''

  return {
    state: state.paused ? 'Hold' : state.running ? STATUS_RUN : STATUS_IDLE,
    kinematics: 'ThetaRho',
    theta: progress * Math.PI * 40,
    rho: progress,
    feed: state.feed,
    feed_override: 100,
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
      active: ledEffect,
      brightness: Number.isFinite(ledBrightness) ? ledBrightness : 40,
      rgbw: false,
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

/** Aktuelles Muster beenden und ggf. das naechste Playlist-Element starten. */
function finishCurrentItem(state: MockState) {
  if (state.playlistActive && state.playlistIndex + 1 < state.playlistItems.length) {
    state.playlistLast = baseName(state.file)
    state.playlistIndex += 1
    startRun(state, state.playlistItems[state.playlistIndex])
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
  state.file = ''
}

function startRun(state: MockState, path: string) {
  state.running = true
  state.paused = false
  state.file = path.startsWith('/') ? path : `/${path}`
  state.startedMs = Date.now()
  state.durationMs = 15000
}

/** Playlist per Namen starten (mit oder ohne ".txt"). */
function startPlaylist(state: MockState, name: string): boolean {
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
  state.playlistItems = [...playlist.items]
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
  startRun(state, path)
}

/** Naechstes Playlist-Element oder kompletter Stop. */
function skipPlaylist(state: MockState) {
  if (state.playlistActive && state.playlistIndex + 1 < state.playlistItems.length) {
    state.playlistLast = baseName(state.file)
    state.playlistIndex += 1
    startRun(state, state.playlistItems[state.playlistIndex])
    return
  }
  stopAll(state)
}

function stopAll(state: MockState) {
  state.running = false
  state.paused = false
  state.file = ''
  state.playlistActive = false
  state.playlistName = ''
  state.playlistItems = []
  state.playlistIndex = 0
  state.playlistLast = ''
}

/** `/sand_led`-Query auf die gespeicherten `LED/...`-Schluessel abbilden. */
const LED_SETTING_KEYS: Record<string, string> = {
  effect: 'LED/Effect',
  palette: 'LED/Palette',
  color: 'LED/Color',
  color2: 'LED/Color2',
  brightness: 'LED/Brightness',
  speed: 'LED/Speed',
  intensity: 'LED/Intensity',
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
        } else {
          state.settings[settingKey] = value
        }
        applied.push(param)
      }

      if (applied.length === 0) {
        sendText(res, 400, 'no LED args (effect|palette|color|color2|brightness|speed|intensity)')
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
      state.paused = true
      sendText(res, 200, 'ok')
      return
    }

    if (route === '/sand_resume') {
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
            state.playlists.set(filename, {
              filename,
              items: parsePlaylistContent(part.data.toString('utf8')),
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
          state.patterns.delete(`${dir}/${filename}`.replace(/\/+/g, '/'))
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
