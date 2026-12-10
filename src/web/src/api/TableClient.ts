// Duenner HTTP-Client fuer die Sandtisch-API.
//
// Warum kein SDK/Framework: Die Firmware bietet bewusst eine kleine, stabile
// HTTP/JSON-Oberflaeche ohne WebSockets (siehe docs/PROJEKT.md 2.1/2.4), und
// die App soll ohne Backend im Browser laufen. Ein `fetch`-Wrapper mit
// Timeout, Fehlertext und 503-Behandlung reicht dafuer vollstaendig.
//
// Quelle des Vertrags: docs/PROJEKT.md, Teil A, Abschnitte 2.2-2.4 und
// original-source/dune-weaver-firmware/API.md (+ COMMANDS.md).

import type {
  CoredumpInfo,
  LedParams,
  SandSettings,
  SandStatus,
  TimeStatus,
  UploadResponse,
} from './types'

/** Standard-Timeout fuer kurze Anfragen (Status, Kommandos). */
const DEFAULT_TIMEOUT_MS = 5000

/** Uploads duerfen laenger dauern: die SD-Karte des ESP32 ist langsam. */
const UPLOAD_TIMEOUT_MS = 60000

/** Datei-Reads (`.thr` fuer die Vorschau) sind ebenfalls langsam. */
const FILE_TIMEOUT_MS = 20000

/** Fehler mit HTTP-Kontext, damit die UI gezielt reagieren kann. */
export class TableError extends Error {
  readonly status?: number
  readonly body?: string

  constructor(message: string, status?: number, body?: string) {
    super(message)
    this.name = 'TableError'
    this.status = status
    this.body = body
  }

  /** Die Firmware shedded Last mit 503 `busy: low memory` (API.md). */
  get isBusy(): boolean {
    return this.status === 503
  }
}

export interface TableClientOptions {
  /** Timeout fuer kurze Anfragen in Millisekunden. */
  timeoutMs?: number
}

export class TableClient {
  /** Basis-URL ohne abschliessenden Slash; '' = gleiche Origin (Mock). */
  readonly baseUrl: string
  /** true bei rein lokalem Demo-Betrieb ohne Backend (z. B. auf GitHub Pages). */
  readonly demo: boolean = false
  private readonly timeoutMs: number

  constructor(baseUrl: string, options: TableClientOptions = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  }

  /** Zustand lesen (Poll ~1 Hz). */
  async status(signal?: AbortSignal): Promise<SandStatus> {
    const data = await this.request<SandStatus>('/sand_status', { signal })

    // Die Firmware meldet waehrend eines Feed-Holds nicht "Hold", sondern
    // "Hold:0" (Hold abgeschlossen) bzw. "Hold:1" (wird noch abgeschlossen).
    // Quelle: src/firmware/FluidNC/src/Report.cpp, state_name(); der Status
    // uebernimmt den Wert direkt in SandApi.cpp, statusJson().
    // Wir normalisieren an der API-Grenze, damit alle UI-Pruefungen auf
    // `state === 'Hold'` funktionieren.
    if (typeof data.state === 'string' && data.state.startsWith('Hold')) {
      return { ...data, state: 'Hold' }
    }
    return data
  }

  /**
   * Musterkatalog lesen.
   * Die Firmware liefert ein JSON-Array von Pfaden **relativ zu `/patterns`**
   * (z. B. `"custom/star.thr"`) - sowohl fuer das Manifest `index.json` als
   * auch fuer den Live-Fallback. Quelle: API.md, `GET /sand_patterns`.
   */
  async patterns(signal?: AbortSignal): Promise<string[]> {
    const data = await this.request<unknown>('/sand_patterns', { signal })
    if (!Array.isArray(data)) {
      throw new TableError('/sand_patterns lieferte kein JSON-Array')
    }
    return data.filter((item): item is string => typeof item === 'string')
  }

  /**
   * Playlists aus `/playlists` lesen.
   * Die Firmware liefert **Dateinamen mit `.txt`** (nur die oberste Ebene).
   * Quelle: WebServer.cpp, `handleSandPlaylists()` / `streamDirJson()`.
   */
  async playlists(signal?: AbortSignal): Promise<string[]> {
    const data = await this.request<unknown>('/sand_playlists', { signal })
    if (!Array.isArray(data)) {
      throw new TableError('/sand_playlists lieferte kein JSON-Array')
    }
    return data.filter((item): item is string => typeof item === 'string')
  }

  /**
   * Rohe GET-Route als Text. Fuer die Diagnose-Routen der Firmware
   * (`/sand_bootlog`, `/sand_log`), die bewusst kein JSON liefern.
   * Quelle: docs/firmware/API.md, Tabelle "Diagnostic endpoints".
   */
  async getText(path: string, options: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<string> {
    return this.requestText(path, options)
  }

  /** Boot-Log (RTC-RAM) der Firmware. */
  async bootlog(signal?: AbortSignal): Promise<string> {
    return this.getText('/sand_bootlog', { signal })
  }

  /** Laufendes Ereignis-Log (RAM, geht beim Neustart verloren). */
  async log(signal?: AbortSignal): Promise<string> {
    return this.getText('/sand_log', { signal })
  }

  /** Letzter Crash-Report (Flash, ueberlebt einen Neustart). */
  async coredump(signal?: AbortSignal): Promise<CoredumpInfo> {
    return this.request<CoredumpInfo>('/sand_coredump', { signal })
  }

  /** Uhrzeit/NTP-Status der Firmware. */
  async time(signal?: AbortSignal): Promise<TimeStatus> {
    return this.request<TimeStatus>('/sand_time', { signal })
  }

  /** App-Einstellungen (LED, Playlist, Feed) als String-Map lesen. */
  async settings(signal?: AbortSignal): Promise<SandSettings> {
    const data = await this.request<unknown>('/sand_settings', { signal })
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      throw new TableError('/sand_settings lieferte kein JSON-Objekt')
    }
    const settings: SandSettings = {}
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (typeof value === 'string') settings[key] = value
      else if (typeof value === 'number' || typeof value === 'boolean') settings[key] = String(value)
    }
    return settings
  }

  /**
   * LEDs live einstellen (`/sand_led`).
   *
   * Anders als `$LED/...` schreibt diese Route **nicht** ins Flash und wirkt
   * auch mitten im Muster. Die Firmware kennt keinen `power`-Parameter; Aus
   * schalten geht ueber `effect=off`. Quelle: WebServer.cpp, `handleSandLed()`.
   */
  async setLed(params: LedParams): Promise<string> {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) continue
      query.set(key, String(value))
    }
    if ([...query.keys()].length === 0) {
      throw new TableError('setLed: keine Parameter uebergeben')
    }
    return this.requestText(`/sand_led?${query.toString()}`)
  }

  /** Playlist starten (`$Playlist/Run=<name>`; `.txt` ist optional). */
  async runPlaylist(name: string): Promise<string> {
    const clean = name.trim()
    if (!clean) throw new TableError('runPlaylist: Name fehlt')
    return this.command(`$Playlist/Run=${clean}`)
  }

  /** Naechstes Muster der laufenden Playlist (`$Playlist/Skip`). */
  async skipPlaylist(): Promise<string> {
    return this.command('$Playlist/Skip')
  }

  /** Gesamte Playlist stoppen (`$Playlist/Stop`). */
  async stopPlaylist(): Promise<string> {
    return this.command('$Playlist/Stop')
  }

  /**
   * Datei auf die SD-Karte legen.
   *
   * Besonderheit der Firmware: Der Multipart-**Dateiname** ist der komplette
   * Zielpfad (`filename=/patterns/x.thr`); zusaetzlich erwartet sie ein Feld
   * `<pfad>S` mit der Groesse in Bytes. Ein `path`-Argument wird ignoriert.
   * Quelle: API.md, Abschnitt "Upload" und COMMANDS.md.
   */
  async upload(path: string, content: string): Promise<UploadResponse> {
    const bytes = new TextEncoder().encode(content)
    return this.uploadBlob(path, new Blob([bytes], { type: 'text/plain' }))
  }

  /**
   * Binaerdatei auf die SD-Karte legen (z. B. ein Vorschaubild).
   *
   * Derselbe Multipart-Vertrag wie `upload()`: Der Dateiname ist der
   * komplette Zielpfad, das Feld `<pfad>S` traegt die Groesse. Die Firmware
   * legt fehlende Elternordner beim Upload selbst an, deshalb ist fuer
   * `/patterns/cached_images/<unterordner>/<name>.png` kein separates
   * `createdir` noetig (WebServer.cpp, `create_directories(fpath.parent_path())`).
   */
  async uploadBlob(path: string, blob: Blob): Promise<UploadResponse> {
    const target = path.startsWith('/') ? path : `/${path}`
    const form = new FormData()

    // Groessenfeld: Name ist "<zielpfad>S" (siehe API.md).
    form.append(`${target}S`, String(blob.size))
    // Datei: Name UND Dateiname sind der Zielpfad.
    form.append(target, blob, target)

    return this.request<UploadResponse>('/upload', {
      method: 'POST',
      body: form,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    })
  }

  /** Datei auf der SD-Karte loeschen. */
  async deleteFile(dir: string, filename: string): Promise<UploadResponse> {
    const query = new URLSearchParams({ path: dir, action: 'delete', filename, dontlist: 'yes' })
    return this.request<UploadResponse>(`/upload?${query.toString()}`)
  }

  /**
   * Datei von der SD-Karte holen (z. B. eine `.thr` fuer die Vorschau).
   *
   * Die Firmware liefert Dateien ueber den Datei-Handler: `GET /sd/<pfad>`,
   * z. B. `/sd/patterns/star.thr`. `path` ist der Pfad *auf der SD-Karte*
   * ("/patterns/star.thr"); das "/sd" setzt die Methode. Das ist genau der
   * Weg, den auch die Original-App fuer die Vorschau nimmt ("The app fetches
   * the `.thr` and renders the polar preview locally", API.md, Abschnitt
   * "Fetch a file").
   *
   * Achtung: Die Route ist im Passwort-Modus geschuetzt; bei 503 (Board
   * unter Speicherdruck) sollte der Aufrufer spaeter erneut versuchen.
   */
  async fetchFile(path: string, signal?: AbortSignal): Promise<string> {
    const target = path.startsWith('/') ? path : `/${path}`
    return this.requestText(`/sd${target}`, { signal, timeoutMs: FILE_TIMEOUT_MS })
  }

  /**
   * Binaerdatei von der SD-Karte holen (z. B. ein Vorschaubild).
   *
   * Gleiche Route wie `fetchFile()`, nur ohne Umwandlung in Text. Die
   * Vorschaubilder liegen neben den Mustern unter `/patterns/cached_images/`.
   */
  async fetchBlob(path: string, signal?: AbortSignal): Promise<Blob> {
    const target = path.startsWith('/') ? path : `/${path}`
    return this.requestBlob(`/sd${target}`, { signal, timeoutMs: FILE_TIMEOUT_MS })
  }

  /**
   * Rohkommando senden (`/command?plain=...`).
   * Antwort ist Text: `ok` oder `Error: ...` mit HTTP 500.
   */
  async command(plain: string, signal?: AbortSignal): Promise<string> {
    const query = encodeCommand(plain)
    return this.requestText(`/command?plain=${query}`, { signal })
  }

  /** Muster starten; optional mit Clear-Modus (`none|adaptive|in|out|sideway|random`). */
  async run(patternPath: string, clear?: string): Promise<string> {
    const suffix = clear && clear !== 'none' ? ` clear=${clear}` : ''
    return this.command(`$Sand/Run=${patternPath}${suffix}`)
  }

  async stop(): Promise<string> {
    return this.requestText('/sand_stop')
  }

  async pause(): Promise<string> {
    return this.requestText('/sand_pause')
  }

  async resume(): Promise<string> {
    return this.requestText('/sand_resume')
  }

  async home(): Promise<string> {
    return this.requestText('/sand_home')
  }

  /**
   * Basis-Feedrate live setzen (motor mm/min, ThetaRho-Tische).
   *
   * Anders als `$THR/Feed` schreibt `/sand_feed?mm=` **nicht** ins Flash und
   * wirkt auch mitten im Muster. Der Wert wird von `/sand_status` als `feed`
   * zurueckgemeldet. Quelle: WebServer.cpp `handleSandFeed()` und PROJEKT.md
   * Teil A, Abschnitt 2.2.
   */
  async setFeed(mm: number): Promise<string> {
    return this.requestText(`/sand_feed?mm=${Math.round(mm)}`)
  }

  /** Manuell positionieren (nur Idle); Werte absolut. */
  async goto(theta?: number, rho?: number): Promise<string> {
    const query = new URLSearchParams()
    if (theta !== undefined) query.set('theta', String(theta))
    if (rho !== undefined) query.set('rho', String(rho))
    return this.requestText(`/sand_goto?${query.toString()}`)
  }

  // --- intern -------------------------------------------------------------

  private async request<T>(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
    const text = await this.requestText(path, init)
    if (text.length === 0) {
      return undefined as T
    }
    try {
      return JSON.parse(text) as T
    } catch {
      throw new TableError(`${path}: Antwort ist kein JSON`, undefined, text)
    }
  }

  private async requestText(
    path: string,
    init: RequestInit & { timeoutMs?: number; signal?: AbortSignal | null } = {},
  ): Promise<string> {
    const response = await this.fetchResponse(path, init)
    return response.text()
  }

  private async requestBlob(
    path: string,
    init: RequestInit & { timeoutMs?: number; signal?: AbortSignal | null } = {},
  ): Promise<Blob> {
    const response = await this.fetchResponse(path, init)
    return response.blob()
  }

  /**
   * Anfrage ausfuehren, Timeout/Signal verbinden und HTTP-Fehler in
   * `TableError` uebersetzen. Der Body bleibt ungelesen, damit der Aufrufer
   * ihn als Text oder Blob auswerten kann.
   */
  private async fetchResponse(
    path: string,
    init: RequestInit & { timeoutMs?: number; signal?: AbortSignal | null } = {},
  ): Promise<Response> {
    const timeoutMs = init.timeoutMs ?? this.timeoutMs
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    // Externes Signal (z. B. React-Unmount) mit dem Timeout-Signal verbinden.
    if (init.signal) {
      if (init.signal.aborted) controller.abort()
      else init.signal.addEventListener('abort', () => controller.abort(), { once: true })
    }

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        // Jeder Poll ist eine eigene Verbindung; nichts cachen (API.md 2.4).
        cache: 'no-store',
      })

      if (!response.ok) {
        const text = await response.text()
        throw new TableError(
          `${path} -> HTTP ${response.status}${text ? `: ${text.trim().slice(0, 200)}` : ''}`,
          response.status,
          text,
        )
      }

      return response
    } catch (error) {
      if (error instanceof TableError) throw error
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new TableError(`${path}: Zeitueberschreitung nach ${timeoutMs} ms`)
      }
      throw new TableError(`${path}: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      clearTimeout(timer)
    }
  }
}

/**
 * Kommandos fuer `/command?plain=` kodieren.
 *
 * `$`, `/` und `=` bleiben lesbar (so wie in den curl-Beispielen der
 * Firmware-Doku), alles andere - vor allem Leerzeichen in Dateinamen und
 * Umlaute - wird prozentkodiert. Hochbytes sind laut PROJEKT.md 2.6 zu
 * vermeiden, deshalb kodieren wir sie ebenfalls.
 */
export function encodeCommand(command: string): string {
  return encodeURIComponent(command).replace(/%24/g, '$').replace(/%2F/gi, '/').replace(/%3D/g, '=')
}
