// Clientseitiger Demo-Client fuer statische Deployments (z. B. GitHub Pages).
//
// Warum: Auf einer HTTPS-Seite sind Anfragen an den Tisch unmoeglich (Mixed
// Content, CORS, Private Network Access). Statt gegen die eigene Origin zu
// pollen und 404-Fehler in der Konsole zu erzeugen, liefert dieser Client
// plausible Beispieldaten aus dem Speicher. Muster-Studio, Vorschau und
// `.thr`-Export haengen nicht am Backend und bleiben voll nutzbar.
//
// Schreibende Aktionen werden bewusst abgelehnt: Eine Demo darf keine
// Bewegung am Tisch vortaeuschen.

import { TableClient, TableError } from './TableClient'
import type {
  CoredumpInfo,
  LedParams,
  SandSettings,
  SandStatus,
  TimeStatus,
  UploadResponse,
} from './types'

/** Einheitlicher Hinweis fuer alle gesperrten Aktionen im Demo-Betrieb. */
export const DEMO_HINT =
  'Demo-Modus: Die Live-Tischsteuerung ist nur im lokalen WLAN moeglich (http://192.168.0.1/app/).'

/** Beispielmuster der Demo-Bibliothek (Pfade relativ zu /patterns). */
const DEMO_PATTERNS = ['demo/spirale.thr', 'demo/stern.thr', 'demo/lissajous.thr', 'demo/raster.thr']

/** Einstellungen, die die UI fuer LED-Editor und Player erwartet. */
const DEMO_SETTINGS: SandSettings = {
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

function demoTime(): TimeStatus {
  const now = new Date()
  return {
    epoch: Math.floor(now.getTime() / 1000),
    synced: false,
    local: now.toISOString(),
    tz: 'lokal',
  }
}

/** Beispielstatus: Tisch im Leerlauf, aber ohne echte Firmware. */
function demoStatus(): SandStatus {
  return {
    state: 'Idle',
    kinematics: 'ThetaRho',
    theta: 0,
    rho: 0,
    feed: 500,
    feed_override: 100,
    running: false,
    file: '',
    progress: 0,
    elapsed: 0,
    playlist: {
      active: false,
      index: 0,
      total: 0,
      name: '',
      next: '',
      last: '',
      clearing: false,
      quiet: false,
    },
    led: { effect: 'off', active: 'off', brightness: 0, rgbw: false },
    sd_ok: false,
    last_reset: 'power_on',
    uptime: 0,
    heap: 0,
    heap_min: 0,
    heap_largest: 0,
    fw: 'demo',
    mcu: 'demo',
    mac: '',
    hostname: 'ONLINE-DEMO',
    time: demoTime(),
  }
}

/** Dateinamen aus einem /patterns-Pfad loesen ("/sd/patterns/a/b.thr" -> "a/b"). */
function demoName(path: string): string {
  return path.replace(/^\/?(?:sd\/)?patterns\//, '').replace(/\.thr$/i, '')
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
 * Demo-Client: gleiche Schnittstelle wie `TableClient`, aber ohne Netzwerk.
 *
 * Lesende Aufrufe liefern Beispielwerte, schreibende werfen `DEMO_HINT`.
 */
export class DemoTableClient extends TableClient {
  override readonly demo = true

  constructor() {
    // Leere Basis-URL: Es wird nie eine Anfrage abgesetzt.
    super('')
  }

  /** Immer ablehnen: Demo darf keine Tischaktion vortaeuschen. */
  private refuse(): never {
    throw new TableError(DEMO_HINT)
  }

  override async status(): Promise<SandStatus> {
    return demoStatus()
  }

  override async patterns(): Promise<string[]> {
    return [...DEMO_PATTERNS]
  }

  override async playlists(): Promise<string[]> {
    return ['demo.txt']
  }

  override async settings(): Promise<SandSettings> {
    return { ...DEMO_SETTINGS }
  }

  override async fetchFile(path: string): Promise<string> {
    const name = demoName(path)
    if (DEMO_PATTERNS.includes(`${name}.thr`)) return demoThr(name)
    if (path.includes('playlists')) {
      return '# repeat=off\n/patterns/demo/spirale.thr\n'
    }
    throw new TableError(`Demo: Datei ${path} ist nicht vorhanden`, 404)
  }

  /** Kein Vorschaubild in der Demo: 404 laesst die UI auf die .thr-Punkte zurueckfallen. */
  override async fetchBlob(_path: string, _signal?: AbortSignal): Promise<Blob> {
    throw new TableError('Demo: kein Vorschaubild vorhanden', 404)
  }

  override async bootlog(): Promise<string> {
    return 'Online-Demo: kein Board angeschlossen.\n'
  }

  override async log(): Promise<string> {
    return 'Online-Demo: keine Firmware-Logs verfuegbar.\n'
  }

  override async coredump(): Promise<CoredumpInfo> {
    return { present: false }
  }

  override async time(): Promise<TimeStatus> {
    return demoTime()
  }

  override async upload(_path: string, _content: string): Promise<UploadResponse> {
    this.refuse()
  }

  override async uploadBlob(_path: string, _blob: Blob): Promise<UploadResponse> {
    this.refuse()
  }

  override async deleteFile(_dir: string, _filename: string): Promise<UploadResponse> {
    this.refuse()
  }

  override async command(_plain: string, _signal?: AbortSignal): Promise<string> {
    this.refuse()
  }

  override async run(_patternPath: string, _clear?: string): Promise<string> {
    this.refuse()
  }

  override async stop(): Promise<string> {
    this.refuse()
  }

  override async pause(): Promise<string> {
    this.refuse()
  }

  override async resume(): Promise<string> {
    this.refuse()
  }

  override async home(): Promise<string> {
    this.refuse()
  }

  override async setFeed(_mm: number): Promise<string> {
    this.refuse()
  }

  override async goto(_theta?: number, _rho?: number): Promise<string> {
    this.refuse()
  }

  override async setLed(_params: LedParams): Promise<string> {
    this.refuse()
  }

  override async runPlaylist(_name: string): Promise<string> {
    this.refuse()
  }

  override async skipPlaylist(): Promise<string> {
    this.refuse()
  }

  override async stopPlaylist(): Promise<string> {
    this.refuse()
  }
}
