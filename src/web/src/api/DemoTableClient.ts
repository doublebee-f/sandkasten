// Clientseitige Live-Simulation des Sandtischs fuer statische Deployments
// (z. B. GitHub Pages).
//
// Warum: Auf einer HTTPS-Seite sind Anfragen an den Tisch unmoeglich (Mixed
// Content, CORS, Private Network Access). Statt gegen die eigene Origin zu
// pollen und 404-Fehler in der Konsole zu erzeugen, simuliert dieser Client
// die Firmware vollstaendig im Speicher: Abspielen mit Fortschritt und
// Kugelposition, Pause/Stop/Homing, Muster- und Playlist-Verwaltung, LED- und
// Tisch-Einstellungen. Nur die echte Hardware-Anbindung braucht das lokale
// WLAN.
//
// Der Ablauf ist an den Dev-Mock (mock/firmwareMock.ts) angelehnt, laeuft aber
// im Browser statt als Vite-Middleware.

import { TableClient, TableError } from './TableClient'
import type {
  CoredumpInfo,
  LedParams,
  SandSettings,
  SandStatus,
  TimeStatus,
  UploadResponse,
} from './types'
import { parseThrIndexed, pointIndexForProgress, thrPointAt } from '../pattern/thrPreview'
import type { ThrIndexedPoints } from '../pattern/thrPreview'

/** Kurzer Hinweis fuer Besucher und gesperrte Aktionen. */
export const DEMO_HINT =
  'Interaktive Live-Simulation im Browser – die echte Hardware-Anbindung ist nur im lokalen WLAN moeglich.'

/** Dauer der Homing-Animation in Millisekunden. */
const HOMING_MS = 1500

/** Laufzeit eines Musters: Zeitraffer wie im Dev-Mock. */
const MS_PER_POINT = 120
const MIN_DURATION_MS = 8000
const MAX_DURATION_MS = 600000

interface DemoPlaylist {
  content: string
  items: string[]
  shuffle: boolean
  loop: boolean
}

interface DemoState {
  patterns: Map<string, string>
  assets: Map<string, Blob>
  playlists: Map<string, DemoPlaylist>
  settings: SandSettings
  running: boolean
  paused: boolean
  file: string
  startedMs: number
  pausedAtMs: number
  durationMs: number
  feed: number
  manualTheta: number
  manualRho: number
  lastTheta: number
  lastRho: number
  activeIndex: ThrIndexedPoints | null
  playlistActive: boolean
  playlistName: string
  playlistItems: string[]
  playlistIndex: number
  playlistLast: string
  playlistShuffle: boolean
  playlistLoop: boolean
  homingStartedMs: number
  homingFromTheta: number
  homingFromRho: number
  bootMs: number
}

/** LED-Query der Firmware auf gespeicherte `LED/...`-Schluessel abbilden. */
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

/** Dateiname eines Pfads ("/patterns/a/b.thr" -> "b.thr"). */
function baseName(path: string): string {
  return path.split('/').filter(Boolean).pop() ?? path
}

/** Endung entfernen ("demo.txt" -> "demo"). */
function withoutExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

/** Winkel auf [0, 2pi) wie die Firmware normalisieren. */
function normalizeAngle(theta: number): number {
  const full = Math.PI * 2
  return ((theta % full) + full) % full
}

/** `on|true|yes|1` / `off|false|no|0` wie die Firmware (unbekannt = null). */
function parseOnOff(value: string): boolean | null {
  const text = value.trim().toLowerCase()
  if (['on', 'true', 'yes', '1'].includes(text)) return true
  if (['off', 'false', 'no', '0'].includes(text)) return false
  return null
}

/** Playlist-Text lesen: Musterzeilen plus fuehrende #-Direktiven. */
function parsePlaylist(content: string): DemoPlaylist {
  const items: string[] = []
  let shuffle = false
  let loop = false

  for (const raw of content.split(/\r?\n/)) {
    const directive = /^\s*#\s*([a-z_]+)\s*=\s*(\S+)/i.exec(raw)
    if (directive) {
      const key = directive[1].toLowerCase()
      const value = directive[2].toLowerCase()
      const flag = parseOnOff(value)
      if (key === 'shuffle' && flag !== null) shuffle = flag
      else if (key === 'repeat' && flag !== null) loop = flag
      else if (key === 'mode') loop = value === 'loop' || flag === true
      continue
    }
    const line = raw.split('#')[0].trim()
    if (line) items.push(line.startsWith('/') ? line : `/patterns/${line}`)
  }

  return { content, items, shuffle, loop }
}

/** Musterreihenfolge mischen (wie `$Playlist/Shuffle`). */
function shuffled<T>(items: T[]): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    const swap = result[index]
    result[index] = result[other]
    result[other] = swap
  }
  return result
}

function demoTime(): TimeStatus {
  const now = new Date()
  return {
    epoch: Math.floor(now.getTime() / 1000),
    synced: false,
    local: now.toISOString(),
    tz: 'lokal',
  }
}

/** Punkte eines Beispielmusters (gleiche Formen wie im Dev-Mock). */
function demoPoints(name: string): Array<[number, number]> {
  const short = name.split('/').pop() ?? name
  const points: Array<[number, number]> = []

  if (short === 'stern') {
    for (let index = 0; index <= 300; index++) {
      const t = index / 300
      const angle = t * Math.PI * 2 * 5
      points.push([angle, 0.25 + 0.7 * Math.abs(Math.cos(angle * 2.5))])
    }
  } else if (short === 'lissajous') {
    for (let index = 0; index <= 500; index++) {
      const t = (index / 500) * Math.PI * 2
      points.push([t, Math.min(1, Math.abs(Math.sin(t * 3) * 0.6 + Math.cos(t * 2) * 0.35))])
    }
  } else if (short === 'raster') {
    for (let row = 0; row <= 8; row++) {
      for (let col = 0; col <= 40; col++) {
        const x = (col / 40) * 2 - 1
        const y = (row / 8) * 2 - 1
        points.push([Math.atan2(x, y) + Math.PI, Math.sqrt(x * x + y * y)])
      }
    }
  } else {
    for (let index = 0; index <= 400; index++) {
      const t = index / 400
      points.push([t * Math.PI * 8, t * 0.95])
    }
  }
  return points
}

function demoThr(name: string): string {
  const body = demoPoints(name)
    .map(([theta, rho]) => `${theta.toFixed(5)} ${rho.toFixed(5)}`)
    .join('\n')
  return `# Demo: ${name}\n${body}\n`
}

/**
 * Demo-Client: gleiche Schnittstelle wie `TableClient`, aber mit vollstaendiger
 * Simulation im Speicher statt Netzwerk.
 */
export class DemoTableClient extends TableClient {
  override readonly demo = true

  private readonly state: DemoState

  constructor() {
    // Leere Basis-URL: Es wird nie eine Anfrage abgesetzt.
    super('')

    const settings: SandSettings = {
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
      'Sand/HomingMode': 'crash',
      'Sand/ThetaOffset': '0',
    }

    const patterns = new Map<string, string>()
    for (const name of ['demo/spirale', 'demo/stern', 'demo/lissajous', 'demo/raster']) {
      patterns.set(`/patterns/${name}.thr`, demoThr(name))
    }

    const demoPlaylist = '# repeat=off\n# shuffle=off\n/patterns/demo/spirale.thr\n/patterns/demo/stern.thr\n'

    this.state = {
      patterns,
      assets: new Map(),
      playlists: new Map([['demo.txt', parsePlaylist(demoPlaylist)]]),
      settings,
      running: false,
      paused: false,
      file: '',
      startedMs: 0,
      pausedAtMs: 0,
      durationMs: 0,
      feed: 500,
      manualTheta: 0,
      manualRho: 0,
      lastTheta: 0,
      lastRho: 0,
      activeIndex: null,
      playlistActive: false,
      playlistName: '',
      playlistItems: [],
      playlistIndex: 0,
      playlistLast: '',
      playlistShuffle: false,
      playlistLoop: false,
      homingStartedMs: 0,
      homingFromTheta: 0,
      homingFromRho: 0,
      bootMs: Date.now(),
    }
  }

  // --- Simulation ---------------------------------------------------------

  /** Kugelposition zum Fortschritt aus der aktiven .thr (oder Ersatzspirale). */
  private positionAt(progress: number): { theta: number; rho: number } {
    const index = this.state.activeIndex
    if (index && index.points.length > 0) {
      const point = thrPointAt(index.points, pointIndexForProgress(index, progress))
      return { theta: normalizeAngle(point.theta), rho: Math.max(0, Math.min(1, point.rho)) }
    }
    return { theta: normalizeAngle(progress * Math.PI * 2), rho: progress }
  }

  /** Muster (optional Teil einer Playlist) starten. */
  private startRun(path: string): void {
    const state = this.state
    const target = path.startsWith('/') ? path : `/${path}`
    const content = state.patterns.get(target) ?? ''

    state.running = true
    state.paused = false
    state.pausedAtMs = 0
    state.file = target
    state.startedMs = Date.now()
    state.activeIndex = content ? parseThrIndexed(content) : null

    const count = state.activeIndex?.points.length ?? 0
    const perPoint = MS_PER_POINT * (500 / Math.max(50, state.feed))
    state.durationMs =
      count > 0
        ? Math.max(MIN_DURATION_MS, Math.min(MAX_DURATION_MS, Math.round(count * perPoint)))
        : MIN_DURATION_MS

    const start = this.positionAt(0)
    state.lastTheta = start.theta
    state.lastRho = start.rho
  }

  /** Einzelmuster starten; eine laufende Playlist wird beendet. */
  private startSingle(path: string): void {
    const state = this.state
    state.playlistActive = false
    state.playlistName = ''
    state.playlistItems = []
    state.playlistIndex = 0
    state.playlistShuffle = false
    state.playlistLoop = false
    this.startRun(path)
  }

  /** Aktuelles Muster beenden und ggf. das naechste Playlist-Element starten. */
  private finishCurrentItem(): void {
    const state = this.state
    state.manualTheta = state.lastTheta
    state.manualRho = state.lastRho

    if (state.playlistActive && state.playlistIndex + 1 < state.playlistItems.length) {
      state.playlistLast = baseName(state.file)
      state.playlistIndex += 1
      this.startRun(state.playlistItems[state.playlistIndex])
      return
    }

    if (state.playlistActive && state.playlistLoop && state.playlistItems.length > 0) {
      state.playlistLast = baseName(state.file)
      state.playlistIndex = 0
      if (state.playlistShuffle) state.playlistItems = shuffled(state.playlistItems)
      this.startRun(state.playlistItems[0])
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

  /** Alles anhalten (Muster und Playlist). */
  private stopAll(): void {
    const state = this.state
    state.manualTheta = state.lastTheta
    state.manualRho = state.lastRho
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

  /** Playlist per Namen starten (mit oder ohne ".txt"). */
  private startPlaylist(name: string): boolean {
    const state = this.state
    const wanted = name.trim()
    if (!wanted) return false

    const key = state.playlists.has(wanted)
      ? wanted
      : state.playlists.has(`${wanted}.txt`)
        ? `${wanted}.txt`
        : [...state.playlists.keys()].find(
            (entry) => withoutExtension(entry) === withoutExtension(wanted),
          )

    if (!key) return false
    const playlist = state.playlists.get(key)
    if (!playlist || playlist.items.length === 0) return false

    state.playlistActive = true
    state.playlistName = withoutExtension(key)
    state.playlistShuffle = playlist.shuffle
    state.playlistLoop = playlist.loop
    state.playlistItems = playlist.shuffle ? shuffled(playlist.items) : [...playlist.items]
    state.playlistIndex = 0
    state.playlistLast = ''
    this.startRun(state.playlistItems[0])
    return true
  }

  /** Naechstes Playlist-Element oder kompletter Stop. */
  private advancePlaylist(): void {
    const state = this.state
    if (!state.playlistActive) {
      this.stopAll()
      return
    }
    state.playlistLast = baseName(state.file)
    if (state.playlistIndex + 1 < state.playlistItems.length) {
      state.playlistIndex += 1
      this.startRun(state.playlistItems[state.playlistIndex])
      return
    }
    if (state.playlistLoop) {
      state.playlistIndex = 0
      if (state.playlistShuffle) state.playlistItems = shuffled(state.playlistItems)
      this.startRun(state.playlistItems[0])
      return
    }
    this.stopAll()
  }

  // --- Lesende Schnittstelle ---------------------------------------------

  override async status(): Promise<SandStatus> {
    const state = this.state
    const now = Date.now()

    // Homing: kurze Animation zur Mitte, danach Idle bei 0/0.
    if (state.homingStartedMs > 0) {
      const t = Math.min(1, (now - state.homingStartedMs) / HOMING_MS)
      const theta = state.homingFromTheta * (1 - t)
      const rho = state.homingFromRho * (1 - t)
      if (t >= 1) {
        state.homingStartedMs = 0
        state.manualTheta = 0
        state.manualRho = 0
        state.lastTheta = 0
        state.lastRho = 0
      }
      return this.buildStatus({
        theta,
        rho,
        tableState: 'Home',
        running: true,
        progress: 0,
        file: '',
      })
    }

    let progress = 0
    if (state.running) {
      const nowMs = state.paused && state.pausedAtMs > 0 ? state.pausedAtMs : now
      progress = Math.max(0, Math.min(1, (nowMs - state.startedMs) / state.durationMs))
      if (progress >= 1 && !state.paused) {
        this.finishCurrentItem()
        progress = 0
      }
    }

    const position = state.running
      ? this.positionAt(progress)
      : { theta: state.manualTheta, rho: state.manualRho }

    if (state.running && !state.paused) {
      state.lastTheta = position.theta
      state.lastRho = position.rho
    }

    const tableState = state.running ? (state.paused ? 'Hold' : 'Run') : 'Idle'
    return this.buildStatus({
      theta: position.theta,
      rho: position.rho,
      tableState,
      running: state.running,
      progress: state.running ? progress : 0,
      file: state.running ? `/sd${state.file}` : '',
    })
  }

  /** Status-JSON aus dem aktuellen Simulationszustand bauen. */
  private buildStatus(input: {
    theta: number
    rho: number
    tableState: string
    running: boolean
    progress: number
    file: string
  }): SandStatus {
    const state = this.state
    const now = Date.now()
    const ledEffect = state.settings['LED/Effect'] ?? 'off'
    const ledBrightness = Number(state.settings['LED/Brightness'] ?? 0)
    const next = state.playlistItems[state.playlistIndex + 1]

    return {
      state: input.tableState,
      kinematics: 'ThetaRho',
      theta: input.theta,
      rho: input.rho,
      feed: state.feed,
      feed_override: 100,
      running: input.running,
      file: input.file,
      progress: input.progress,
      elapsed: state.running ? Math.floor((now - state.startedMs) / 1000) : 0,
      playlist: {
        active: state.playlistActive,
        index: state.playlistIndex,
        total: state.playlistItems.length,
        name: state.playlistName,
        next: next ? baseName(next) : '',
        last: state.playlistLast,
        clearing: false,
        quiet: false,
      },
      led: {
        effect: ledEffect,
        active: ledEffect,
        brightness: Number.isFinite(ledBrightness) ? ledBrightness : 0,
        rgbw: false,
      },
      sd_ok: true,
      last_reset: 'power_on',
      uptime: Math.floor((now - state.bootMs) / 1000),
      heap: 145000,
      heap_min: 98000,
      heap_largest: 60000,
      fw: 'demo-0.1',
      mcu: 'demo',
      mac: '',
      hostname: 'ONLINE-DEMO',
      time: demoTime(),
    }
  }

  override async patterns(): Promise<string[]> {
    return [...this.state.patterns.keys()]
      .filter((path) => /\.thr$/i.test(path))
      .map((path) => path.replace(/^\/patterns\//, ''))
      .sort()
  }

  override async playlists(): Promise<string[]> {
    return [...this.state.playlists.keys()].sort()
  }

  override async settings(): Promise<SandSettings> {
    return { ...this.state.settings }
  }

  override async fetchFile(path: string): Promise<string> {
    const target = this.normalize(path)
    const pattern = this.state.patterns.get(target)
    if (pattern !== undefined) return pattern

    const playlist = this.state.playlists.get(baseName(target))
    if (playlist && target.startsWith('/playlists/')) return playlist.content

    throw new TableError(`Demo: Datei ${target} ist nicht vorhanden`, 404)
  }

  override async fetchBlob(path: string, _signal?: AbortSignal): Promise<Blob> {
    const asset = this.state.assets.get(this.normalize(path))
    if (asset) return asset
    // 404 laesst die UI auf die .thr-Punkte zurueckfallen.
    throw new TableError('Demo: kein Vorschaubild vorhanden', 404)
  }

  override async bootlog(): Promise<string> {
    return 'Online-Demo: Simulation im Browser, kein Board angeschlossen.\n'
  }

  override async log(): Promise<string> {
    return 'Online-Demo: simulierte Firmware ohne echte Logs.\n'
  }

  override async coredump(): Promise<CoredumpInfo> {
    return { present: false }
  }

  override async time(): Promise<TimeStatus> {
    return demoTime()
  }

  // --- Schreibende Schnittstelle -----------------------------------------

  override async upload(path: string, content: string): Promise<UploadResponse> {
    const target = this.normalize(path)
    if (target.startsWith('/playlists/')) {
      this.state.playlists.set(baseName(target), parsePlaylist(content))
    } else {
      this.state.patterns.set(target, content)
    }
    return this.uploadResponse(target)
  }

  override async uploadBlob(path: string, blob: Blob): Promise<UploadResponse> {
    const target = this.normalize(path)
    this.state.assets.set(target, blob)
    return this.uploadResponse(target)
  }

  override async deleteFile(dir: string, filename: string): Promise<UploadResponse> {
    if (dir.startsWith('/playlists')) {
      this.state.playlists.delete(filename)
    } else {
      const target = `${dir}/${filename}`.replace(/\/+/g, '/')
      this.state.patterns.delete(target)
      this.state.assets.delete(target)
    }
    return this.uploadResponse(dir)
  }

  private uploadResponse(path: string): UploadResponse {
    const dir = path.slice(0, path.lastIndexOf('/')) || '/'
    return {
      status: 'ok',
      path: dir,
      files: [
        ...[...this.state.patterns.keys()].map((entry) => ({
          name: baseName(entry),
          size: this.state.patterns.get(entry)?.length ?? 0,
        })),
        ...[...this.state.playlists.keys()].map((entry) => ({ name: entry, size: 0 })),
      ],
      total: 'Demo-Speicher',
      used: 'Demo-Speicher',
      occupation: 0,
    }
  }

  override async command(plain: string, _signal?: AbortSignal): Promise<string> {
    const state = this.state

    if (plain === '$Playlist/Stop') {
      this.stopAll()
      return 'ok'
    }
    if (plain === '$Playlist/Skip') {
      this.advancePlaylist()
      return 'ok'
    }
    if (plain === '$X' || plain === '$Sand/Unlock') {
      return 'ok'
    }

    const homingMode = /^\$Sand\/HomingMode=(crash|sensor)$/.exec(plain)
    if (homingMode) {
      state.settings['Sand/HomingMode'] = homingMode[1]
      return 'ok'
    }

    const thetaOffset = /^\$Sand\/ThetaOffset=(-?\d+)$/.exec(plain)
    if (thetaOffset) {
      state.settings['Sand/ThetaOffset'] = thetaOffset[1]
      return 'ok'
    }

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
      return 'ok'
    }

    const playlistRun = /^\$Playlist\/Run=(.+)$/.exec(plain)
    if (playlistRun) {
      if (!this.startPlaylist(playlistRun[1])) {
        throw new TableError('Demo: Playlist nicht gefunden', 500)
      }
      return 'ok'
    }

    const runMatch = /^\$Sand\/Run=([^\s]+)/.exec(plain) ?? /^\$SD\/Run=([^\s]+)/.exec(plain)
    if (runMatch) {
      this.startSingle(runMatch[1])
      return 'ok'
    }

    return 'ok'
  }

  override async run(patternPath: string, _clear?: string): Promise<string> {
    this.startSingle(patternPath)
    return 'ok'
  }

  override async stop(): Promise<string> {
    this.stopAll()
    return 'ok'
  }

  override async pause(): Promise<string> {
    const state = this.state
    if (state.running && !state.paused) {
      state.paused = true
      state.pausedAtMs = Date.now()
    }
    return 'ok'
  }

  override async resume(): Promise<string> {
    const state = this.state
    if (state.paused && state.pausedAtMs > 0) {
      state.startedMs += Date.now() - state.pausedAtMs
      state.pausedAtMs = 0
    }
    state.paused = false
    return 'ok'
  }

  override async home(): Promise<string> {
    const state = this.state
    const position = state.running
      ? this.positionAt(Math.min(1, (Date.now() - state.startedMs) / state.durationMs))
      : { theta: state.manualTheta, rho: state.manualRho }

    this.stopAll()
    state.homingFromTheta = position.theta
    state.homingFromRho = position.rho
    state.homingStartedMs = Date.now()
    return 'ok'
  }

  override async setFeed(mm: number): Promise<string> {
    const state = this.state
    const feed = Math.max(1, Math.min(100000, Math.round(mm)))

    // Fortschritt erhalten und die Restlaufzeit an die neue Geschwindigkeit
    // anpassen (wie eine Live-Feedrate in der Firmware).
    const progress =
      state.running && state.durationMs > 0
        ? Math.max(0, Math.min(1, (Date.now() - state.startedMs) / state.durationMs))
        : 0

    state.feed = feed
    state.settings['THR/Feed'] = String(feed)

    const count = state.activeIndex?.points.length ?? 0
    if (count > 0) {
      const perPoint = MS_PER_POINT * (500 / Math.max(50, feed))
      state.durationMs = Math.max(
        MIN_DURATION_MS,
        Math.min(MAX_DURATION_MS, Math.round(count * perPoint)),
      )
      if (state.running) state.startedMs = Date.now() - progress * state.durationMs
    }
    return 'ok'
  }

  override async goto(theta?: number, rho?: number): Promise<string> {
    const state = this.state
    if (state.running) throw new TableError('Demo: Positionieren nur im Leerlauf', 400)
    if (theta !== undefined && Number.isFinite(theta)) state.manualTheta = theta
    if (rho !== undefined && Number.isFinite(rho)) state.manualRho = Math.min(1, Math.max(0, rho))
    return 'ok'
  }

  override async setLed(params: LedParams): Promise<string> {
    const state = this.state
    for (const [param, value] of Object.entries(params)) {
      if (value === undefined) continue
      const key = LED_SETTING_KEYS[param]
      if (!key) continue

      if (param === 'color' || param === 'color2') {
        const hex = String(value).replace(/^#/, '').toUpperCase()
        if (!/^[0-9A-F]{6}$/.test(hex)) {
          throw new TableError(`Demo: ungueltige LED-Farbe ${String(value)}`, 400)
        }
        state.settings[key] = hex
      } else {
        state.settings[key] = String(value)
      }
    }
    return 'ok'
  }

  override async runPlaylist(name: string): Promise<string> {
    if (!this.startPlaylist(name)) throw new TableError('Demo: Playlist nicht gefunden', 404)
    return 'ok'
  }

  override async skipPlaylist(): Promise<string> {
    this.advancePlaylist()
    return 'ok'
  }

  override async stopPlaylist(): Promise<string> {
    this.stopAll()
    return 'ok'
  }

  /** SD-/Board-Pfade auf die interne Ablage normalisieren. */
  private normalize(path: string): string {
    const withoutSd = path.replace(/^\/?sd\//, '')
    return withoutSd.startsWith('/') ? withoutSd : `/${withoutSd}`
  }
}
