# DIY Kinetischer Sandtisch — Projekt-Handbuch

**Projekt:** DIY Kinetischer Sandtisch (Eigenbau)
**Stand:** 2026-11-12
**Status:** Architektur festgelegt (Option A: Single-ESP32) · Hardware MKS-DLC32 V2.1 festgelegt (bestellt) · Firmware baut und läuft auf dem Test-ESP32 · **Client M1 (Web-App: Spirale → `.thr` → Upload → Start) implementiert und gegen den Firmware-Mock getestet** · Mechanik- und Sicherheitswerte offen
**Zweck:** Einziges Nachschlagewerk des Projekts: Systemarchitektur, Schnittstellen, Spezifikation/offene Aufgaben und Quellennachweis.
**Grundlage:** `original-source/dune-weaver` (Host-Konzept), `original-source/dune-weaver-firmware` (FluidNC-Fork für die Single-ESP32-Architektur), `original-source/sandify` (Muster-Generator).
**Verbindliche Hardware-Übersicht:** [`hardware/README.md`](../hardware/README.md)

> **Belegpflicht:** Alle hier beschriebenen Abläufe sind aus den Referenz-Repositories abgeleitet. Beim Übernehmen von Code gilt `AGENTS.md`: exakter Originalpfad im Code-Kommentar **und** Eintrag in **Teil C** dieses Dokuments.

## Inhalt

- [Teil A — Systemarchitektur & Schnittstellen](#teil-a--systemarchitektur--schnittstellen)
- [Teil B — Spezifikation & offene Aufgaben](#teil-b--spezifikation--offene-aufgaben)
- [Teil C — Quellenverzeichnis](#teil-c--quellenverzeichnis)

---

# Teil A — Systemarchitektur & Schnittstellen

**Ein Satz:** Der Nutzer bedient unsere **eigene Web-App im Browser**, die App schickt per WLAN einen HTTP-Befehl an **einen einzigen ESP32**, und dieser ESP32 rechnet das Muster selbst in Motor-Schritte um, liest die Playlist von der SD-Karte und steuert zusätzlich die LEDs.

## Auf einen Blick

### Block-Diagramm

```mermaid
flowchart TD
    U["Nutzer<br/>eigene Web-App (Browser)"] --> C1

    subgraph L1["EBENE 1 · Client (nur Bedienung)"]
        C1["UI<br/>Muster wählen · Playlist · Start/Stopp"]
        C2["Status-Anzeige<br/>pollt /sand_status"]
    end

    C1 -- "S1 · WLAN / HTTP + JSON<br/>/command · /sand_* · /sd/..." --> E1

    subgraph L2["EBENE 2 · ein ESP32 (MKS-DLC32 + FluidNC-Fork)"]
        E1["HTTP-Server & JSON-API"]
        E2["ThetaRho-Kinematik<br/>theta/rho → Motor-mm"]
        E3["Muster-Ablauf & Playlists"]
        E4["LED-Engine<br/>WS2812 / SK6812"]
        E5[("SD-Karte<br/>Muster · Playlists · Logs")]
        E1 --> E3
        E3 --> E2
        E1 --> E4
        E3 <--> E5
    end

    E2 -- "S2 · STEP / DIR / ENABLE<br/>3,3-V-Logik" --> T1
    E4 -- "LED-Daten (RMT)" --> LED1

    subgraph L3["EBENE 3 · Hardware"]
        T1["Motortreiber"]
        T1 --> M1["Schrittmotoren"]
        M1 --> M2["Riemen · Getriebe · Magnet<br/>zeichnen in den Sand"]
        SW["Endschalter / Sensoren"] -. "Homing-Signal" .-> E2
        LED1["LED-Streifen"]
    end

    C2 -. "GET /sand_status (~1 Hz)<br/>Position · Fortschritt · Fehler" .-> E1
```

### Typischer Ablauf

```mermaid
sequenceDiagram
    actor N as Nutzer
    participant APP as Client (eigene Web-App)
    participant ESP as ESP32 (FluidNC-Fork)
    participant SD as SD-Karte
    participant MOT as Motoren & Mechanik

    N->>APP: Muster starten
    APP->>ESP: GET /command?plain=$Sand/Run=/patterns/x.thr
    ESP->>SD: .thr-Datei öffnen
    loop jede Zeile "theta rho"
        SD-->>ESP: theta rho
        ESP->>ESP: ThetaRho: theta/rho → Motor-Schritte
        ESP->>MOT: STEP/DIR-Impulse
    end
    APP->>ESP: GET /sand_status (Poll ~1 Hz)
    ESP-->>APP: state, theta, rho, progress, led
    ESP-->>APP: state = Idle, progress = 1.0
    APP-->>N: "Muster fertig"
```

### Was bereits festgelegt ist

1. **Board:** **MKS-DLC32 V2.1** (ESP32, 4 MB) mit I2SO-Schieberegister.
2. **LED-Streifen:** **SEZO WS2812B ECO (WS2812E)**, 1 m, 60 LEDs, 5 V, GRB, Datenpin `gpio.18`.
3. **Motortreiber:** **TMC2209 im Standalone-Betrieb** (Microstepping per Jumper).
4. **SD-Karte:** **integrierter microSD-Slot** des V2.1 (SPI `gpio.12/13/14/15`).
5. **Client:** **ausschließlich eigene Web-App**.
6. **Potis:** Poti 1 = **LED-Helligkeit**, Poti 2 = **Feedrate-Override** (ADC-Erweiterung implementiert und auf Test-ESP32 geflasht).

### Die Entscheidungen, die noch offen sind

1. **Homing:** Sensor/Endschalter oder Crash gegen den Anschlag?
2. **Not-Aus:** Beschaltung und Wirkung.
3. **API-Passwort** und **GPLv3-Freigabe**.
4. **SD-Kartengröße / FAT32** (kurz im Meeting bestätigen).

> Diese und alle weiteren Werte stehen als ausfüllbare Checkliste in **Teil B**; das Entscheidungsprotokoll ist **Teil B, Abschnitt 5**. Die verbindliche Hardware-Übersicht steht in [`hardware/README.md`](../hardware/README.md).

### Inhaltsverzeichnis Teil A

1. [Systemüberblick](#1-systemüberblick)
2. [Schnittstelle S1: Client ⇄ ESP32](#2-schnittstelle-s1-client--esp32-httpjson)
3. [Schnittstelle S2: ESP32 ⇄ Hardware](#3-schnittstelle-s2-esp32--hardware)
4. [Firmware ⇄ Mechanik (ThetaRho)](#4-firmware--mechanik-thetarho)
5. [Ablauf im Detail](#5-ablauf-im-detail)
6. [Fehlerfälle & Sicherheit](#6-fehlerfälle--sicherheit)
7. [Architektur-Entscheidungen](#7-architektur-entscheidungen)
8. [Begriffe kurz erklärt](#8-begriffe-kurz-erklärt)
- [Anhang A: Pinout & Datenblatt](#anhang-a-pinout--datenblatt-elektronik--firmware)
- [Anhang B: Projekt-Landkarte](#anhang-b-projekt-landkarte)

---

## 1. Systemüberblick

### 1.1 Drei Ebenen

| Ebene | Wer | Aufgabe |
|---|---|---|
| **1 · Client** | Eigene Web-App im Browser | Bedienen und anzeigen. Rechnet **nichts** — schickt nur Befehle und liest Status. |
| **2 · ESP32** | ein MKS-DLC32 mit FluidNC-Fork | Alles „Denkerische“: HTTP-API, Muster lesen, theta/rho umrechnen, Playlists, LEDs, SD. |
| **3 · Hardware** | Treiber, Motoren, Mechanik, Sensoren, LED-Strip | Bewegung und Licht. |

### 1.2 Was auf dem einen ESP32 läuft

| Baustein | Datei (Referenz) | Aufgabe |
|---|---|---|
| ThetaRho-Kinematik | `FluidNC/src/Kinematics/ThetaRho.{h,cpp}` | theta/rho → Motor-Millimeter, Getriebe-Kopplung |
| `.thr`-Übersetzer | `FluidNC/src/Kinematics/ThrTranslator.{h,cpp}` | `theta rho`-Zeilen → `G90G1X…Y…F…` |
| Playlist-Runner | `FluidNC/src/Playlist.{h,cpp}`, `PlaylistParse.{h,cpp}` | SD-Playlists, Shuffle, Pausen, Clear-Muster |
| LED-Engine | `FluidNC/src/Leds.{h,cpp}`, `LedHook.h`, `LedWhite.h` | WS2812/SK6812 über RMT, Effekte, Zustands-Hooks |
| Status-API | `FluidNC/src/SandApi.{h,cpp}`, `SandStatus.{h,cpp}` | `$Sand/Status` und `/sand_*` als JSON |
| HTTP-Server | `FluidNC/src/WebUI/WebServer.cpp` | `/command`, `/sand_*`, `/upload`, `/sd/…`, `/updatefw` |
| WLAN-Portal | `WebUI/WifiConfig.*`, `CaptiveDns.*`, `WifiPortalPage.h` | Heimnetz, Fallback-Hotspot, Captive Portal |
| Zeit / Quiet Hours | `TimeKeeper`, `QuietHours.{h,cpp}` | NTP und „Still Sands“ |

**Basis:** Fork von **FluidNC v3.9.5** (Branch `thr-kinematics`), Lizenz **GPLv3**.

### 1.3 Was es bewusst nicht mehr gibt

| Nicht mehr vorhanden | Ersetzt durch |
|---|---|
| Raspberry Pi als Host | Firmware auf dem ESP32 |
| Python-Backend + React-SPA | HTTP/JSON-API; die UI lebt im Client |
| Zweiter ESP32 / WLED-Controller | LED-Engine direkt auf demselben ESP32 |
| Auto-Erkennung des Tischtyps über `steps_per_mm` | Explizite Werte in `config.yaml` |
| WebSocket-Steuerung | Zustandsloses HTTP (WebSocket ist im Build deaktiviert) |

> **Wichtig:** Die Firmware ist **headless** — sie liefert keine Web-Oberfläche aus. `GET /` zeigt nur das WLAN-Einrichtungsportal. Die eigentliche Bedienoberfläche gehört zur **eigenen Web-App** (Browser).

### 1.4 Ein Durchlauf in einem Satz

App sendet `$Sand/Run=/patterns/x.thr` → Firmware öffnet die Datei auf der SD-Karte → übersetzt jede `theta rho`-Zeile in einen Fahrbefehl → ThetaRho rechnet in Motor-Schritte um → STEP/DIR bewegt die Motoren → die Web-App pollt `/sand_status` und zeigt Fortschritt, bis `state` wieder `Idle` ist.

---

## 2. Schnittstelle S1: Client ⇄ ESP32 (HTTP/JSON)

### 2.1 Transport

| Punkt | Festlegung (Referenz) |
|---|---|
| Physik | **WLAN 2,4 GHz** (kein Kabel im Betrieb) |
| Protokoll | **HTTP/JSON**, Port **80** |
| USB | **nur zum Flashen und für die serielle Konsole** (115200 Baud), nicht zur Steuerung |
| Discovery | mDNS `_http._tcp`, TXT: `model=dune-weaver`, `api=sandtable/1`, `mac=<MAC>` |
| WebSocket | im Sandtable-Build **deaktiviert** (`_socket_server = NULL`) |
| Clients | mehrere gleichzeitig; Kommandos sind „last writer wins“ |

### 2.2 API-Routen (Auszug, stabiler Vertrag)

**Lesen — jederzeit, auch während ein Muster läuft:**

| Route | Inhalt |
|---|---|
| `GET /sand_status` | Zustand, theta/rho, Feed, Fortschritt, Playlist, LED, Heap, `sd_ok`, `last_reset` |
| `GET /sand_patterns` | Musterliste (serviert `/patterns/index.json`, falls vorhanden) |
| `GET /sand_playlists` | Playlists aus `/playlists` |
| `GET /sand_settings` | App-Einstellungen (Speed, LED, Playlist, Quiet Hours) |
| `GET /sand_time` | Uhrzeit; `?epoch=` / `?tz=` zum Setzen |
| `GET /sand_bootlog` | Boot-Log (überlebt einen Panic-Reset) |
| `GET /sand_log` | Ringpuffer der letzten ~8 KB Laufzeit-Log |
| `GET /sand_coredump` | Crash-Backtrace |
| `GET /sd/patterns/<datei>.thr` | Datei holen (Range-Requests möglich) |

**Aktionen:**

| Route / Befehl | Wirkung |
|---|---|
| `GET /command?plain=$Sand/Run=/patterns/x.thr` | Muster starten (optional `clear=…`) |
| `GET /command?plain=$SD/Run=…` | Muster ohne Clear-Logik starten |
| `GET /command?plain=$Playlist/Run=<name>` | Playlist starten |
| `GET /sand_home` | Homing gemäß `$Sand/HomingMode` |
| `GET /sand_stop` | sauber stoppen (Position bleibt) |
| `GET /sand_pause` / `GET /sand_resume` | Pause / weiter |
| `GET /sand_feed?mm=…` / `?pct=…` / `?d=up` / `?d=down` / `?d=reset` | Geschwindigkeit |
| `GET /sand_goto?theta=…&rho=…` | manuell positionieren (nur Idle) |
| `GET /sand_led?effect=…&brightness=…` | LED live ändern (auch während des Musters) |

**Dateien & Update:**

| Route | Zweck |
|---|---|
| `POST /upload` | Datei auf die SD-Karte legen (Multipart; Zielpfad steckt im Dateinamen) |
| `GET /upload?path=…&action=delete…` | Löschen/Umbenennen/Ordner |
| `POST /updatefw` | OTA-Firmware-Update (Image muss zur MCU passen) |
| `GET /files` | Dateien im internen littlefs |

### 2.3 Status-JSON (wichtigste Felder)

```json
{
  "state": "Idle | Run | Hold | Alarm | Home | Jog",
  "kinematics": "ThetaRho",
  "theta": 1.2340,
  "rho": 0.5000,
  "feed": 100,
  "feed_override": 110,
  "running": true,
  "file": "/sd/patterns/star.thr",
  "progress": 0.425,
  "elapsed": 312,
  "playlist": { "active": true, "index": 2, "total": 10, "name": "evening",
                "next": "/patterns/owl.thr", "last": "/patterns/star.thr",
                "clearing": false, "quiet": false },
  "led": { "effect": "rainbow", "active": "rainbow", "brightness": 40, "rgbw": false },
  "sd_ok": true,
  "last_reset": "power_on",
  "uptime": 86400,
  "heap": 145000, "heap_min": 98000, "heap_largest": 60000,
  "fw": "v0.2.2", "mcu": "esp32",
  "mac": "a0:b1:c2:d3:e4:f5",
  "hostname": "DWMP",
  "time": { "epoch": 1718971402, "synced": true, "local": "2026-06-21 14:03:22", "tz": "CET-1CEST" }
}
```

- **`progress`** = ausgeführte Bewegung (nicht gelesene Dateiposition); `-1` während eines Clear-Musters.
- **`playlist.next`** ist die verlässliche „als Nächstes“-Anzeige — bei Shuffle stimmt die Dateireihenfolge nicht.
- **`led.active`** = was der Streifen wirklich zeigt; `led.effect` ist nur der Wunsch.
- **`led.brightness`** = die **tatsächlich wirksame** Helligkeit (0..255): Poti-Vorgabe (`AnalogControls`) vor Live-Vorgabe vor `$LED/Brightness`. Die Web-App kann den Wert direkt anzeigen.
- **`mcu`** entscheidet, welches OTA-Image hochgeladen werden darf (`esp32` vs. `esp32s3`).

### 2.4 Polling-Regeln

- Status mit **~1 Hz** abfragen — das reicht für einen Sandtisch.
- Jeder Poll ist eine **eigene TCP-Verbindung** (`Connection: close`) — Rate ist der größte Hebel auf die Board-Last.
- Bei **`heap_largest` < ~20 KB** oder **HTTP 503 `busy: low memory`**: sofort zurückhaltender pollen (Backoff), nicht im Sekundentakt weiterhämmern.
- mDNS **nicht** im Sekundentakt browsen: der Responder schafft ~10 Anfragen/s; darüber leert sich der Heap und das Board startet neu. IP merken und als Fallback nutzen.

### 2.5 WLAN-Einrichtung

- **Heimnetz (Standard):** Tabelle verbindet sich mit dem Router; App findet sie per mDNS.
- **Fallback-Hotspot:** Schlägt der Beitritt fehl (falsches Passwort, 2,4-GHz-Netz weg), öffnet das Board `DuneWeaver-<MAC4>` mit Captive Portal.
- **Standalone:** `$WiFi/Mode=AP` → Hotspot `192.168.0.1`, App verbindet sich direkt.
- **Reconnect:** Firmware versucht es nach ~20 s, dann alle 30 s (später 2 min) — nur in sicheren Momenten (Idle, Alarm oder direkt nach einem Muster).
- Nach **10 min** ohne Heimnetz erscheint der Setup-Hotspot automatisch.

### 2.6 Sicherheit & Grenzen

- **Kein TLS, kein CORS** — LAN-Komfort, kein Schutz gegen ein feindliches Netz.
- Optionales Passwort `$Sand/Password`: sperrt Steuerbefehle und Uploads; **Lesen bleibt offen**; USB-Serial ist nie gesperrt.
- **Keine Kommandos mit Hochbytes** in `/command` senden (bricht den URL-Parser).
- **Kein `$SD/List` auf `/patterns`** — der Scan kann den Webserver blockieren; die App nutzt `/sand_patterns`.

### 2.7 Was wir für S1 festlegen müssen

1. ~~Stack der **eigenen Web-App** (Framework, Build, Hosting)~~ → **entschieden:** TypeScript + React + Vite, browser-only ohne Backend (Abschnitt 3.5).
2. ~~Polling-Intervall und Backoff-Regeln in der App~~ → **entschieden:** ~1 Hz; 3 s bei `heap_largest` < 20 KB, 8 s bei HTTP 503, 5 s nach Fehlern (Abschnitt 2.4).
3. Passwort ja/nein, und wie es verteilt wird (**offen** — die App kann optional ein `X-Sand-Key`-Header senden).
4. Umgang mit mehreren Bedienern („wer steuert gerade?“ ist App-Aufgabe; **offen**).

---

## 3. Schnittstelle S2: ESP32 ⇄ Hardware

Die Firmware-Konfiguration ist die **Übersetzungsstelle** zwischen Schaltplan und Software. Jeder Pin im Schaltplan muss dort mit Funktion, Pegel und ggf. Pull-Widerstand stehen.

### 3.1 Board-Varianten und unser Aufbau

> **Unser Tisch nutzt den MKS-DLC32 V2.1.** Die V2.1-Referenz `DW-FW-012` ist die Vorlage; der MKS DLC32 MAX (`DW-FW-013`) bleibt Vergleichsreferenz. Die verbindliche Pin-Liste steht in [`hardware/README.md`](../hardware/README.md), in [`hardware/fluidnc/config.yaml`](../hardware/fluidnc/config.yaml) und in **Anhang A** dieses Dokuments.

| Merkmal | MKS-DLC32 V2.1 (Referenz) | MKS DLC32 MAX V1.0 (Alternative) | **Unser Aufbau (V2.1)** |
|---|---|---|---|
| MCU | ESP32 (WROOM) | ESP32-S3 | ESP32 (WROOM) |
| Flash | **4 MB** (2 × 1,92 MB OTA + 192 KB littlefs) | **8 MB** | **4 MB** (Image ~86 % voll) |
| PSRAM | nein | nein | nein |
| Build-Env | `sandtable` | `sandtable_s3` | `sandtable` |
| Partitionen | `min_littlefs.csv` | `sandtable_8MB.csv` | `min_littlefs.csv` |
| Schritt-Signale | über **I2SO-Schieberegister** | direkte GPIOs | **I2SO-Schieberegister** |
| STEP/DIR X (theta) | `i2so.1` / `i2so.2` | `gpio.16` / `gpio.15:low` | `i2so.1` / `i2so.2` |
| STEP/DIR Y (rho) | `i2so.5` / `i2so.6:low` | `gpio.7` / `gpio.6` | `i2so.5` / `i2so.6:low` |
| Shared Enable | `i2so.0` | `gpio.8` | `i2so.0` (active low, ohne `:low`) |
| Endschalter X/Y | `gpio.36:low` / `gpio.35:low` | `gpio.39:low` / `gpio.40:low` | `gpio.36:low` / `gpio.35:low` ⚠️ vorläufig, Homing offen |
| SD SPI | MISO 12, MOSI 13, SCK 14, CS 15 | MISO 12, MOSI 14, SCK 13, CS 21 | MISO 12, MOSI 13, SCK 14, CS 15 (integrierter Slot) |
| LED-Daten | **`gpio.18`** | **`gpio.2`** | **`gpio.18`** |
| Step-Engine | `I2S_*` (I2SO) | `Timed` | **`I2S_STATIC`** |
| USB-Serial | CP210x/CH340 (115200) | CH340 | CH340 (beim ersten Anschluss prüfen) |
| Besonderheit | `uart1` wurde für `gpio.18` entfernt → **kein TMC2209-UART** | kein I2SO; LED auf Laser-TTL | TMC2209 **Standalone**; Potis `gpio.32`/`33` (ADC-Firmware implementiert), `macro0_pin: NO_PIN` |

**Abweichungen unseres Aufbaus gegenüber der V2.1-Referenz:**

- `macro0_pin: NO_PIN`, weil `gpio.33` als **Poti 2** (Feedrate-Override) reserviert ist.
- **Poti 1/2** auf `gpio.32`/`gpio.33` (ADC1); die ADC-Auswertung ist als `analog_controls:` (`AnalogControls`) implementiert. In der produktiven `config.yaml` bleiben beide bis zur Hardware-Prüfung auf `NO_PIN`; im Dev-Test (`config_dev_esp32.yaml`) sind sie aktiv.
- LED-Streifen mit **60 Pixeln** und **GRB** (Referenz: 75 Pixel, RGB).
- Endschalter-Pins sind **vorläufig**; das Homing-Verfahren ist noch nicht entschieden.

**Firmware-Budget:** Das ESP32-Image ist zu ca. **86 %** gefüllt. 4 MB sind das Minimum — unser V2.1 liegt genau dort. Updates und neue Features müssen das Flash-Budget im Auge behalten.

### 3.2 Wichtige FluidNC-Konfigurationsschlüssel

| Bereich | Schlüssel | Bedeutung |
|---|---|---|
| Board | `board` | **nur Anzeige-Label** (wird beim Boot geloggt); Pins stehen ausschließlich explizit in der Config |
| Kinematik | `kinematics: ThetaRho:` mit `theta_mm_per_rev`, `rho_mm`, `gear_ratio`, `invert_coupling`, `default_feed_mm_per_min` | Polar-Mathematik |
| Achsen | `axes/x/steps_per_mm`, `axes/y/steps_per_mm`, `max_rate_mm_per_min`, `acceleration_mm_per_sec2`, `max_travel_mm`, `soft_limits` | Dynamik und Grenzen |
| Motoren | `axes/.../motor0/stepstick/step_pin`, `direction_pin`, `disable_pin` | STEP/DIR/ENABLE |
| I2SO | `i2so/bck_pin`, `data_pin`, `ws_pin` | nur DLC32 V2.1 |
| SD | `spi/miso_pin`, `mosi_pin`, `sck_pin`; `sdcard/cs_pin`, `card_detect_pin`, `frequency_hz` | SD-Karte |
| LEDs | `leds/data_pin`, `num_leds`, `color_order`, `frame_ms` | WS2812/SK6812 |
| Potis | `analog_controls/brightness_pin`, `feed_pin`, mV-Grenzen, `poll_ms`, `samples`, `deadband_percent` | ADC-Auswertung (Eigenentwicklung) |
| Playlist | `playlist/folder`, `clear_from_in`, `clear_from_out`, `clear_sideway` | Clear-Muster |
| Zeit | `time/ntp`, `server`, `tz` | Quiet Hours |
| Makros | `macros/startup_line0: $Sand/Home`, `after_homing` | Auto-Homing |

### 3.3 Pin-Referenz in Kurzform

**Unser Tisch (MKS-DLC32 V2.1):** vollständige Tabelle mit Status und Abgleich-Checkliste in **Anhang A**.

**MKS DLC32 MAX (ESP32-S3, nur Vergleich):**

| Signal | Pin |
|---|---|
| X STEP / DIR | `gpio.16` / `gpio.15:low` |
| Y STEP / DIR | `gpio.7` / `gpio.6` |
| Enable (shared) | `gpio.8` |
| Endschalter X / Y | `gpio.39:low` / `gpio.40:low` |
| SD MISO / MOSI / SCK / CS | `gpio.12` / `gpio.14` / `gpio.13` / `gpio.21` |
| LED-Daten | `gpio.2` (Laser-TTL) |

> **Falle:** Auf dem MAX sind `gpio.39/40/41` geteilte Endschalter-/Probe-/Door-Netze mit Eingangskonditionierung. Sie sehen wie freie GPIOs aus, taugen aber **nicht** als LED-Datenleitung — der Streifen bleibt dunkel.

### 3.4 SD-Karte

- **Integrierter microSD-Slot** des MKS-DLC32 V2.1.
- **SPI-Anbindung** `gpio.12/13/14/15`, 8 MHz, `card_detect_pin: NO_PIN` (beim MAX würde ein Card-Detect fälschlich „nicht gefunden“ melden).
- Dateisystem **FAT32**; die Referenzbibliothek belegt ~580 MB (Muster + Thumbnails) → Karte großzügig wählen.
- Ablage: `/patterns/*.thr`, `/playlists/*.txt`, Clear-Muster im Root, `/patterns/index.json` als Katalog, Vorschaubilder unter `/patterns/cached_images/<unterordner>/<name>.png`.
- SD ist **Pflicht** — ohne Karte gibt es keine Muster und keine Playlists.

### 3.5 LEDs

- **Unser Streifen:** **SEZO WS2812B ECO (WS2812E)**, 1 m, **60 LEDs**, **5 V**, Farbordnung **GRB**, Datenpin **`gpio.18`**.
- Ansteuerung über **RMT** auf demselben ESP32; Konfiguration `data_pin`, `num_leds` (1–300), `color_order` (RGB/GRB/…/RGBW), `frame_ms` (~30 fps).
- **Ein** Streifen pro Board; der Datenpin muss ein echtes GPIO sein (kein I2SO-Pin).
- 3,3-V-Datensignal an 5-V-Streifen funktioniert bei kurzen Leitungen oft; sonst **Pegelwandler**. Zusätzlich 330–470 Ω in Reihe und 1000 µF nahe am Streifen empfohlen.
- **Strom:** 60 × ca. 60 mA ≈ **3,6 A** bei 5 V (Volllast) → eigenes Netzteil/Step-Down **≥ 5 A**, Sicherung und gemeinsame Masse.
- LEDs brauchen eine **eigene, abgesicherte Versorgung** — sie dürfen die Logik nicht abschalten.

### 3.6 Endschalter & Homing

- Zwei Endschalter (X/theta und Y/rho), in der Referenz **aktiv low** (`:low`), also **NC-Logik** empfohlen (Drahtbruch = ausgelöst).
- `homing.positive_direction`: X homt **positiv**, Y **negativ** (Referenz).
- **Sensor-Homing:** `$H` fährt auf den Schalter, zieht `pulloff_mm` zurück und nullt.
- **Crash-Homing:** `$Sand/HomingMode=crash` fährt rho blind gegen den Mittelanschlag; `$Sand/ThetaOffset` legt den theta-Nullpunkt fest.
- **Auto-Home beim Boot:** `startup_line0: $Sand/Home`; danach `after_homing` auf X0 Y0.
- `soft_limits: false` in allen Referenz-Configs → die Software begrenzt den Weg **nicht**.

### 3.7 Elektrische Signale, die dokumentiert werden müssen

- STEP/DIR: 3,3-V-Logik, Puls ~4 µs, Richtungs-Setup 1 µs.
- Endschalter: NO/NC, Pull-Up/Down, aktiver Pegel — **identisch** in Schaltplan und `config.yaml`.
- Versorgung: Logik 5 V, Motoren je nach Treiber (12/24 V), gemeinsame Masse, Not-Aus.
- LED: Datenpegel, Anzahl, Farbordnung, Versorgung, Sicherung.

### 3.8 Was für S2 noch offen ist

**Festgelegt** sind Board, Treiber, SD-Pins, LEDs und Poti-Funktionen (siehe Abschnitt 7.2 sowie **Anhang A**).

**Noch offen:**

1. **Homing-Verfahren** (Sensor/Endschalter vs. Crash) und damit Endschalter-Typ/-Beschaltung.
2. **Not-Aus** (Beschaltung, Ort, Wirkung).
3. **TMC2209-Strom** (Vref/Sense) und Microstepping-Stufe.
4. **SD-Kartengröße** und FAT32-Bestätigung.
5. **Poti-Beschaltung** (Pull-Ups/Treiberstufe auf `gpio.32`/`gpio.33` prüfen) und Kalibrierung der mV-Grenzen.

### 3.9 Firmware-Build & Testkonfiguration

**Arbeitskopie:** `src/firmware/` (DW-FW-021). Gebaut wird mit der PlatformIO-Umgebung **`sandtable`**; PlatformIO liegt nicht im PATH:

```powershell
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run -e sandtable
```

**Stand:** Der Build läuft sauber durch (`SUCCESS`, ca. 30 s inkrementell / 3 min clean). RAM ca. 24 %, Flash ca. 86 % (4-MB-Board mit `min_littlefs.csv`). Ergebnis: `src/firmware/.pio/build/sandtable/firmware.bin`. Auf dem Test-ESP32 (COM3) geflasht: Config lädt fehlerfrei, `/sand_status` antwortet, beide Potis werden initialisiert. Die ADC-Eingänge sind aktuell offen (keine Potis verdrahtet) und liefern deshalb streuende Werte.

**Zwei Konfigurationen:**

| Datei | Zweck | Potis |
|---|---|---|
| `hardware/fluidnc/config.yaml` | produktiver MKS-DLC32 V2.1 (I2SO, SD-Slot) | `NO_PIN` (bis Hardware-Prüfung) |
| `hardware/fluidnc/config_dev_esp32.yaml` | Testaufbau Einzel-ESP32 (Timed-Engine, direkte GPIOs, kein SD) | `gpio.32`/`gpio.33` aktiv |

**Auf den Test-ESP32 bringen:**

1. Firmware flashen: `pio run -e sandtable -t upload` (Port ggf. mit `--upload-port COMx`).
2. `config_dev_esp32.yaml` als `config.yaml` in den LittleFS legen, z. B. Datei nach `src/firmware/FluidNC/data/config.yaml` kopieren und `pio run -e sandtable -t uploadfs` ausführen — oder die Datei über die WebUI hochladen.
3. Serielle Konsole: 115200 Baud (`pio device monitor -e sandtable`).

> Beim `uploadfs` wird der komplette `FluidNC/data`-Ordner geschrieben; die dort liegende Referenz-`config.yaml` wird dabei überschrieben. Für den Testaufbau ist das gewollt, für den produktiven Tisch stattdessen `hardware/fluidnc/config.yaml` verwenden.

**Wichtig — keine Inline-Kommentare hinter Werten:** Der FluidNC-Tokenizer entfernt kein `# ...` am Zeilenende. `idle_ms: 0   # Text` wird als Wert `"0   # Text"` gelesen und führt zu `Configuration parse error: Expected an integer value`. Kommentare immer in eine eigene Zeile schreiben. Beide Configs sind entsprechend bereinigt.

---

## 4. Firmware ⇄ Mechanik (ThetaRho)

### 4.1 Das Musterformat `.thr`

Eine Textdatei, eine Koordinate pro Zeile:

```
# Kommentar
0.0000 0.0000      ← Preamble: erst in die Mitte, ohne theta zu drehen
0.0000 0.8500
0.1200 0.8500
...
```

- **`theta`** = Winkel in **Radiant**, akkumuliert über mehrere Umdrehungen.
- **`rho`** = Abstand von der Mitte, **0.0 … 1.0** (normiert, tischunabhängig).
- Führende `0 0`-Paare bedeuten „starte in der Mitte“; die Firmware dreht dabei theta nicht auf 0 zurück.
- Die Firmware entfernt führende ganze Umdrehungen, damit das Muster bei 0 beginnt.

### 4.2 Die Umrechnung (in der Firmware)

```
theta_scale = theta_mm_per_rev / (2π)

motorX = theta · theta_scale
motorY = rho · rho_mm + motorX · coupling

coupling = steps_per_mm_X / (gear_ratio · steps_per_mm_Y)
```

- **`motorX` / `motorY`** sind Motor-Millimeter; daraus werden mit `steps_per_mm` die Schritte.
- **`coupling`** gleicht die mechanische Kopplung zwischen Rotation und Radialachse aus.
- **`invert_coupling`** dreht das Vorzeichen, falls die Mechanik anders herum koppelt.
- Die Umrechnung ist **linear** — eine Gerade in theta/rho bleibt eine Gerade im Motorraum, es wird nicht segmentiert.

### 4.3 Referenzwerte (nur Orientierung, **nicht unsere**)

| Wert | DLC32 V2.1 (DWG) | DLC32 MAX |
|---|---|---|
| `theta_mm_per_rev` | 50 | 50 |
| `rho_mm` | 20 | 20 |
| `gear_ratio` | 6,25 | 6,25 |
| `steps_per_mm` X | 200 | 200 |
| `steps_per_mm` Y | 270 | 164 |
| `default_feed_mm_per_min` | 100 | 100 |
| `max_rate_mm_per_min` | 500 | 500 |
| `acceleration_mm_per_sec2` | 40 | 40 |

### 4.4 Kalibrierung von `steps_per_mm`

```
steps_per_mm = (Schritte pro Motorumdrehung · Mikroschritte · Getriebeübersetzung)
               / (Weg pro Umdrehung)
```

Weil Riemenscheiben-Durchmesser, Riemendehnung und Fertigungstoleranzen eingehen, muss der theoretische Wert **praktisch nachgemessen** werden:

1. Achse über einen definierten Weg fahren (z. B. 100 mm).
2. Ist-Weg messen.
3. Korrekturfaktor = Soll / Ist.
4. `steps_per_mm` damit multiplizieren.
5. Wiederholen, bis der Fehler klein genug ist.
6. Wert in `hardware/fluidnc/config.yaml` **und** in **Teil B, Abschnitt 1** dokumentieren.

> **Vorteil der neuen Architektur:** Die alte Host-Software erkannte den Tischtyp an `steps_per_mm`-Fingerabdrücken und leitete daraus die Übersetzung ab. Das ist hier **weggefallen** — die Firmware nutzt ausschließlich die explizit konfigurierten Werte. Für unseren Eigenbau ist das genau richtig.

### 4.5 Was wir für die Mechanik festlegen müssen

1. `theta_mm_per_rev` (mm Motorweg pro Armumdrehung).
2. `rho_mm` (mm Motorweg für den vollen Radialhub).
3. `gear_ratio` und `invert_coupling`.
4. `steps_per_mm` X/Y (gemessen, nicht nur gerechnet).
5. Verfahrwege in mm, max. Speed, Beschleunigung.
6. Homing-Richtung, Homing-Geschwindigkeit, Pull-Off.

> Die ausfüllbaren Checklisten und das Kalibrierprotokoll stehen in **Teil B, Abschnitt 1**.

---

## 5. Ablauf im Detail

### 5.1 Start

1. Client prüft `GET /sand_status` (erreichbar? `state`?).
2. Falls `state = Alarm`: Ursache prüfen, ggf. Homing auslösen.
3. Falls unbekannte Position (nach Stromausfall): `GET /sand_home`.
4. Client lädt Musterliste (`/sand_patterns`) und Playlists (`/sand_playlists`).

### 5.2 Muster starten

| Schritt | Wer | Was |
|---|---|---|
| 1 | Client | `GET /command?plain=$Sand/Run=/patterns/x.thr` |
| 2 | Firmware | öffnet Datei auf SD, startet Job |
| 3 | Firmware | liest Zeile → `theta rho` → G-code → Kinematik → Schritte |
| 4 | Client | pollt `/sand_status` (~1 Hz) |
| 5 | Firmware | meldet `state`, `file`, `progress`, `elapsed` |
| 6 | Firmware | Dateiende → `state = Idle`, `progress = 1.0` |

### 5.3 Pause / Stopp / Resume

| Aktion | Route | Verhalten |
|---|---|---|
| Pause | `/sand_pause` | Feed Hold; Position bleibt; Einstellungen (`$Playlist/*`, `$LED/*`, `$Sands/*`) dürfen jetzt geändert werden |
| Resume | `/sand_resume` | Bewegung läuft weiter |
| Stopp | `/sand_stop` | sauberes Abbremsen, Position bleibt, kein Re-Home nötig |
| Notaus | Hardware | Motorstrom weg — **unabhängig** von der Software |

### 5.4 Playlist

- Datei `/playlists/<name>.txt`, eine Pfadzeile pro Muster.
- Optionen: `single|loop`, Shuffle, Pause zwischen Mustern, Clear-Muster (`none|adaptive|in|out|sideway|random`).
- Unspielbare Einträge werden übersprungen; **5 Fehler in Folge** = SD defekt → Playlist bricht ab.
- `$Playlist/Autostart=<name>` startet nach dem Boot automatisch — aber erst nach erfolgreichem Homing.

### 5.5 LEDs

- `$LED/Effect`, `$LED/Palette`, `$LED/Color`, `$LED/Brightness`, `$LED/Speed`, `$LED/Count`, `$LED/Order`, `$LED/White`.
- Live während des Musters: `/sand_led?…` oder `$Sand/Led=…` (in-memory, wird im Idle gespeichert).
- Zustands-Hooks: `$LED/RunEffect` und `$LED/IdleEffect`; ein expliziter Effektwechsel hat Vorrang.
- Quiet Hours (`$Sands/*`) können die LEDs zusätzlich ausschalten.
- **Poti-Override:** Ist `analog_controls/brightness_pin` konfiguriert, hat der Poti Vorrang vor `$LED/Brightness` und der Live-Vorgabe. Der Wert wird nur im RAM gehalten (kein NVS-Schreiben).

### 5.6 Firmware-Update (OTA)

1. Client liest `fw` und `mcu` aus `/sand_status`.
2. `GET /updatefw` prüfen (muss `ready` liefern; während eines Jobs `409 busy`).
3. Passendes Image per `POST /updatefw` hochladen.
4. Board startet neu; danach `fw` erneut prüfen.
5. **Falsches MCU-Image** wird erst am Ende abgelehnt — vorher prüfen!

---

## 6. Fehlerfälle & Sicherheit

### 6.1 Fehlerfall-Matrix

| Fall | Erkennung | Reaktion |
|---|---|---|
| Board nicht erreichbar | HTTP-Timeout, mDNS fehlgeschlagen | IP merken, Backoff, erneut versuchen; nicht als „Tisch aus“ deuten, solange mDNS nur pausiert |
| WLAN weg | Keine Antwort | Firmware verbindet automatisch neu (20 s / 30 s / 2 min); nach 10 min Setup-Hotspot |
| Board überlastet | **HTTP 503 `busy: low memory`**, `heap_largest` < 20 KB | Client bremst Polling/Uploads; `/sand_status` bleibt erreichbar |
| SD-Karte fehlt/defekt | `sd_ok:false`, `error:60`, Playlist-Skip | Karte prüfen; Playlist bricht nach 5 Fehlern ab |
| Endschalter ausgelöst | `state = Alarm` | Ursache prüfen, entsperren/Homing |
| Homing fehlgeschlagen | `state` bleibt Alarm | Nicht fahren; Mechanik/Schalter prüfen |
| Muster startet nicht | `canceled: file did not start` | Pfad/Datei prüfen; in Playlist wird übersprungen |
| Stromausfall | `last_reset = power_on/brownout`, `uptime` klein | Position unbekannt → **Homing erzwingen** |
| Panic / Watchdog | `last_reset = panic/task_wdt`, `/sand_coredump` | Backtrace mit passender `.elf` dekodieren |
| OTA während Job | HTTP **409** | Warten, bis `state = Idle` |
| Not-Aus | Hardware | Motorstrom abschalten — Software darf keine Voraussetzung sein |

### 6.2 Sicherheitsgrundsätze

- **Software ist nie die einzige Schutzmaßnahme.** Not-Aus und mechanische Endanschläge gehören in die Hardware.
- **Endschalter in NC-Logik** verdrahten (Drahtbruch wirkt wie ausgelöst).
- **Verfahrwege** mechanisch so begrenzen, dass ein Softwarefehler keinen Schaden anrichtet.
- **Homing nach jedem Stromausfall** erzwingen.
- **LEDs** mit eigener Versorgung und Sicherung; sie dürfen die Bewegungssteuerung nicht abschalten.
- **4 MB Flash** sind das Minimum; unser V2.1 liegt genau dort — Flash-Budget bei Updates im Auge behalten.
- **mDNS sparsam** einsetzen (≤ 10 Anfragen/s), sonst Heap-Kollaps.
- **Status-Polling** bei Heap-Druck sofort zurückfahren.
- **ADC-Pins** (`gpio.32`/`gpio.33`) niemals mit 5 V beaufschlagen; nur 3,3-V-Potentiometer.

---

## 7. Architektur-Entscheidungen

### 7.1 Entschieden (Option A — Single-ESP32)

| # | Entscheidung | Begründung |
|---|---|---|
| 1 | **Ein ESP32** macht alles (Motor, Kinematik, Playlists, API, LEDs) | kein Pi, kein zweiter Controller, weniger Fehlerquellen |
| 2 | **Polar-Umrechnung in der Firmware** | kurze Wege, ein Datenformat, kein Host nötig |
| 3 | **theta/rho normiert** bleibt das kanonische Musterformat | tischunabhängig |
| 4 | **HTTP/JSON über WLAN** als Steuerweg | zustandslos, mehrere Clients, im Referenz-Build erprobt |
| 5 | **SD-Karte am ESP32** für Muster und Playlists | kein Netzwerk-Speicher nötig |
| 6 | **LEDs direkt am ESP32** (RMT) | WLED und zweiter ESP32 entfallen |
| 7 | **Firmware = FluidNC-Fork** | erprobte Motion-Basis, OTA, WLAN-Portal |
| 8 | **Kein WebSocket** | im Sandtable-Build deaktiviert; HTTP reicht |

### 7.2 Festgelegt (Hardware)

| # | Thema | Entscheidung |
|---|---|---|
| 1 | **Board** | **MKS-DLC32 V2.1** (ESP32, 4 MB, I2SO, integrierter microSD-Slot) |
| 2 | **LED-Streifen** | **SEZO WS2812B ECO (WS2812E)**, 1 m, 60 LEDs, 5 V, GRB, `gpio.18` |
| 3 | **Motortreiber** | **TMC2209 Standalone** (Microstepping per Jumper, kein UART) |
| 4 | **SD-Karte** | **Integrierter microSD-Slot**, SPI `gpio.12/13/14/15`, FAT32 |
| 5 | **Client** | **Ausschließlich eigene Web-App** |
| 6 | **Potis** | Poti 1 = **LED-Helligkeit**, Poti 2 = **Feedrate-Override** (ADC-Code implementiert) |

### 7.3 Offen (Team-Entscheidungen)

| # | Thema | Optionen |
|---|---|---|
| 1 | **Homing** | Sensor/Endschalter vs. Crash gegen Anschlag |
| 2 | **Not-Aus** | Beschaltung, Ort, Wirkung |
| 3 | **API-Passwort** | `$Sand/Password` setzen oder offen lassen |
| 4 | **Lizenz / GPLv3** | Nur Konzepte vs. GPL-3.0 akzeptieren vs. kommerzielle Lizenz prüfen |
| 5 | **SD-Kartengröße** | 8/16/32 GB, FAT32 bestätigen |
| 6 | **Poti-Hardware** | Potis verdrahten und mV-Grenzen kalibrieren (Code + Flash ok) |

> Vollständige Entscheidungsliste mit Verantwortlichen und Terminen: **Teil B, Abschnitt 5**.

---

## 8. Begriffe kurz erklärt

| Begriff | Bedeutung |
|---|---|
| **HTTP/JSON** | Textbasierte Web-Schnittstelle; Client fragt an, Board antwortet mit Daten |
| **REST/zustandslos** | Jede Anfrage steht für sich; keine dauerhafte Sitzung nötig |
| **mDNS** | Namensauflösung im LAN (`DWMP.local`) ohne zentralen DNS-Server |
| **NVS** | Flash-Speicher des ESP32 für Einstellungen, die einen Neustart überleben |
| **littlefs** | Kleines Dateisystem im Flash für `config.yaml` |
| **OTA** | Firmware-Update über WLAN |
| **RMT** | Hardware-Baustein des ESP32, der WS2812-Timing präzise erzeugt |
| **I2SO** | Schieberegister auf dem DLC32, das STEP/DIR ausgibt |
| **ThetaRho** | Kinematik: Winkel theta + normierter Radius rho |
| **`.thr`** | Musterdatei: eine `theta rho`-Zeile pro Punkt |
| **Coupling** | Mechanische Kopplung zwischen Dreh- und Radialachse |
| **Feed** | Geschwindigkeit in mm/min |
| **Feed-Override** | Prozentuale Korrektur der Vorschubgeschwindigkeit (10–200 %) |
| **Homing** | Referenzfahrt zum Nullpunkt |
| **Pull-Off** | Rückzug vom Endschalter nach dem Homing |
| **Quiet Hours** | Zeitfenster, in denen der Tisch pausiert („Still Sands“) |
| **Heap** | freier Arbeitsspeicher; `heap_largest` zeigt die größte zusammenhängende Lücke |
| **ADC1** | Analog-Digital-Wandler 1 des ESP32; bleibt im Gegensatz zu ADC2 bei WLAN nutzbar |

---

## Anhang A: Pinout & Datenblatt (Elektronik ⇄ Firmware)

Diese Tabellen sind das verbindliche Datenblatt für `hardware/schematics/` und `hardware/fluidnc/config.yaml`. **Alle drei Stellen müssen dieselben Werte enthalten.**

### A.1 Controller & Board

| Feld | Wert | Anmerkung |
|---|---|---|
| Board-Typ (FluidNC `board`) | **MKS-DLC32 V2.1** | I2SO, integrierter microSD-Slot; nur Anzeige-Label |
| MCU | **ESP32 (WROOM)** | |
| Flash-Größe | **4 MB** | Minimum; Image ~86 % voll |
| PSRAM | **nein** | |
| USB-Serial-Chip | **CH340** (beim ersten Anschluss prüfen) | |
| Firmware-Build-Env | **`sandtable`** | |
| Firmware-Version | **v3.9.5, Branch `thr-kinematics`** | noch zu bestätigen |
| Logikpegel | 3,3 V | |
| Stromversorgung Logik | | V / A |
| Stromversorgung Motoren | | V / A |
| Not-Aus | **offen** | Wo greift er ein? |
| Gemeinsame Masse | | ja / nein |

### A.2 Motoren & Treiber

| Achse | Funktion | Treibertyp | STEP-Pin | DIR-Pin | ENABLE-Pin | Invertiert? | Max. Strom | Microstepping |
|---|---|---|---|---|---|---|---|---|
| X | Rotation (theta) | TMC2209 Standalone | `i2so.1` | `i2so.2` | `i2so.0` (shared) | nein | offen | Jumper |
| Y | Radial (rho) | TMC2209 Standalone | `i2so.5` | `i2so.6:low` | `i2so.0` (shared) | ja (DIR) | offen | Jumper |

### A.3 SD-Karte (SPI)

| Signal | DLC32 V2.1 | DLC32 MAX | Anmerkung |
|---|---|---|---|
| MISO | `gpio.12` | `gpio.12` | |
| MOSI | `gpio.13` | `gpio.14` | |
| SCK | `gpio.14` | `gpio.13` | |
| CS | `gpio.15` | `gpio.21` | |
| Card-Detect | `NO_PIN` | `NO_PIN` | **nicht** anschließen |
| Frequenz | 8 MHz | 8 MHz | |
| Kartengröße / Typ | **offen** | – | **FAT32** bestätigen |

### A.4 Endschalter & Sensoren

| Achse | Funktion | Pin | Schaltertyp (NO/NC) | Aktiver Pegel | Pull-Up/Down | Montageort | Kabelbruch → ausgelöst? |
|---|---|---|---|---|---|---|---|
| X | Limit negativ | `gpio.36:low` | offen | `:low` | boardseitig prüfen | offen | offen |
| X | Limit positiv | `NO_PIN` | – | – | – | – | – |
| Y | Limit negativ | `gpio.35:low` | offen | `:low` | boardseitig prüfen | offen | offen |
| Y | Limit positiv | `NO_PIN` | – | – | – | – | – |
| – | Not-Aus / E-Stop | **offen** | | | | | |

### A.5 LEDs (am selben ESP32)

| Feld | Wert | Anmerkung |
|---|---|---|
| LED-Typ | **SEZO WS2812B ECO (WS2812E)** | 3 Byte pro Pixel |
| Anzahl LEDs | **60** | 1 m; `$LED/Count` erlaubt 1–300 |
| Farbordnung | **GRB** | |
| Datenpin | **`gpio.18`** | DLC32 V2.1; MAX: `gpio.2` |
| Controller | **ein ESP32** | kein WLED, kein zweiter Controller |
| Versorgungsspannung | **5 V** | |
| Pegelwandler nötig? | **prüfen** | 3,3 V → 5 V; 330–470 Ω in Reihe, 1000 µF |
| Max. Stromaufnahme | **ca. 3,6 A** | 60 LEDs × ca. 60 mA (Volllast) |
| Sicherung | **offen** | z. B. 5 A |

### A.6 Weitere Signale

| Signal | Pin | Funktion | Anmerkung |
|---|---|---|---|
| I2SO BCK / DATA / WS | `gpio.16` / `gpio.21` / `gpio.17` | STEP/DIR/Enable | Pflicht auf V2.1 |
| Bedientaster 0 | `NO_PIN` | kein Taster vorgesehen | `gpio.33` ist Poti 2 |
| UART TX / RX (TMC2209) | **entfällt** | kein UART im Standalone-Betrieb | `gpio.18` ist LED-Datenpin |
| Poti 1 / Poti 2 | `gpio.32` / `gpio.33` | LED-Helligkeit / Feedrate-Override | ADC1; ADC-Erweiterung implementiert |

### A.7 Abgleich Schaltplan ↔ `config.yaml`

- [ ] Jeder Pin im Schaltplan hat einen Eintrag in der `config.yaml`.
- [ ] Jeder Pin in der `config.yaml` existiert im Schaltplan.
- [ ] Aktive Pegel (`:low`, `:high`, `:pu`, `:pd`) stimmen überein.
- [ ] Endschalter-Logik (NO/NC) ist in beiden Dokumenten gleich beschrieben.
- [ ] SD-Card-Detect ist `NO_PIN`.
- [ ] LED-Datenpin ist ein echtes GPIO (kein I2SO-Pin, kein geteiltes Endschalter-Netz).
- [ ] Poti-Pins `gpio.32`/`gpio.33` sind frei von störenden Pull-Ups und als ADC1 nutzbar.
- [ ] Not-Aus ist geprüft und funktioniert unabhängig von der Software.
- [ ] Pinout ist mit Datum und Verantwortlichem versioniert.

---

## Anhang B: Projekt-Landkarte

| Ordner/Datei | Inhalt |
|---|---|
| `docs/PROJEKT.md` | **Dieses Dokument** — Architektur, Spezifikation/offene Aufgaben, Quellenverzeichnis |
| `docs/PLAN.md` | Architektur- und Planungsentscheidungen (noch anzulegen) |
| `hardware/README.md` | Verbindliche Hardware-Übersicht (Board, Pinbelegung, LEDs, SD, Potis, offene Punkte) |
| `hardware/schematics/` | Schaltpläne (folgen) |
| `hardware/fluidnc/config.yaml` | FluidNC-Konfiguration unseres Tisches (MKS-DLC32 V2.1) |
| `hardware/fluidnc/config_dev_esp32.yaml` | Testkonfiguration für den Einzel-ESP32 (Schreibtisch) |
| `src/firmware/` | Arbeitskopie der Dune-Weaver-Firmware (FluidNC-Fork, GPLv3) |
| `src/web/` | Unsere eigene Web-App (TypeScript/React/Vite): Mustererzeugung, `.thr`-Export, Upload, Steuerung; Einstieg `src/web/README.md` |
| `original-source/dune-weaver/` | Host-Referenz (nur lesen) |
| `original-source/dune-weaver-firmware/` | Single-ESP32-Firmware-Referenz (nur lesen) |
| `original-source/sandify/` | Muster-Generator-Referenz (nur lesen) |

---

# Teil B — Spezifikation & offene Aufgaben

**Zweck:** Gemeinsame Arbeitsliste für das Team-Meeting. Alle Werte, die wir für die **Single-ESP32-Firmware** und unsere Clients **zwingend** brauchen, sind hier als ausfüllbare Checkliste gesammelt.
**Bezug:** Technische Details und Diagramme in **Teil A**; Quellen-Belege in **Teil C**.

> **Architektur in einem Satz:** Ein einziger ESP32 (FluidNC-Fork) übernimmt Motorsteuerung, ThetaRho-Umrechnung, SD-Playlists, HTTP-API und die WS2812-LEDs. Es gibt **keinen Raspberry Pi, keinen zweiten ESP32 und kein WLED**. Die **eigene Web-App im Browser** bedient den Tisch nur noch über WLAN/HTTP.

## So arbeiten wir mit dieser Liste

1. Jeden Punkt im Meeting durchgehen und den Wert bei **Unsere Festlegung** eintragen.
2. Ist ein Wert noch unbekannt: `?` eintragen **und** Namen + Termin für die Nachlieferung dahinter schreiben.
3. Am Ende jedes Abschnitts unterschreibt der Verantwortliche („Abschnitt freigegeben“).
4. Die festgelegten Werte werden **einmal** in `hardware/fluidnc/config.yaml` und **einmal** in **Teil A, Anhang A** (Pinout) bzw. **Teil B, Abschnitt 1** (Mechanik) übertragen.
5. Jeder aus Dune Weaver bzw. der Dune-Weaver-Firmware abgeleitete Wert bleibt in **Teil C** belegt.

**Legende:** `- [ ]` offen · `- [x]` festgelegt · `?` noch zu klären · ⚠️ = noch nicht bestätigt bzw. bewusst offen · *(DW-xxx)* = Quelle Host-Referenz · *(DW-FW-xxx)* = Quelle Firmware-Referenz (beide in **Teil C**)

## Verantwortlichkeiten auf einen Blick

| Bereich | Verantwortlich | Liefert |
|---|---|---|
| Mechanik | Mechanik-Team | Verfahrwege, Übersetzung, `theta_mm_per_rev`, `rho_mm`, `gear_ratio`, Homing-Richtung, Geschwindigkeitsgrenzen |
| Elektronik | Elektronik-Team | Board + Flash, Pinout, Treiber, SD-SPI, Endschalter, LED-Streifen + Datenpin, Strom, Not-Aus |
| Software | Software-Team | Firmware-Konfiguration, HTTP-API-Nutzung, Polling, Fehlerverhalten, Client-Oberfläche, OTA |
| Gesamtsystem | alle | Sicherheitskonzept, Kalibrierung, Abnahme, Freigabe |

## Kurz gesagt (die fünf wichtigsten Punkte)

1. **Die Firmware ist headless.** Sie liefert **keine** Web-Oberfläche aus — nur die HTTP/JSON-API und das WLAN-Einrichtungsportal. Die Bedienoberfläche bauen wir selbst *(DW-FW-001, DW-FW-003)*.
2. **Raspberry Pi, zweiter ESP32 und WLED entfallen.** Polar-Umrechnung, Playlists und LEDs laufen auf demselben ESP32 *(DW-FW-002)*.
3. **4 MB Flash sind das Minimum.** Das Image ist zu ca. **86 %** gefüllt; die S3-Variante mit 8 MB hätte Luft *(DW-FW-014)*.
4. **WebSocket ist im Sandtable-Build deaktiviert** (`_socket_server = NULL`). Steuerung und Status laufen ausschließlich über **HTTP/JSON**, Status per Polling (~1 Hz) *(DW-FW-010)*.
5. **`soft_limits: false`** in allen Referenz-Configs und **`ok` ≠ fertig**: „Fertig“ ist erst `state = Idle` in `/sand_status`. Sicherheit muss aus der Hardware kommen *(DW-FW-003, DW-FW-012)*.

---

# 1. Mechanik

## 1.1 Motoren & Übersetzung

- [ ] **Schrittwinkel Motor X (θ):** Bestimmt zusammen mit Microstepping die Schritte pro Umdrehung — Grundlage für `steps_per_mm` → **Unsere Festlegung:** _________ ° (typisch 1,8° = 200 Vollschritte oder 0,9° = 400)
- [ ] **Schrittwinkel Motor Y (ρ):** Gleiches Prinzip für die Radialachse; darf vom X-Motor abweichen → **Unsere Festlegung:** _________ °
- [ ] **Microstepping X:** Feiner aufgelöste Schritte = ruhigerer Lauf, aber weniger Drehmoment — muss zum Treiber passen (Elektronik!) → **Unsere Festlegung:** _________ (z. B. 1/16, 1/32)
- [ ] **Microstepping Y:** dito für die Radialachse → **Unsere Festlegung:** _________
- [ ] **Getriebe-/Riemenübersetzung X:** Verhältnis Motorumdrehungen zu Armumdrehungen; geht direkt in `gear_ratio` der ThetaRho-Kinematik ein *(DW-FW-005)* → **Unsere Festlegung:** _________ (z. B. 10:1 · Zähnezahl groß/klein: _____ / _____)
- [ ] **Getriebe-/Riemenübersetzung Y:** dito für die Radialbewegung → **Unsere Festlegung:** _________
- [ ] **Riemenscheibe / Weg pro Motorumdrehung X:** Zähnezahl × Pitch (z. B. GT2 = 2 mm) bestimmt den Weg pro Umdrehung → **Unsere Festlegung:** _________ mm/U (Zähne: _____ × Pitch: _____ mm)
- [ ] **Spindelsteigung / Weg pro Umdrehung Y:** Bei Spindel statt Riemen: Steigung in mm pro Umdrehung → **Unsere Festlegung:** _________ mm/U
- [ ] **`steps_per_mm` X (berechnet):** Endergebnis aus Schrittwinkel, Microstepping und Übersetzung — wird direkt in FluidNC eingetragen *(DW-FW-012)* → **Unsere Festlegung:** _________ steps/mm
- [ ] **`steps_per_mm` Y (berechnet):** dito für die Radialachse *(DW-FW-012)* → **Unsere Festlegung:** _________ steps/mm
- [ ] **Umkehrspiel (Backlash):** Spiel im Getriebe/Riemen verursacht Versatz beim Richtungswechsel; ggf. müssen wir gegenrechnen → **Unsere Festlegung:** _________ mm (oder „vernachlässigbar“)

## 1.2 ThetaRho-Kinematik (Firmware-Werte)

> Diese fünf Werte stehen in `config.yaml` unter `kinematics: ThetaRho:` und ersetzen die frühere Umrechnung im Host *(DW-FW-005, DW-FW-012)*.

- [ ] **`theta_mm_per_rev`:** Linearer Motorweg pro voller Armumdrehung. Referenz: 50 *(DW-FW-012)* → **Unsere Festlegung:** _________ mm/U
- [ ] **`rho_mm`:** Linearer Motorweg für den vollen Radialhub (rho = 1,0). Referenz: 20 *(DW-FW-012)* → **Unsere Festlegung:** _________ mm
- [ ] **`gear_ratio`:** Mechanische Kopplung zwischen Dreh- und Radialachse. Referenz: 6,25 *(DW-FW-012)* → **Unsere Festlegung:** _________
- [ ] **`invert_coupling`:** Vorzeichen der Kopplung umdrehen, falls die Mechanik anders herum koppelt. Referenz: `false` *(DW-FW-012)* → **Unsere Festlegung:** ☐ false ☐ true
- [ ] **`default_feed_mm_per_min`:** Standardgeschwindigkeit für `.thr`-Muster. Referenz: 100 *(DW-FW-012)* → **Unsere Festlegung:** _________ mm/min
- [ ] **Kopplungsformel geprüft:** `coupling = steps_per_mm_X / (gear_ratio · steps_per_mm_Y)` — mit unseren Werten einmal von Hand nachrechnen (falsche Werte ⇒ schräge Kreise) → **Unsere Festlegung:** ☐ geprüft, Ergebnis: _________

## 1.3 Geometrie & Verfahrwege

- [ ] **Tischdurchmesser / Sandfläche:** Bestimmt den maximalen Radius und damit die Grenzen der Muster → **Unsere Festlegung:** _________ mm
- [ ] **Maximaler Kugelradius:** Wie weit darf die Kugel nach außen? (Randabstand einplanen) → **Unsere Festlegung:** _________ mm
- [ ] **`max_travel_mm` X:** Maximaler linearer Verfahrweg der Drehachse (Referenz: 7 mm, weil der Motor nur den Riemen bewegt) *(DW-FW-012)* → **Unsere Festlegung:** _________ mm
- [ ] **`max_travel_mm` Y:** Maximaler Verfahrweg der Radialachse (bei Dune Weaver 22 mm) *(DW-011)* → **Unsere Festlegung:** _________ mm
- [ ] **Mechanische Endanschläge:** Wo begrenzt die Mechanik den Weg physisch? (Schutz gegen Softwarefehler, da `soft_limits: false`) → **Unsere Festlegung:** _________

## 1.4 Homing & Referenz

- [ ] **Homing-Methode:** Sensor/Endschalter **oder** Crash-Homing gegen Anschlag. Firmware kennt beides: `$H` bzw. `$Sand/HomingMode=crash` *(DW-FW-005, DW-FW-003)* → **Unsere Festlegung:** ☐ Sensor/Endschalter ☐ Crash/Anschlag
- [ ] **Falls Crash-Homing: `ThetaOffset`:** Winkel-Nullpunkt für das Crash-Verfahren festlegen *(DW-FW-003)* → **Unsere Festlegung:** _________ °
- [ ] **Homing-Richtung X:** In welche Richtung fährt die Achse zum Nullpunkt? Referenz: X positiv *(DW-FW-012)* → **Unsere Festlegung:** ☐ positiv ☐ negativ
- [ ] **Homing-Richtung Y:** dito für die Radialachse. Referenz: Y negativ *(DW-FW-012)* → **Unsere Festlegung:** ☐ positiv ☐ negativ
- [ ] **Homing-Geschwindigkeit X (Suchlauf/Feinlauf):** Zu schnell = Schalter wird überfahren, zu langsam = unnötig lange Startzeit → **Unsere Festlegung:** Suchlauf _____ mm/min · Feinlauf _____ mm/min
- [ ] **Homing-Geschwindigkeit Y:** dito → **Unsere Festlegung:** Suchlauf _____ mm/min · Feinlauf _____ mm/min
- [ ] **Crash-Homing-Weg (falls ohne Sensor):** Wie weit wird definiert gegen den Anschlag gefahren? (Dune Weaver Mini: −30 mm) *(DW-013)* → **Unsere Festlegung:** X _____ mm · Y _____ mm
- [ ] **Pull-Off-Weg (`pulloff_mm`):** Rückzug vom Schalter nach dem Treffer (bei Dune Weaver 2 mm) *(DW-011)* → **Unsere Festlegung:** _________ mm
- [ ] **Referenzwinkel θ nach Homing:** Auf welchen Winkel wird der Arm genullt? (Wichtig für Musterausrichtung) → **Unsere Festlegung:** _________ °
- [ ] **Auto-Home beim Boot:** `macros/startup_line0: $Sand/Home` setzen? Danach `after_homing: G90 G1 X0 Y0 F100` *(DW-FW-012)* → **Unsere Festlegung:** ☐ ja ☐ nein
- [ ] **Homing nach Stromausfall Pflicht?** Position ist nach Neustart unbekannt (`last_reset`, `uptime` prüfen) → **Unsere Festlegung:** ☐ immer automatisch ☐ nur auf Knopfdruck

## 1.5 Geschwindigkeit & Dynamik

- [ ] **Max. Geschwindigkeit X (`max_rate_mm_per_min`):** Was verkraften Motor, Riemen und Sand? Referenz: 500 *(DW-FW-012)* → **Unsere Festlegung:** _________ mm/min
- [ ] **Max. Geschwindigkeit Y:** dito für die Radialachse → **Unsere Festlegung:** _________ mm/min
- [ ] **Beschleunigung X (`acceleration_mm_per_sec2`):** Zu hoch = Schrittverlust/Riemensprung, zu niedrig = träger Ablauf. Referenz: 40 *(DW-FW-012)* → **Unsere Festlegung:** _________ mm/s²
- [ ] **Beschleunigung Y:** dito → **Unsere Festlegung:** _________ mm/s²
- [ ] **Zulässige Dauerbelastung Motor:** Stromgrenze für Dauerbetrieb (Abstimmung mit Elektronik/Treiber) → **Unsere Festlegung:** _________ A

## 1.6 Kalibrierung

- [ ] **Kalibrierverfahren für `steps_per_mm`:** Vorgehen: definierten Weg fahren → Ist-Weg messen → Korrekturfaktor → Wert nachziehen *(Vorlage: DW-016)* → **Unsere Festlegung:** _________
- [ ] **Testweg & Messmittel:** Womit und über welche Strecke messen wir? → **Unsere Festlegung:** _________ mm, Messmittel: _________
- [ ] **Zulässige Abweichung:** Ab wann gilt die Kalibrierung als gut genug? → **Unsere Festlegung:** _________ mm auf _________ mm
- [ ] **Wer kalibriert und dokumentiert?** → **Unsere Festlegung:** _________

**Kalibrierprotokoll:**

| Datum | Achse | Soll-Weg (mm) | Ist-Weg (mm) | Korrekturfaktor | Neuer `steps_per_mm` | Wer |
|---|---|---|---|---|---|---|
| | X | | | | | |
| | Y | | | | | |

**Abschnitt freigegeben:** Verantwortlich ______________ · Datum ______________

---

# 2. Elektronik

## 2.0 Hardware-Festlegung & Pin-Abgleich

> **Geprüft gegen:** MKS-DLC32-V2.1-Referenz `DW-FW-012`, ESP32-Pin-Regeln (`FluidNC/src/Pins/GPIOPinDetail.cpp`), RMT-LED-Treiber (`FluidNC/src/Leds.cpp`), SD-SPI (`spi:`/`sdcard:`), TMC2209 als `stepstick` (`FluidNC/src/Motors/StepStick.cpp`).
> **Ergebnis:** Board, Treiber, LEDs, SD-Slot und Poti-Funktionen sind **festgelegt**. Die Pins sind firmware-kompatibel. **Offen** bleiben Homing-Verfahren, Not-Aus, API-Passwort, GPLv3-Freigabe und die SD-Kartengröße.
> **Die vollständige Pin-Tabelle steht in Teil A, Anhang A.**

**Pin-Regeln geprüft:**

- [x] Keine Flash-Pins verwendet (`gpio.6`–`gpio.11` sind reserviert).
- [x] `gpio.34`–`gpio.39` sind **input-only** und werden nur als Eingänge (Endschalter/ADC) genutzt.
- [x] `gpio.12`/`gpio.15` sind Strapping-Pins, auf dem V2.1 aber **fest für den SD-Slot** verdrahtet (wie in der Referenz) → nicht anderweitig belegen.
- [x] UART0 (`gpio.1`/`gpio.3`) bleibt frei für USB-Konsole/Flashen.
- [x] `gpio.32`/`gpio.33` sind **ADC1** → kein WiFi-Konflikt (ADC2 wäre problematisch).
- [x] `gpio.18` ist ein echtes GPIO (kein I2SO-Pin) und RMT-fähig.

**Freie Reserven (Stand jetzt):**

`gpio.5`, `gpio.19`, `gpio.22`, `gpio.23`, `gpio.25`, `gpio.26`, `gpio.27`, `gpio.32`, `gpio.33`, `gpio.39`, `i2so.7`.

Davon sind `gpio.32`/`gpio.33` für die Potis reserviert, `gpio.22` ist der Probe-Eingang und `gpio.39` input-only.

**Offene Punkte aus dem Abgleich:**

- [x] **Poti-Funktion:** Poti 1 = **LED-Helligkeit**, Poti 2 = **Feedrate-Override** (festgelegt). Firmware-ADC-Erweiterung ist implementiert (`AnalogControls`) und auf dem Test-ESP32 geflasht; die Potis selbst sind noch nicht verdrahtet.
- [ ] **Poti-Pins prüfen:** `gpio.32` (TTL-Treiberstufe) und `gpio.33` (Makro-Pull-Up) auf störende Pull-Ups/Beschaltung prüfen.
- [ ] **Poti-Kalibrierung:** Nach dem Verdrahten `brightness_min_mv`/`max_mv` und `feed_min_mv`/`max_mv` per Debug-Log ermitteln.
- [ ] **Homing-Verfahren** festlegen (Sensor/Endschalter vs. Crash) — davon hängen Endschalter-Pins und -Typ ab.
- [ ] **TMC2209-MS1/MS2:** Microstepping per Jumper festlegen (Standalone) — Werte notieren.
- [ ] **TMC2209-Strom:** Vref/Sense-Widerstände und Kühlung festlegen.
- [ ] **SD-Kartengröße / FAT32** im Meeting bestätigen.
- [ ] **LED-Pegel/Versorgung:** Level-Shifter, Serienwiderstand, eigenes 5-V-Netzteil (≥ 5 A) und Sicherung klären.
- [ ] **Not-Aus** beschließen (Hardware schaltet den Motorstrom ab).

## 2.1 Controller & Board (festgelegt)

> **Festlegung:** **MKS-DLC32 V2.1** (ESP32-WROOM, 4 MB Flash). Die V2.1-Referenz `DW-FW-012` ist unsere Vorlage; der MKS DLC32 MAX (`DW-FW-013`) bleibt nur Vergleichsreferenz. Damit entfallen direkte GPIOs für STEP/DIR — die Achsen laufen über das I2SO-Schieberegister.

- [x] **Board-Entscheidung:** **MKS-DLC32 V2.1** → **Unsere Festlegung:** ☑ MKS-DLC32 V2.1 (ESP32, 4 MB) · ☐ MKS DLC32 MAX V1.0 (ESP32-S3, 8 MB) · ☐ anderes: _________
- [x] **MCU-Typ:** ESP32 (WROOM) auf dem V2.1 — passt zum OTA-Image (`mcu` in `/sand_status`) → **Unsere Festlegung:** ESP32 (WROOM-32)
- [x] **Flash-Größe:** **4 MB** (Minimum: 2 × 1,92 MB OTA + 192 KB littlefs) *(DW-FW-014)* → **Unsere Festlegung:** 4 MB
- [x] **PSRAM:** In den Referenz-Boards **nicht** vorhanden und nicht nötig → **Unsere Festlegung:** ☑ nein
- [x] **Firmware-Build-Env:** `sandtable` (ESP32) *(DW-FW-014)* → **Unsere Festlegung:** ☑ `sandtable`
- [x] **Partitionsdatei:** `min_littlefs.csv` (4 MB) *(DW-FW-014)* → **Unsere Festlegung:** ☑ `min_littlefs.csv`
- [x] **FluidNC-Board-Identifier:** Der Wert unter `board:` in `config.yaml`. In diesem Fork **nur ein Anzeige-Label** (wird beim Boot geloggt); die Pins stehen ausschließlich explizit in der Config → **Unsere Festlegung:** `MKS-DLC32 V2.1`
- [ ] **Firmware-Version / Fork-Stand:** FluidNC **v3.9.5**, Branch `thr-kinematics` — reproduzierbar festhalten *(DW-FW-001)* → **Unsere Festlegung:** _________
- [x] **Logikpegel:** 3,3 V (ESP32-Standard) — passt zu TMC2209 und LED-Datenpegel → **Unsere Festlegung:** 3,3 V
- [ ] **USB-Serial-Chip zum Flashen:** CH340 oder CP210x? Treiber auf dem Rechner nötig; flashen mit 115200 Baud *(DW-FW-020)* → **Unsere Festlegung:** CH340 ☑ (laut MKS-Board, beim ersten Anschluss prüfen) · CP210x ☐
- [x] **WLAN:** **Nur 2,4 GHz** wird unterstützt (kein 5-GHz-Band) *(DW-FW-011)* → **Unsere Festlegung:** ☑ bestätigt, Router bietet 2,4 GHz
- [x] **I2SO-Schieberegister:** Auf dem V2.1 Pflicht; STEP/DIR/Enable laufen über 74HC595 → **Unsere Festlegung:** ☑ `i2so`-Block in `config.yaml`

## 2.2 Motoren & Treiber (festgelegt)

> **Festlegung:** 2 × **TMC2209 im Standalone-Betrieb** auf den X/Y-Steckplätzen des V2.1. STEP/DIR/Enable laufen über I2SO; Microstepping per Jumper; **kein UART**.

- [x] **Pin STEP X:** Taktleitung der Drehachse → **Unsere Festlegung:** `i2so.1` *(DW-FW-012)*
- [x] **Pin DIR X:** Richtungsleitung der Drehachse → **Unsere Festlegung:** `i2so.2` · invertiert? ☑ nein
- [x] **Pin STEP Y:** Taktleitung der Radialachse → **Unsere Festlegung:** `i2so.5` *(DW-FW-012)*
- [x] **Pin DIR Y:** Richtungsleitung der Radialachse → **Unsere Festlegung:** `i2so.6:low` · invertiert? ☑ ja *(V2.1-Referenz)*
- [x] **Pin ENABLE (gemeinsam):** TMC2209-EN ist **active low** (Low = ein). FluidNC setzt beim Abschalten logisch 1 → daher **`i2so.0` ohne `:low`** (HIGH = aus, LOW = ein) → **Unsere Festlegung:** `i2so.0`
- [x] **I2SO-Schieberegister (Pflicht auf V2.1):** BCK `gpio.16`, DATA `gpio.21`, WS `gpio.17` *(DW-FW-012)* → **Unsere Festlegung:** ☑ `i2so`-Block aktiv
- [x] **Treibertyp:** **TMC2209 im Standalone-Betrieb** (nur STEP/DIR/EN, kein UART). FluidNC behandelt ihn als `stepstick` *(DW-FW-020)* → **Unsere Festlegung:** TMC2209 Standalone · Microstepping per Jumper
- [ ] **Treiberstrom (RMS/Peak):** Zu hoch = Überhitzung, zu niedrig = Schrittverlust. Bei Standalone über Vref-Poti bzw. Sense-Widerstände einstellen → **Unsere Festlegung:** RMS _________ A · Peak _________ A
- [ ] **Microstepping-Pins (MS1/MS2/MS3):** **Standalone ⇒ Jumper** (FluidNC: `NO_PIN`) *(DW-011)* → **Unsere Festlegung:** ☑ Jumper · Stufe: _________ (z. B. 1/8, 1/16)
- [x] **UART-Anbindung (TMC2209):** Im Standalone-Betrieb **nicht** vorhanden. `gpio.18` ist der LED-Datenpin, damit entfällt `uart1` → **Unsere Festlegung:** ☑ entfällt (Standalone) ☐ später: TX ___ · RX ___ · Baud _________
- [x] **Unipolar-Variante (falls 28BYJ-48):** 4 Phasenpins statt STEP/DIR — **nicht** Teil der Referenz-Firmware *(DW-014)* → **Unsere Festlegung:** ☑ nicht geplant

## 2.3 Endschalter & Sensoren (Homing noch offen)

> **Status:** Das Homing-Verfahren ist **noch nicht entschieden** (Team-Meeting). Die Pins `gpio.36`/`gpio.35` sind **vorläufig** aus der V2.1-Referenz übernommen und gelten nur, falls wir Sensor-/Endschalter-Homing wählen. Bei Crash-Homing entfallen die Schalter.

- [ ] **Homing-Methode:** Sensor/Endschalter **oder** Crash-Homing gegen Anschlag. Firmware kennt beides: `$H` bzw. `$Sand/HomingMode=crash` *(DW-FW-005, DW-FW-003)* → **Unsere Festlegung:** ☐ Sensor/Endschalter ☐ Crash/Anschlag — **offen (Team-Meeting)**
- [ ] **Endschalter-Typ:** Normal offen (NO) oder normal geschlossen (NC)? **NC empfohlen** — Drahtbruch wirkt dann wie „ausgelöst“ → **Unsere Festlegung:** ☐ NO ☐ NC
- [ ] ⚠️ **Pin Endschalter X:** Anschluss der Drehachse. Referenz V2.1: `gpio.36:low` · MAX: `gpio.39:low` *(DW-FW-012, DW-FW-013)* → **Unsere Festlegung:** `gpio.36:low` *(vorläufig, V2.1-Referenz)*
- [ ] ⚠️ **Pin Endschalter Y:** Anschluss der Radialachse. Referenz V2.1: `gpio.35:low` · MAX: `gpio.40:low` *(DW-FW-012, DW-FW-013)* → **Unsere Festlegung:** `gpio.35:low` *(vorläufig, V2.1-Referenz)*
- [ ] ⚠️ **Pull-Up / Pull-Down:** **GPIO34–39 haben keinen internen Pull-Up/Pull-Down** (`GPIOPinDetail.cpp`). Die V2.1-Limit-Eingänge sind boardseitig beschaltet — Beschaltung im MKS-Schaltplan prüfen. FluidNC-Option `:pu` wirkt auf 34–39 nicht → **Unsere Festlegung:** boardseitige Beschaltung prüfen ☐
- [ ] **Aktiver Pegel:** Wann gilt der Schalter als ausgelöst? (FluidNC: `:low` / `:high`; Referenz: `:low`) → **Unsere Festlegung:** `:low` (Vorschlag, bei NC-Verdrahtung bestätigen)
- [ ] **Montageort & Justierung:** Wo sitzt der Schalter, wie wird er eingestellt? → **Unsere Festlegung:** _________
- [ ] **Sensor statt Schalter (z. B. induktiv/optisch):** Anderer Typ mit anderer Beschaltung? → **Unsere Festlegung:** _________

## 2.4 SD-Karte (Pflicht — Muster & Playlists)

> Ohne SD-Karte gibt es weder Muster noch Playlists. Die Firmware liest `/patterns/*.thr`, `/playlists/*.txt` und Clear-Muster *(DW-FW-003, DW-FW-012)*.

- [x] **SD-Karte notwendig?** **Ja — Pflicht.** Kein Netzwerk-Speicher, keine Muster ohne Karte → **Unsere Festlegung:** ☑ bestätigt
- [x] **SD-Anbindung:** **Integrierter microSD-Slot** des MKS-DLC32 V2.1, **SPI** (kein SDMMC), `card_detect_pin: NO_PIN`, **8 MHz**, **FAT32** *(DW-FW-012)* → **Unsere Festlegung:** ☑ bestätigt
- [x] **SPI MISO:** `gpio.12` *(V2.1-Referenz)* → **Unsere Festlegung:** `gpio.12`
- [x] **SPI MOSI:** `gpio.13` *(V2.1-Referenz)* → **Unsere Festlegung:** `gpio.13`
- [x] **SPI SCK:** `gpio.14` *(V2.1-Referenz)* → **Unsere Festlegung:** `gpio.14`
- [x] **SPI CS:** `gpio.15` *(V2.1-Referenz)* → **Unsere Festlegung:** `gpio.15`
- [x] **Card-Detect:** In beiden Referenzen `NO_PIN` → **Unsere Festlegung:** ☑ `NO_PIN`
- [ ] **Kartengröße / Typ:** Referenzbibliothek belegt ca. 580 MB (Muster + Thumbnails) → **Unsere Festlegung:** _________ GB, Marke: _________ · **FAT32 bestätigen** ☐
- [ ] **Montage / Zugänglichkeit:** Der Slot sitzt auf dem Board; Gehäuse-Zugang im Meeting festlegen → **Unsere Festlegung:** _________

## 2.5 LEDs (am selben ESP32, ohne WLED)

> Die LED-Engine läuft direkt auf dem ESP32 über **RMT** — ein Streifen pro Board, Datenpin muss ein echtes GPIO sein *(DW-FW-008)*.

- [x] **LED-Typ:** **SEZO WS2812B ECO (WS2812E)**, individuell adressierbar, **DC 5 V** — 3 Byte pro Pixel *(DW-FW-008)* → **Unsere Festlegung:** ☑ SEZO WS2812B ECO
- [x] **LED-Anzahl:** **1 m mit 60 LEDs**; Firmware erlaubt 1–300 Pixel (`$LED/Count`, Config `num_leds`) *(DW-FW-008)* → **Unsere Festlegung:** 60 Stück
- [x] **Farbordnung:** **GRB** (`$LED/Order`) — falsch gesetzt = falsche Farben *(DW-FW-008)* → **Unsere Festlegung:** GRB
- [x] **Datenpin am ESP32:** `gpio.18` laut MKS-DLC32-V2.1-Referenz (dafür wurde `uart1` entfernt). **Kein** I2SO-Pin, **kein** geteiltes Endschalter-Netz *(DW-FW-012)* → **Unsere Festlegung:** `gpio.18`
- [x] **RMT-Kanal:** Wird von der Firmware automatisch gewählt (ESP32: Kanal 6). **Bei uns: Step-Engine `I2S_STATIC` → RMT komplett frei** *(DW-FW-008)* → **Unsere Festlegung:** ☑ geprüft (I2S_STATIC + RMT-Kanal 6)
- [x] **Ansteuerung:** **Direkt am ESP32** — kein eigener ESP32, kein WLED, kein Backend-GPIO *(DW-FW-008)* → **Unsere Festlegung:** ☑ bestätigt
- [ ] **Pegelwandler 3,3 V → 5 V:** Bei 5-V-Streifen und längeren Leitungen oft nötig, sonst Flackern → **Unsere Festlegung:** ☐ ja ☐ nein — **prüfen**; zusätzlich 330–470 Ω in Reihe und 1000 µF empfohlen
- [ ] **LED-Stromversorgung:** **Eigenes, abgesichertes Netzteil** — LEDs dürfen die Steuerung nicht abschalten. Max. ca. **3,6 A** bei 5 V (60 LEDs, Volllast) → **Unsere Festlegung:** 5 V / ≥ 5 A · Sicherung _________
- [ ] **LED-Verhalten / Effekte:** Welche Effekte bei Run/Idle/Fehler? (`$LED/RunEffect`, `$LED/IdleEffect`) *(DW-FW-008)* → **Unsere Festlegung:** _________

## 2.6 Strom, Not-Aus & Sicherheit

- [ ] **Versorgung Logik (ESP32):** Spannung und Strom → **Unsere Festlegung:** _________ V / _________ A
- [ ] **Versorgung Motoren:** Spannung und Strom (getrennt von Logik?) → **Unsere Festlegung:** _________ V / _________ A
- [ ] **Gemeinsame Masse:** Logik- und Motor-Masse verbunden? → **Unsere Festlegung:** ☐ ja ☐ nein
- [ ] **Not-Aus (E-Stop):** **Muss** den Motorstrom hardwaremäßig abschalten, unabhängig von der Software → **Unsere Festlegung:** offen (Team-Meeting)
- [ ] **Not-Aus-Wirkung:** Was passiert genau? (Strom weg, Software informiert, LEDs aus?) → **Unsere Festlegung:** offen (Team-Meeting)
- [x] **Soft-Limits in FluidNC aktivieren?** In allen Referenz-Configs `false` *(DW-FW-012)* → **Unsere Festlegung:** ☑ nein (`soft_limits: false`)
- [ ] **Hard-Limits in FluidNC aktivieren?** → **Unsere Festlegung:** ☐ ja ☐ nein

## 2.7 Bedienung & Zusatz

- [x] **Bedientaster / Makro-Pins:** **Kein Taster vorgesehen.** Die V2.1-Referenz nutzt `gpio.33:pu:low` als Makro `G90` *(DW-FW-012)*; bei uns ist `gpio.33` **Poti 2 (Feedrate-Override)** → `macro0_pin: NO_PIN`, alle `control`-Pins frei → **Unsere Festlegung:** ☑ derzeit kein Taster · Pin: –
- [ ] **Kühlung / Lüfter:** Treiber- und Netzteilbelüftung → **Unsere Festlegung:** _________
- [ ] **Gehäuse / Abschirmung:** WLAN-Reichweite, Staubschutz, Zugang zu USB und SD → **Unsere Festlegung:** _________

**Abschnitt freigegeben:** Verantwortlich ______________ · Datum ______________

---

# 3. Software & Schnittstellen

## 3.1 Firmware-Konfiguration (unser „Innenleben“)

> Die Firmware ist ein **FluidNC-v3.9.5-Fork**; unsere eigene Arbeit ist im Wesentlichen eine korrekte `config.yaml` plus Client. *(DW-FW-001, DW-FW-014)*

- [x] **Firmware-Quelle / Build:** Eigener Build aus `src/firmware/` (Arbeitskopie von `original-source/dune-weaver-firmware`, Env `sandtable`) *(DW-FW-014, DW-FW-021)* → **Unsere Festlegung:** ☑ eigener Build · Build läuft sauber durch (Flash ca. 86 %), auf Test-ESP32 geflasht
- [x] **Konfigurationsdatei:** Wo liegt unsere `config.yaml` (littlefs auf dem Board)? **Liegt im Projekt:** `hardware/fluidnc/config.yaml` → **Unsere Festlegung:** ☑ `hardware/fluidnc/config.yaml` · Upload nach littlefs per `uploadfs` oder WebUI
- [ ] **`kinematics: ThetaRho:`-Block:** Werte aus Abschnitt 1.2 eintragen *(DW-FW-005, DW-FW-012)* → **Unsere Festlegung:** ☑ Block vorhanden (Werte = Platzhalter, `TODO MECHANIK`)
- [x] **`leds:`-Block:** `data_pin: gpio.18`, `num_leds: 60`, `color_order: GRB`, `frame_ms: 33` *(DW-FW-008)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`analog_controls:`-Block:** `brightness_pin: gpio.32`, `feed_pin: gpio.33`, mV-Grenzen, `poll_ms`, `samples`, `deadband_percent` *(DW-FW-022)* → **Unsere Festlegung:** ☑ implementiert · im Dev-Test aktiv, produktiv noch `NO_PIN`
- [x] **`playlist:`-Block:** `folder`, `clear_from_in`, `clear_from_out`, `clear_sideway` *(DW-FW-007)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`time:`-Block:** NTP-Server und Zeitzone für Quiet Hours (`$Sands/*`) *(DW-FW-016)* → **Unsere Festlegung:** ☑ `pool.ntp.org`, `CET-1CEST,...` · bei anderer Zone anpassen
- [x] **`spi:` / `sdcard:`-Block:** `gpio.12/13/14/15`, `frequency_hz: 8000000`, `card_detect_pin: NO_PIN` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`i2so:`-Block:** BCK `gpio.16`, DATA `gpio.21`, WS `gpio.17`, `min_pulse_us: 2` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`macros:`-Block:** `startup_line0: $Sand/Home`, `after_homing: G90 G1 X0 Y0 F100` *(DW-FW-012)* → **Unsere Festlegung:** ☑ `after_homing` aktiv · `startup_line0` bewusst auskommentiert bis Homing abgenommen
- [x] **`stepping:`-Block:** Engine `I2S_STATIC` (I2SO, kein RMT-Verbrauch) *(DW-FW-012)* → **Unsere Festlegung:** ☑ `engine: I2S_STATIC`, `pulse_us: 4`
- [x] **`axes/*/stepstick`-Blöcke:** STEP/DIR `i2so.1/2` bzw. `i2so.5/6:low`, `disable_pin: NO_PIN` (Nutzung über `shared_stepper_disable_pin: i2so.0`), MS1–MS3 `NO_PIN` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`control:`-Block:** `macro0_pin: NO_PIN` (weil `gpio.33` = Poti 2), alle übrigen Steuerpins `NO_PIN` → **Unsere Festlegung:** ☑ eingetragen
- [ ] **Bereinigung vor dem produktiven Flashen:** Alle `TODO MECHANIK`-Werte kalibrieren und die offenen Hardware-Punkte (Homing, Poti-Hardwaretest, LED-Versorgung) abhaken → **Unsere Festlegung:** ☐ erledigt
- [ ] **WLAN-Modus:** `$WiFi/Mode=STA>AP` (Heimnetz mit Fallback-Hotspot) oder `AP` (Standalone) *(DW-FW-011)* → **Unsere Festlegung:** ☐ STA>AP ☐ AP
- [ ] **Hostname:** mDNS-Name des Tisches (z. B. `DWMP` → `DWMP.local`) → **Unsere Festlegung:** _________

## 3.2 HTTP-API (einziger Steuerweg)

> Es gibt **kein WebSocket** (im Sandtable-Build deaktiviert) und **keine USB-Steuerung** im Betrieb — nur HTTP/JSON auf Port 80. USB ist nur zum Flashen/Seriell-Log *(DW-FW-010)*.

- [ ] **Steuerweg bestätigt:** WLAN/HTTP/JSON, Port 80; USB nur zum Flashen (115200 Baud) *(DW-FW-010)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Basis-URL:** Feste IP oder mDNS-Hostname? (DHCP kann die IP ändern) → **Unsere Festlegung:** ☐ feste IP _________ ☐ mDNS _________
- [ ] **Status-Route:** `GET /sand_status` — Felder u. a. `state`, `theta`, `rho`, `progress`, `playlist`, `led`, `heap`, `sd_ok`, `fw`, `mcu` *(DW-FW-009)* → **Unsere Festlegung:** ☐ verwendet
- [ ] **Listen-Routen:** `/sand_patterns`, `/sand_playlists`, `/sand_settings`, `/sand_time`, `/sand_bootlog`, `/sand_log`, `/sand_coredump` *(DW-FW-010)* → **Unsere Festlegung:** ☐ verwendet
- [ ] **Aktions-Routen:** `/sand_home`, `/sand_stop`, `/sand_pause`, `/sand_resume`, `/sand_goto`, `/sand_feed`, `/sand_led`, `/command?plain=…` *(DW-FW-010)* → **Unsere Festlegung:** ☐ verwendet
- [ ] **Datei-Routen:** `POST /upload`, `GET /sd/patterns/…`, `GET /upload?…action=delete…` *(DW-FW-003)* → **Unsere Festlegung:** ☐ verwendet
- [ ] **Polling-Intervall:** Empfehlung **~1 Hz**; jeder Poll ist eine eigene TCP-Verbindung (`Connection: close`) *(DW-FW-003)* → **Unsere Festlegung:** _________ ms
- [ ] **Lastschutz:** Bei HTTP **503 `busy: low memory`** oder `heap_largest` < ~20 KB → Backoff statt Weiterhämmern *(DW-FW-003)* → **Unsere Festlegung:** Backoff-Regel _________
- [ ] **mDNS sparsam:** Max. ~10 Anfragen/s; darüber Heap-Kollaps und Neustart. IP als Fallback merken *(DW-FW-017)* → **Unsere Festlegung:** ☐ beachtet
- [ ] **API-Passwort:** `$Sand/Password` setzen? Sperrt Steuerbefehle/Uploads, Lesen bleibt offen *(DW-FW-003)* → **Unsere Festlegung:** offen (Team-Meeting) · ☐ ja ☐ nein
- [ ] **Mehrere Bediener:** „Wer steuert gerade?“ ist Client-Aufgabe (Kommandos sind „last writer wins“) → **Unsere Festlegung:** _________

## 3.3 Status, Fehler & Neustart

- [ ] **Bedeutung von „fertig“:** Nicht die HTTP-Antwort, sondern `state = Idle` und `progress = 1.0` in `/sand_status` *(DW-FW-009)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Timeouts:** Wie lange wartet der Client auf HTTP-Antworten? (Uploads großzügiger) → **Unsere Festlegung:** Antwort _________ s · Upload _________ s
- [ ] **Wiederholversuche:** Wie oft bei Timeout/Verbindungsfehler? → **Unsere Festlegung:** _________
- [ ] **Verhalten bei Verbindungsabbruch:** Muster läuft auf dem Tisch weiter (Firmware ist autonom) — Client zeigt „offline“ und verbindet neu → **Unsere Festlegung:** ☐ sofort stoppen ☐ weiterlaufen ☐ Nachfrage
- [ ] **Verhalten nach Neustart des Clients:** Status neu abfragen, keine Position übernehmen — die Firmware kennt die Position → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Verhalten nach Neustart des ESP32:** Position unbekannt → Homing erzwingen (`last_reset`/`uptime` prüfen) → **Unsere Festlegung:** ☐ automatisch ☐ auf Knopfdruck
- [ ] **Alarm-Behandlung:** Endschalter ausgelöst → `state = Alarm`; entsperren (`$X`) oder Homing erzwingen? → **Unsere Festlegung:** _________
- [ ] **SD-Fehlerbehandlung:** `sd_ok:false`, `error:60`; Playlist bricht nach 5 Fehlern in Folge ab → **Unsere Festlegung:** Client-Hinweis _________
- [ ] **Heap-/Watchdog-Fehler:** `/sand_bootlog`, `/sand_log`, `/sand_coredump` auswerten; passende `.elf` zum Dekodieren aufbewahren *(DW-FW-003)* → **Unsere Festlegung:** ☐ Prozess festgelegt

## 3.4 Muster, Playlists & Zeit

- [ ] **Kanonisches Musterformat:** `.thr` mit `theta rho` pro Zeile, theta in Radiant, rho 0,0–1,0 normiert *(DW-FW-006)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Musterablage auf SD:** `/patterns/*.thr`, Vorschaubilder unter `/patterns/cached_images/...png`, optional `/patterns/index.json` als Katalog *(DW-FW-003)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Playlist-Format:** `/playlists/<name>.txt`, eine Pfadzeile pro Muster *(DW-FW-007)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Playlist-Optionen:** `single|loop`, Shuffle, Pause zwischen Mustern, Clear-Modus (`none|adaptive|in|out|sideway|random`) *(DW-FW-007)* → **Unsere Festlegung:** _________
- [ ] **Autostart:** `$Playlist/Autostart=<name>` nach erfolgreichem Homing? *(DW-FW-007)* → **Unsere Festlegung:** ☐ ja ☐ nein
- [ ] **Quiet Hours („Still Sands“):** Zeitfenster, in denen der Tisch pausiert; braucht NTP *(DW-FW-016)* → **Unsere Festlegung:** _________

## 3.5 Oberfläche & Client

- [x] **Client-Typ:** **Ausschließlich eigene Web-App** — keine native App, kein Home Assistant, keine Skripte. **Kein Backend-Host nötig** → **Unsere Festlegung:** ☑ eigene Web-App
- [ ] **Oberflächenumfang:** Musterbibliothek, Playlists, Vorschau, Start/Stopp/Pause, Fortschritt, LED-Steuerung, Homing → **Unsere Festlegung:** ☑ **M1:** Spirale erzeugen, Vorschau, `.thr`-Export, Upload, Start/Stopp/Pause/Weiter/Homing, Fortschritt, Verbindungsstatus. Bibliothek, Playlists, LEDs und OTA folgen in **M2/M3** (`src/web/README.md`).
- [x] **Sprache der Oberfläche:** Deutsch/Englisch? → **Unsere Festlegung:** ☑ **Deutsch** (Code und Kommentare ebenfalls Deutsch, siehe `AGENTS.md`)
- [x] **Software-Stack:** Sprache/Framework des Clients → **Unsere Festlegung:** ☑ **TypeScript + React + Vite**, reine Browser-App **ohne Backend**; Tests mit `vitest`. Umgesetzt in `src/web/`.
- [x] **Muster-Vorschau:** Client rendert `.thr` lokal (theta/rho) oder nutzt Thumbnails vom Board? → **Unsere Festlegung:** ☑ **beides**: Beim Upload legt der Client ein 512×512-PNG unter `/patterns/cached_images/...png` auf der SD-Karte ab (`ST-014`). Die Listen laden zuerst dieses Bild; fehlt es (alte Karte), wird die `.thr` geholt und lokal als Relief gezeichnet. Das Live-Sandbett nutzt immer die echten Punkte der laufenden Datei.
- [x] **Muster-Erzeugung:** Eigener Generator (Sandify-Konzepte, später) — wo läuft er? Client oder Offline-Tool? → **Unsere Festlegung:** ☑ **im Client**; M1 portiert die Sandify-Spirale (`SF-001`–`SF-003`), weitere Formen folgen.
- [ ] **Logging im Client:** Verbindungsabbrüche, 503er, fehlgeschlagene Uploads → **Unsere Festlegung:** ☑ **M1:** Fehler werden im jeweiligen Panel angezeigt; Polling drosselt bei `heap_largest` < 20 KB bzw. HTTP 503. Ein persistentes Log folgt bei Bedarf.

## 3.6 Firmware-Update (OTA)

- [ ] **Update-Weg:** `POST /updatefw` über WLAN mit passendem Image (`esp32-firmware.bin` bzw. `esp32s3-firmware.bin`) *(DW-FW-003, DW-FW-019)* → **Unsere Festlegung:** ☐ OTA ☐ nur USB
- [ ] **MCU-Prüfung:** `mcu` aus `/sand_status` lesen, **vor** dem Upload passendes Image wählen (falsches Image scheitert erst am Ende) *(DW-FW-003)* → **Unsere Festlegung:** ☐ Prozess festgelegt
- [ ] **Update nur im Idle:** Während eines Jobs antwortet `GET /updatefw` mit **409 busy** *(DW-FW-003)* → **Unsere Festlegung:** ☐ beachtet
- [ ] **Rollback / Rettung:** Bei fehlgeschlagenem Update bleibt die alte Firmware aktiv; USB-Flash als Rettungsweg bereithalten → **Unsere Festlegung:** _________

**Abschnitt freigegeben:** Verantwortlich ______________ · Datum ______________

---

# 4. Gesamtsystem, Integration & Sicherheit

- [ ] **Sicherheitskonzept:** Not-Aus + mechanische Endanschläge + Strombegrenzung (+ ggf. Soft-Limits) — wer verantwortet was? → **Unsere Festlegung:** _________
- [ ] **Achs-Benennung:** Verbindlich festhalten: X = θ (Rotation), Y = ρ (Radial) — in Doku, Code, Schaltplan und `config.yaml` gleich → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Ein-Controller-Prinzip:** Bestätigen, dass **kein** Raspberry Pi, **kein** zweiter ESP32 und **kein** WLED eingeplant werden *(DW-FW-001)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Abnahmekriterien:** Wann gilt der Tisch als „funktionsfähig“? (Testmuster, Genauigkeit, Wiederholbarkeit) → **Unsere Festlegung:** _________
- [ ] **Referenz-Testmuster:** Welches Muster nutzen wir zum Einfahren/Abnehmen? → **Unsere Festlegung:** _________
- [ ] **Dokumentationspflicht:** Jeder übernommene Code bekommt Quellenkommentar + Eintrag in **Teil C** *(siehe `AGENTS.md`, Abschnitt 3)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Lizenzentscheidung:** Dune Weaver ist GPL-3.0 / kommerziell; die Firmware ist ein **GPLv3**-Fork von FluidNC. Bei Code-Übernahme gelten dieselben Pflichten *(siehe Teil C, Abschnitt 8)* → **Unsere Festlegung:** offen (Team-Meeting) · ☐ nur Konzepte ☐ GPL-3.0 akzeptiert ☐ kommerzielle Lizenz prüfen
- [ ] **Übertragung der Werte:** Alle festgelegten Werte in `hardware/fluidnc/config.yaml` + **Teil A, Anhang A** (Pinout) bzw. **Teil B, Abschnitt 1** (Mechanik) eintragen → **Unsere Festlegung:** Verantwortlich _________
- [ ] **Nächster Termin / Review:** Wann prüfen wir den Stand? → **Unsere Festlegung:** _________

---

# 5. Entscheidungsprotokoll (im Meeting ausfüllen)

| # | Thema | Entscheidung | Entscheider | Datum |
|---|---|---|---|---|
| 1 | Board: MKS-DLC32 V2.1 (4 MB), MKS DLC32 MAX S3 (8 MB) oder eigenes ESP32-Board | **MKS-DLC32 V2.1 (ESP32-WROOM, 4 MB Flash)** — I2SO für STEP/DIR, integrierter microSD-Slot | Team | |
| 2 | LED-Streifen: Typ, Anzahl, Spannung, Datenpin | **SEZO WS2812B ECO (WS2812E), 1 m, 60 LEDs, DC 5 V, GRB, Datenpin `gpio.18`** — max. ca. 3,6 A einplanen; eigenes 5-V-Netzteil/Step-Down, Sicherung und Level-Shifter prüfen | Team | |
| 3 | Homing per Sensor oder Anschlag | **Offen** — Abstimmung im Team-Meeting | – | |
| 4 | Motortreiber: Stepstick oder TMC2209-UART | **TMC2209 im Standalone-Betrieb** auf den V2.1-Steckplätzen (nur STEP/DIR/EN), Microstepping per Jumper, kein UART | Team | |
| 5 | SD-Karte: Größe, Marke, Montage | **Integrierter microSD-Slot des V2.1**, SPI `gpio.12/13/14/15`, `card_detect_pin: NO_PIN`, 8 MHz, FAT32. Kartengröße/FAT32 im Meeting bestätigen | Team | |
| 6 | Not-Aus: Beschaltung und Wirkung | **Offen** — Abstimmung im Team-Meeting; Hardware-Not-Aus muss den Motorstrom abschalten | – | |
| 7 | Client: Web-App, native App, Home Assistant oder Skript | **Ausschließlich eigene Web-App** (keine native App, kein Home Assistant, keine Skripte). Stack: **TypeScript + React + Vite**, browser-only ohne Backend, UI Deutsch; umgesetzt in `src/web/` (M1) | Team | |
| 8 | API-Passwort ja/nein | **Offen** — Abstimmung im Team-Meeting | – | |
| 9 | Lizenz / Code-Übernahme (GPLv3) | **Offen** — Abstimmung im Team-Meeting; Arbeitskopie `src/firmware/` liegt bereits vor (GPLv3, privater Eigenbau). Bei Veröffentlichung/Weitergabe sind die GPL-Pflichten einzuhalten | – | |
| 10 | Potis `gpio.32`/`gpio.33`: Funktion | **Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override.** ADC1-Pins ohne störende Pull-Ups prüfen; ADC-Erweiterung ist implementiert (`AnalogControls`, DW-FW-022) und auf dem Test-ESP32 geflasht, Potis noch nicht verdrahtet | Team | |

**Teilnehmer:** ______________________________
**Datum:** ______________
**Nächster Termin:** ______________

---

# Teil C — Quellenverzeichnis

**Zweck:** Zentrales Verzeichnis aller übernommenen, portierten oder stark angelehnten Bausteine aus den Referenz-Repositories. Ergänzt die Pflichtangabe direkt im Quellcode (siehe `AGENTS.md`, Abschnitt 3).

**Referenz-Repositories:**

| Kürzel | Repository | Pfad | Lizenz |
|---|---|---|---|
| DW | Dune Weaver (Host: Python-Backend, React-SPA, WLED-Anbindung) | `original-source/dune-weaver/` | GPL-3.0 (Open Source) bzw. kommerzielle Lizenz |
| DW-FW | Dune Weaver Firmware (FluidNC-v3.9.5-Fork, Branch `thr-kinematics`) | `original-source/dune-weaver-firmware/` | **GPL-3.0** (erbt von FluidNC) |
| SF | Sandify (Muster-Generator) | `original-source/sandify/` | siehe Repository |
| MV | Eigenes Vorlagen-Design „Polar Sandbox" (Svelte-Prototyp mit Node-Backend) | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/` | eigene Arbeit (Referenz für unsere Web-App) |

> **Architektur-Hinweis (Option A, Single-ESP32):** Maßgeblich für unser Projekt ist **DW-FW**. Die Firmware vereint Motorsteuerung, ThetaRho-Kinematik, SD-Playlists, HTTP-API und WS2812-LEDs auf einem ESP32. Die DW-Host-Einträge (Abschnitte C2–C4) dokumentieren weiterhin das **Vergleichs- und Referenzverhalten** (z. B. `.thr`-Format, Playlist-Logik, Kalibrierung), sind aber **nicht mehr** als Host-Architektur für uns geplant.

---

## C1. Regeln (kurz)

1. Jede übernommene, portierte oder stark angelehnte Datei, Klasse oder Funktion wird **hier** eingetragen.
2. Zusätzlich steht im Code ein Kommentar mit **exaktem Originalpfad** und Repository-Name, z. B.:
   ```cpp
   // Quelle: original-source/dune-weaver-firmware/FluidNC/src/Kinematics/ThetaRho.cpp
   ```
3. Der Eintrag nennt **was** übernommen wurde, **woher** es stammt und **wohin** es bei uns ging.
4. Änderungen am Original werden nicht vorgenommen (`original-source/` ist schreibgeschützt).
5. Bei Code-Übernahme ist die **Lizenzfrage vor der Implementierung** zu klären (GPL-3.0 kann Folgepflichten auslösen, siehe Abschnitt C8).

### Status-Legende

| Status | Bedeutung |
|---|---|
| **übernommen** | Code/Datei 1:1 oder nahezu unverändert kopiert |
| **portiert** | Logik übernommen, aber in unserer Sprache/Struktur neu geschrieben |
| **abgeleitet** | Konzept/Verhalten als Vorbild genutzt, kein Code kopiert |
| **Referenz** | Nur gelesen und dokumentiert (z. B. für Architekturentscheidungen) |

> **Aktueller Stand:** Mit `src/firmware/` liegt eine vollständige Arbeitskopie des DW-FW-Repos vor (DW-FW-021). Eigene Ergänzungen (DW-FW-022, DW-FW-023) sind als Eigenentwicklung bzw. Anpassung markiert. Mit `src/web/` existiert der Client (M1); die drei daraus portierten Sandify-Bausteine stehen in **C6** (`SF-001`–`SF-003`), die sechs zusätzlich portierten generativen Sandify-Formen samt ihrer Hilfsbausteine und der Mini-Vorschau aus `.thr`-Dateien in **C6** (`SF-004`–`SF-014`, dazu das live mitlaufende Canvas-Sandbett `SF-015` und das gemeinsame Kugelfurchen-Relief `SF-016` aus `original-source/sand.html`), das übernommene Oberflächen-Design des eigenen Svelte-Prototyps in **C6b** (`DS-001`–`DS-010`), das portierte Musterstudio, der neu aufgebaute Playlist-Bereich, die LED-Vorschau und die LED-Browse-Oberfläche in **C6c** (`ST-001`–`ST-015`). Alle übrigen Einträge bleiben Referenz.

---

## C2. Dune Weaver — Architektur & Systemverständnis

> Historische Host-Referenz. Für unser Zielbild (Single-ESP32) liefert sie das **Verhalten**, das die Firmware nachbildet — nicht mehr die geplante Architektur.

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-001 | Systemaufteilung Host ↔ ESP32, Polar-Koordinaten (`theta`/`rho`), `.thr`-Dateiformat, Tischvarianten | `original-source/dune-weaver/README.md` | Dokumentation | Teil A, Abschnitte 1 und 4 | Referenz |
| DW-002 | Verbindungsaufbau (Serial/WebSocket), G-code-Versand, Warten auf `ok`, Statusabfrage | `original-source/dune-weaver/modules/connection/connection_manager.py` | Konzept | Vergleich mit dem HTTP-Weg der Firmware (`DW-FW-003`) | Referenz |
| DW-003 | Alarm-Erkennung und Entsperren (`$X`), Homing-Ablauf, Soft-Reset (`$Bye`/Ctrl-X), Positionsabfrage | `original-source/dune-weaver/modules/connection/connection_manager.py` | Konzept | Teil A, Abschnitte 3.6, 5, 6 | Referenz |
| DW-004 | Erkennung des Tischtyps anhand `steps_per_mm`, Zuordnung Getriebeübersetzung | `original-source/dune-weaver/modules/connection/connection_manager.py` (`get_machine_steps()`) | Konzept | **entfällt** in der Firmware — ersetzt durch explizite `kinematics`-Werte (`DW-FW-005`) | Referenz |
| DW-005 | FluidNC-Konfigurationszugriff (`$CD`, `$/path`, `$/path=value`), kuratierte Einstellungsliste | `original-source/dune-weaver/modules/connection/fluidnc_config.py` | Konzept | Konfigurationsweg der Firmware | Referenz |
| DW-006 | Polar→X/Y-Umrechnung, Korrekturterm für mechanische Kopplung, Motion-Thread, Pause/Stop, θ-Reset | `original-source/dune-weaver/modules/core/pattern_manager.py` | Konzept | Vorbild für `ThetaRho` (`DW-FW-005`) | Referenz |
| DW-007 | Persistierte Maschinenparameter, Homing-Modus, LED-Einstellungen | `original-source/dune-weaver/modules/core/state.py` | Konzept | Vorbild für NVS-Einstellungen der Firmware | Referenz |
| DW-008 | Musterverwaltung, Playlists, Ausführungslogik, Fortschrittsberechnung | `original-source/dune-weaver/modules/core/pattern_manager.py`, `modules/core/playlist_manager.py`, `modules/core/cache_manager.py` | Konzept | Vorbild für `Playlist` (`DW-FW-007`) | Referenz |
| DW-009 | REST-Endpunkte, Status-WebSocket, Steuerbefehle (Start/Stopp/Homing/Jog) | `original-source/dune-weaver/main.py` | Konzept | Vergleich mit `/sand_*` (`DW-FW-003`) | Referenz |
| DW-010 | API-Vertrag zwischen Oberfläche und Backend | `original-source/dune-weaver/frontend/src/lib/apiClient.ts`, `original-source/dune-weaver/frontend/src/lib/types.ts` | Konzept | Client-Planung | Referenz |

---

## C3. Dune Weaver — Firmware & Hardware-Konfiguration (Host-Ära)

> Diese `config.yaml`-Varianten gehören zum alten Host-Modell. Die **aktuellen** Board-Konfigurationen stehen in Abschnitt C5 (`DW-FW-012`/`DW-FW-013`).

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-011 | Pin-Belegung, `steps_per_mm`, Max-Rate, Beschleunigung, Verfahrwege, Endschalter, Makro-Taster | `original-source/dune-weaver/firmware/dune_weaver/config.yaml` | Konzept | Teil A, Anhang A; Teil B, Abschnitt 1 | Referenz |
| DW-012 | Variante „Pro“ (abweichende Werte, STEP/DIR-Invertierung) | `original-source/dune-weaver/firmware/dune_weaver_pro/config.yaml` | Konzept | Teil B, Abschnitt 1 | Referenz |
| DW-013 | Variante „Mini“ (Unipolar-Ansteuerung, keine Endschalter, Crash-Homing) | `original-source/dune-weaver/firmware/dune_weaver_mini/config.yaml` | Konzept | Homing-Vergleich (Teil B, Abschnitt 1.4) | Referenz |
| DW-014 | Variante „Mini Pro“ inkl. 28BYJ-48-Variante | `original-source/dune-weaver/firmware/dune_weaver_mini_pro/config.yaml`, `.../config (28BYJ-48 variant).yaml` | Konzept | Teil B, Abschnitt 1 | Referenz |
| DW-015 | Variante „Gold“ | `original-source/dune-weaver/firmware/dune_weaver_gold/config.yaml` | Konzept | Teil B, Abschnitt 1 | Referenz |
| DW-016 | Kalibrierwerkzeug für Schritte pro Millimeter (ESP32 / TMC2209) | `original-source/dune-weaver/steps_calibration/steps_calibration_esp32.ino`, `.../steps_calibration_tmc2209.ino` | Konzept | Kalibrierprotokoll (Teil B, Abschnitt 1.6) | Referenz |

---

## C4. Dune Weaver — LEDs, Zusatzsysteme (Host-Ära)

> Die LED-Logik ist inzwischen in die Firmware gewandert (`DW-FW-008`). Diese Einträge dokumentieren nur noch das **Vergleichsverhalten** (Effekte, Idle-Timeout, WLED-Anbindung).

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-017 | LED-Abstraktion (einheitliche Schnittstelle für mehrere LED-Systeme) | `original-source/dune-weaver/modules/led/led_interface.py` | Konzept | Vergleich mit `Leds` (`DW-FW-008`) | Referenz |
| DW-018 | LED-Steuerung über WLED (HTTP/JSON-API) | `original-source/dune-weaver/modules/led/led_controller.py` | Konzept | **entfällt** — LEDs direkt am ESP32 (`DW-FW-008`) | Referenz |
| DW-019 | LED-Steuerung direkt per GPIO (WS2812/NeoPixel), Effekte, Paletten | `original-source/dune-weaver/modules/led/dw_led_controller.py`, `modules/led/dw_leds/` | Konzept | Effekt-/Paletten-Vergleich (`DW-FW-008`) | Referenz |
| DW-020 | Idle-Timeout für LEDs | `original-source/dune-weaver/modules/led/idle_timeout_manager.py` | Konzept | Vorbild für `$LED/IdleEffect` | Referenz |
| DW-021 | MQTT-Anbindung (Home Assistant) | `original-source/dune-weaver/modules/mqtt/` | Konzept | Optional, später (Client-seitig) | Referenz |
| DW-022 | WLAN-Einrichtung / Hotspot | `original-source/dune-weaver/modules/wifi/`, `original-source/dune-weaver/wifi/` | Konzept | Vergleich mit `WifiConfig` (`DW-FW-011`) | Referenz |
| DW-023 | Touch-UI (Qt/QML) | `original-source/dune-weaver/dune-weaver-touch/` | Konzept | Optional, später | Referenz |

---

## C5. Dune Weaver Firmware — Single-ESP32-Referenz (maßgeblich)

> **Repo:** `original-source/dune-weaver-firmware` · **Basis:** FluidNC v3.9.5, Branch `thr-kinematics` · **Lizenz:** GPLv3.
> Diese Einträge sind die Grundlage unseres Zielbilds: ein ESP32 für Motion, Kinematik, Playlists, LEDs und HTTP-API.

### C5.1 Dokumentation & Zielbild

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-001 | Single-ESP32-Zielbild: ein MKS-DLC32 als komplettes Gehirn, kein Pi, kein WLED | `original-source/dune-weaver-firmware/README.md` | Dokumentation | Teil A, Abschnitte 1 und 7 | Referenz |
| DW-FW-002 | Portierungsmatrix Host → Firmware, Flash-Budget, Feature-Stand | `original-source/dune-weaver-firmware/PORTING.md` | Dokumentation | Teil A, Abschnitte 1.2, 3.1 | Referenz |
| DW-FW-003 | HTTP-Vertrag, `/sand_*`-Routen, `$Sand/Status`-Schema, Upload/OTA, Lastschutz | `original-source/dune-weaver-firmware/API.md` | Dokumentation | Teil A, Abschnitte 2.2–2.6, 5.6, 6.1 | Referenz |
| DW-FW-004 | Copy-paste-Befehlsreferenz (Lesen, Starten, LEDs, Playlists, Dateien) | `original-source/dune-weaver-firmware/COMMANDS.md` | Dokumentation | Teil A, Abschnitt 2.2 | Referenz |
| DW-FW-020 | Hardware-/Betriebs-Gotchas: Pin-Konflikte, Flash-vs-ISR, RMT-Kanäle, Board-Unterschiede | `original-source/dune-weaver-firmware/CLAUDE.md`, `original-source/dune-weaver-firmware/POLLING.md` | Dokumentation | Teil A, Abschnitte 3, 6; Teil B, Abschnitt 2.1 | Referenz |

### C5.2 Motion, Kinematik & Muster

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-005 | ThetaRho-Kinematik: `theta_mm_per_rev`, `rho_mm`, `gear_ratio`, `invert_coupling`, Kopplung | `original-source/dune-weaver-firmware/FluidNC/src/Kinematics/ThetaRho.h`, `.../ThetaRho.cpp` | Konzept (Code-Vorbild) | Teil A, Abschnitt 4; Teil B, Abschnitt 1.2 | Referenz |
| DW-FW-006 | `.thr`-Übersetzer: `theta rho` → `G90G1X…Y…F…`, Preamble-Skip, Revolutions-Normalisierung | `original-source/dune-weaver-firmware/FluidNC/src/Kinematics/ThrTranslator.h`, `.../ThrTranslator.cpp` | Konzept (Code-Vorbild) | Teil A, Abschnitt 4.1 | Referenz |
| DW-FW-007 | Playlist-Runner: SD-Playlists, Shuffle, Pausen, Clear-Muster, Autostart, Fehlerzähler | `original-source/dune-weaver-firmware/FluidNC/src/Playlist.h`, `.../Playlist.cpp`, `.../PlaylistParse.h`, `.../PlaylistParse.cpp` | Konzept (Code-Vorbild) | Teil A, Abschnitt 5.4 | Referenz |
| DW-FW-015 | Job-/Dateifortschritt und Dateioperationen (`progress`, `elapsed`, Löschen/Umbenennen) | `original-source/dune-weaver-firmware/FluidNC/src/InputFile.cpp`, `.../FileCommands.cpp` | Konzept | Teil A, Abschnitte 2.3, 5.2 | Referenz |

### C5.3 LEDs

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-008 | LED-Engine: WS2812/SK6812 über RMT, `data_pin`, `num_leds` (1–300), `color_order`, `frame_ms`, Effekte/Paletten, Run-/Idle-Hooks, Auto-White | `original-source/dune-weaver-firmware/FluidNC/src/Leds.h`, `.../Leds.cpp`, `.../LedHook.h`, `.../LedWhite.h` | Konzept (Code-Vorbild) | Teil A, Abschnitte 3.5, 5.5; Teil B, Abschnitt 2.5 | Referenz |

### C5.4 API, Status & WLAN

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-009 | Status-Snapshot als JSON (`state`, `theta`, `rho`, `feed`, `progress`, `playlist`, `led`, `heap`, `sd_ok`, `fw`, `mcu`) | `original-source/dune-weaver-firmware/FluidNC/src/SandApi.h`, `.../SandApi.cpp`, `.../SandStatus.h`, `.../SandStatus.cpp` | Konzept (Code-Vorbild) | Teil A, Abschnitt 2.3 | Referenz |
| DW-FW-010 | HTTP-Server: `/command`, `/sand_*`, `/upload`, `/sd/…`, `/updatefw`; WebSocket im Sandtable-Build deaktiviert | `original-source/dune-weaver-firmware/FluidNC/src/WebUI/WebServer.cpp` | Konzept (Code-Vorbild) | Teil A, Abschnitte 2.1, 2.2 | Referenz |
| DW-FW-011 | WLAN-Einrichtung: STA→AP-Fallback, Captive Portal, Standalone-AP, Reconnect-Strategie | `original-source/dune-weaver-firmware/FluidNC/src/WebUI/WifiConfig.h`, `.../WifiConfig.cpp`, `.../CaptiveDns.h`, `.../CaptiveDns.cpp`, `.../WifiPortalPage.h` | Konzept | Teil A, Abschnitt 2.5 | Referenz |
| DW-FW-017 | mDNS-Discovery (`_http._tcp`, TXT `model`/`api`/`mac`) und deren Lastgrenzen | `original-source/dune-weaver-firmware/FluidNC/src/WebUI/Mdns.cpp` | Konzept | Teil A, Abschnitte 2.1, 2.4 | Referenz |
| DW-FW-016 | Quiet Hours („Still Sands“) und Zeitbasis (NTP, Zeitzone, Persistenz) | `original-source/dune-weaver-firmware/FluidNC/src/QuietHours.h`, `.../QuietHours.cpp`, `.../TimeKeeper.h`, `.../TimeKeeper.cpp` | Konzept | Teil A, Abschnitt 5.5 | Referenz |

### C5.5 Hardware-Konfiguration & Build

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-012 | Board-Konfiguration **MKS-DLC32 V2.1** (ESP32, 4 MB): I2SO, SD-SPI, LED `gpio.18`, Endschalter, Kinematik, Achsen, Makros | `original-source/dune-weaver-firmware/config_dwg_thetarho.yaml` | Konzept (Code-Vorbild) | `hardware/README.md`; Teil A, Abschnitt 3 und Anhang A; Teil B, Abschnitte 2.1–2.7; **Vorlage für `hardware/fluidnc/config.yaml`** | Referenz |
| DW-FW-013 | Board-Konfiguration **MKS DLC32 MAX V1.0** (ESP32-S3, 8 MB): direkte GPIOs, SD-SPI, LED `gpio.2`, Endschalter | `original-source/dune-weaver-firmware/config_dlc32max_thetarho.yaml` | Konzept (Code-Vorbild) | Teil A, Abschnitt 3; Teil B, Abschnitte 2.1–2.7; **Vergleichsreferenz** (nicht mehr Vorlage — unser Board ist der V2.1) | Referenz |
| DW-FW-014 | Build-Umgebungen `sandtable` / `sandtable_s3`, Partitionen (`min_littlefs.csv`, `sandtable_8MB.csv`), Flash-Budget | `original-source/dune-weaver-firmware/platformio.ini`, `.../min_littlefs.csv`, `.../sandtable_8MB.csv` | Konzept | Teil A, Abschnitt 3.1; Teil B, Abschnitt 2.1 | Referenz |

> **Eigene Erweiterung (implementiert, Hardware-Test ausstehend):** Die Potis an `gpio.32` (LED-Helligkeit) und `gpio.33` (Feedrate-Override) werden über die eigene `analog_controls:`-Sektion und `AnalogControls` in C++ per ADC gelesen — siehe **DW-FW-022** in Abschnitt C5.7. `user_inputs/analog*` bleibt davon unberührt (die Firmware liest diese weiterhin digital).

### C5.6 Test, Release & OTA

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-018 | Hardware-in-the-Loop-, Soak- und Fixture-Tests (Verhalten über lange Läufe) | `original-source/dune-weaver-firmware/hil/`, `.../soak/`, `.../fixture_tests/` | Konzept | Abnahme-/Testkonzept (Teil B, Abschnitt 4) | Referenz |
| DW-FW-019 | Release-Bau und OTA-Images (`esp32-firmware.bin` / `esp32s3-firmware.bin`), Update-Endpunkt | `original-source/dune-weaver-firmware/build-dw-release.py`, `.../build-release.py`, `.../releases/`, `.../FluidNC/src/WebUI/OTA.cpp` | Konzept | Teil A, Abschnitt 5.6 | Referenz |

### C5.7 Unsere Firmware-Arbeitskopie & eigene Erweiterungen

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-021 | Arbeitskopie der Dune-Weaver-Firmware (FluidNC-v3.9.5-Fork) als Basis für eigene Firmware-Änderungen; `original-source/` bleibt unverändert | `original-source/dune-weaver-firmware/` (kompletter Baum, 907 Dateien) | übernommen (1:1 kopiert) | `src/firmware/` | übernommen |
| DW-FW-022 | ADC-Auswertung der beiden Bedienpotis: `analog_controls:`-Sektion, Mittelwertbildung, Deadband, eigener FreeRTOS-Task; LED-Helligkeit über `Leds::setPotBrightness()`/`effectiveBrightness()`, Feedrate direkt über `sys.f_override` (geklemmt auf `FeedOverride::Min/Max`); `/sand_status` meldet die effektive Helligkeit | Eigenentwicklung; Vorbilder: `original-source/dune-weaver-firmware/FluidNC/src/Machine/UserInputs.cpp`, `.../src/Config.h`, `.../src/Leds.cpp`, `.../src/Planner.cpp` | abgeleitet / Eigenentwicklung | `src/firmware/FluidNC/src/Machine/AnalogControls.h`, `.../AnalogControls.cpp`; Änderungen in `.../Machine/MachineConfig.h/.cpp`, `.../Main.cpp`, `.../Leds.h/.cpp`, `.../SandApi.cpp`; Testkonfiguration `hardware/fluidnc/config_dev_esp32.yaml` | abgeleitet (Build + Flash ok, `/sand_status` meldet effektive Helligkeit; Potis noch nicht verdrahtet) |
| DW-FW-023 | Build-Fix: `git-version.py` bricht nicht mehr ab, wenn das umgebende Git-Repo keinen `remote.origin.url` besitzt (Fallback ` (noRemote)`); betrifft nur die Versionsanzeige, nicht die Firmware-Funktion | `original-source/dune-weaver-firmware/git-version.py` | angepasst (kleine Änderung) | `src/firmware/git-version.py` | angepasst |

---

## C6. Sandify

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| SF-001 | Geometrie-Basis für die Mustererzeugung: `subsample` (Segmentierung mit Deckel 1000 Segmente/Kante) und `toThetaRho` (Winkel `atan2(x, y)`, Theta-Akkumulation über Umdrehungen, rho-Normierung 0..1) | `original-source/sandify/src/common/geometry.js` | portiert (Victor-Objekte durch `{x, y}` ersetzt, Rechnung 1:1) | `src/web/src/pattern/geometry.ts` | umgesetzt, getestet (`src/pattern/__tests__/pattern.test.ts`) |
| SF-002 | `.thr`-Export: Endung, `#`-Kommentare, 5 Nachkommastellen, PRE/POST-Aufbau (bei uns auf den Kommentarkopf reduziert, weil die Firmware nur theta/rho liest) | `original-source/sandify/src/features/export/ThetaRhoExporter.js`, `original-source/sandify/src/features/export/Exporter.js` | portiert (als Funktion `exportThetaRho`, Ebenen statt Sandify-State) | `src/web/src/pattern/thetaRho.ts` | umgesetzt, getestet |
| SF-003 | Spiral-Muster („Wiper: Spiral"): `spiralVertices` mit konstanter Bogenlänge, Begrenzung von `deltaAngle` und radialem Zuwachs pro Winkel | `original-source/sandify/src/features/shapes/Wiper.js` | portiert (normiert auf `maxRadius = 1`; Konstanten maßstäblich angepasst) | `src/web/src/pattern/shapes/wiperSpiral.ts` | umgesetzt, getestet |
| SF-004 | Graph- und Wege-Helfer für die durchlaufenden Formen: ungewichteter/gewichteter Graph, BFS- und Dijkstra-Kürzeste Wege (mit Pfad-Cache), Teilgraphen verbinden (Kruskal), Union-Find, Priority-Queue, Chinesischer Briefträäger (Eulerisierung), Eulersche Route, Geometrie-Helfer (`mix`, `circle`, `arc`, `toPolar`, `centerOnOrigin`, `proximityNode`) | `original-source/sandify/src/common/Graph.js`, `.../PriorityQueue.js`, `.../UnionFind.js`, `.../chinesePostman.js`, `.../eulerian_trail/eulerianTrail.js`, `.../geometry.js` | portiert (Victor → `{x, y}` mit stabiler Textkennung; eigene, typisierte Implementierung statt der `any`-Originale; Hierholzer iterativ statt rekursiv, damit große Graphen den Stack nicht sprengen) | `src/web/src/pattern/studio/graph.ts` | umgesetzt, getestet |
| SF-005 | Perlin- und Simplex-Rauschen: Permutationstabelle, Gradienten, Seed-Behandlung (2^16 Werte), 2D- und 3D-Varianten | `original-source/sandify/src/common/noise.js` (dort selbst ein Port von `noisejs`) | portiert (Rechenweg unverändert; der Seed wird vor jeder Formberechnung gesetzt, damit jedes Muster reproduzierbar bleibt) | `src/web/src/pattern/studio/noise.ts` | umgesetzt |
| SF-006 | Voronoi-Muster: Punktverteilung (gewichtet bzw. Poisson-Disk), alle Gewichtsfunktionen (gleich, Mitte, Dichte, exponentiell, invers, linear, log, radial, zufällig, Perlin, Simplex, Welle), Lloyd-Relaxation, Delaunay-/Voronoi-Aufbau, Tiefensuche-Weg durch die Zellenkanten, Zentrierung auf den Ursprung | `original-source/sandify/src/features/shapes/Voronoi.js`, `original-source/sandify/src/common/voronoi.js` | portiert (Zufall über `seedrandom` wie im Original, damit der Seed dieselbe Punktverteilung ergibt; Dichte-Gewichtung per direkter Nachbarsuche statt KDBush — das Original begrenzt dort den Suchradius, wir suchen den echten Nachbarn, dadurch in Einzelfällen minimal andere Punkte; Fremdbibliotheken `d3-delaunay` und `poisson-disk-sampling` wie im Original) | `src/web/src/pattern/studio/shapes/voronoi.ts` | umgesetzt, getestet |
| SF-007 | Rauschwellen: Partikelstartpunkte, zwei gegenläufige Kurven je Welle, Fortschreibung über Perlin-/Simplex-Rauschen, Anschluss über den Tischrand, Ähnlichkeitsprüfung benachbarter Wellen (`curve-matcher`) | `original-source/sandify/src/features/shapes/NoiseWave.js` | portiert (Victor → `{x, y}`; Tisch-Hilfsfunktionen `inBounds`, Randpunkt und Bogen liegen lokal vor, weil das Studio nur den Tischradius kennt; Zufall über `seedrandom` wie im Original; die Ebene bleibt unverschiebbar, die Pipeline verrechnet die Lage) | `src/web/src/pattern/studio/shapes/noiseWave.ts` | umgesetzt, getestet |
| SF-008 | Chladni-Figuren: Berechnungsmethoden (Interferenz, Harmonische, Anregung) für rechteckige und kreisförmige Platten, Bessel-Nullstellen, Superpositionsmodi, Schwellenwerte, Marching-Squares-Konturen, Randlinien, Zusammenbau zu einem zusammenhängenden Weg | `original-source/sandify/src/features/shapes/chladni/Chladni.js`, `.../chladni/config.js`, `.../chladni/helpers.js`, `.../chladni/methods.js`, `.../chladni/pathBuilder.js` | portiert (1:1-Port mit `@ts-nocheck`; Fremdbibliotheken `marching-squares` und `bessel` wie im Original, damit die Konturen exakt gleich berechnet werden) | `src/web/src/pattern/studio/shapes/chladni.ts` | umgesetzt, getestet |
| SF-009 | Fraktales Spirograph: Kette abrollender Kreise (`Orbit`), Geschwindigkeiten, Abrollrichtung, Punktfolge | `original-source/sandify/src/features/shapes/fractal_spirograph/FractalSpirograph.js`, `.../fractal_spirograph/Orbit.js` (Idee: https://thecodingtrain.com/CodingChallenges/061-fractal-spirograph) | portiert (Victor → `{x, y}`; Parameter kommen aus dem Formzustand) | `src/web/src/pattern/studio/shapes/fractalSpirograph.ts` | umgesetzt, getestet |
| SF-010 | Tessellation Twist: rekursiver Dreiecks-Zerfall, Drehung pro Ebene, Graph-Aufbau, Eulersche Route | `original-source/sandify/src/features/shapes/tessellation_twist/TessellationTwist.js` (Idee: https://codepen.io/rafaelpascoalrodrigues/pen/KpBJve) | portiert (Victor → Graphknoten mit stabiler Kennung; Skalierung und Deduplizierung wie im Original) | `src/web/src/pattern/studio/shapes/tessellationTwist.ts` | umgesetzt, getestet |
| SF-011 | V1-Engineering-Logo: alle 417 Stützpunkte in Originalreihenfolge | `original-source/sandify/src/features/shapes/v1_engineering/V1Engineering.js`, `.../v1_engineering/Vicious1Vertices.js` | portiert (Punkte 1:1 übernommen, als `[x, y]`-Paare abgelegt) | `src/web/src/pattern/studio/shapes/v1Engineering.ts` | umgesetzt, getestet |
| SF-012 | Formverzeichnis-Erweiterung: die sechs neuen Formen mit Startzustand, Normalisierung, Parameterdefinition (deutsche Labels) und Geometrie; Typdeklarationen für die Fremdbibliotheken ohne eigene Typen | `original-source/sandify/src/features/shapes/` (Formdefinitionen und Optionen), `original-source/sandify/src/features/shapes/Shape.js` | portiert (typisiertes `ShapeModel` des Studios; `Shape`-Automatik des Originals durch `cacheGeometry` und explizite Modellfunktionen ersetzt) | `src/web/src/pattern/studio/registry.ts`, `src/web/src/pattern/studio/types.ts`, `src/web/src/types/vendor.d.ts` | umgesetzt |
| SF-013 | Tests der neuen Formen: Registry-Abdeckung, Endlichkeit der Punkte, Seed-Determinismus (Voronoi, Rauschwellen), Wiederholbarkeit (Tessellation Twist, Spirograph), Chladni-Konturen, V1-Punktanzahl, Randbeschnitt beim Rauschwellen-Weg | `original-source/sandify/src/features/shapes/Voronoi.js`, `.../NoiseWave.js`, `.../chladni/Chladni.js`, `.../fractal_spirograph/FractalSpirograph.js`, `.../tessellation_twist/TessellationTwist.js`, `.../v1_engineering/V1Engineering.js` | eigene Tests (prüfen die portierten Eigenschaften, keine Originaldatei) | `src/web/src/pattern/studio/__tests__/newShapes.test.ts` | umgesetzt |
| SF-014 | Mini-Vorschau einer `.thr`-Datei: Polar-zu-SVG-Rechnung der Firmware-Konvention (theta = 0 zeigt nach oben, Drehung im Uhrzeigersinn), Zwischenpunkte entlang der Winkeldifferenz, Punktabzug und Pfadlängen-Budget | `original-source/sandify/src/common/geometry.js` (`toThetaRho`: Winkel `atan2(x, y)`), `original-source/dune-weaver-firmware/API.md` (Abschnitt "Fetch a file": `GET /sd/patterns/<name>.thr`) | portiert (Rechnung identisch zur App-Konvention; das Parsen der Datei und die Pfad-Aufbereitung sind Eigenentwicklung) | `src/web/src/pattern/thrPreview.ts`, `src/web/src/api/TableClient.ts` (`fetchFile`) | umgesetzt, getestet |
| SF-015 | Live-Sandbett im Canvas: Sandfläche als Kreis mit 90 % Radius auf dunklem Rand, mit dem echten Fortschritt wachsende Spur, `requestAnimationFrame` und exponentielle Fortschritts-Glättung zwischen den Statusabfragen, Kugel am Ende der gepflügten Spur, Ersatzspur aus `/sand_status` bei Playlists/Clear, gemeinsamer Punkt-Cache für alle Vorschauen | `original-source/dune-weaver/frontend/src/pages/BrowsePage.tsx` (Offscreen-Canvas, `polarToCartesian`, inkrementelles Zeichnen, Marker), `original-source/dune-weaver/modules/core/preview.py` (Kreisfläche und Rand) | portiert (Canvas statt SVG; Fortschritt aus echtem `/sand_status` statt aus einer Uhr; keine Speed-/Scrub-Slider, da der Tisch das Tempo vorgibt; deutsche Kommentare; TableClient statt IndexedDB; das Relief selbst stammt aus `SF-016`) | `src/web/src/ui/SandBed.tsx`, `src/web/src/ui/SandPreview.tsx`, `src/web/src/styles.css` (`.sand-bed`, `.sand-bed__canvas`, `.sand-preview`) | umgesetzt, getestet |
| SF-016 | Sandrelief mit echter Kugelfurche: 2D-Höhenfeld, Kugel drückt eine Furche ein und wirft daneben einen Wall auf, Relief-Schattierung über die Richtungsableitung mit feinem Korn, metallische Stahlkugel mit Glanzpunkt und Kontaktschatten; dieselbe Zeichenfläche (`SandPreview`) für Mini-Vorschauen, Player-Cover, Muster-Kachel und Studio-Hintergrund | `original-source/sand.html` (Klasse `SisyphusBallLoader`, Abschnitt „5. MAGNETKUGEL-FURCHE“, ca. Zeile 1000–1147: Höhenfeld, Verdrängung, Wall, Schattierung, Kugel) | portiert (neutralgraue Palette statt beiger Sand, Höhenfeld in normierten Bettkoordinaten, deterministisches Korn, keine globale Rückfederung — eine Furche bleibt bis zum Clear-Muster, Auflösung nach Canvas-Größe; statische Vorschauen zeichnen ohne Animation) | `src/web/src/ui/sandRender.ts`, `src/web/src/ui/SandBed.tsx`, `src/web/src/ui/SandPreview.tsx`, `src/web/src/ui/PatternThumb.tsx`, `src/web/src/ui/PlayerBar.tsx`, `src/web/src/ui/PatternTab.tsx`, `src/web/src/ui/StudioPreview.tsx` | umgesetzt, getestet |

---

## C6b. Eigenes Vorlagen-Design „Polar Sandbox" (Web-App)

> **Repo:** `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend` · **Basis:** Svelte + Tailwind + Node-Backend · **Lizenz:** eigene Arbeit.
> Übernommen wurde die **visuelle Sprache und der Aufbau** der Oberfläche, nicht das Backend. Die Svelte-Komponenten wurden nach React portiert und an unseren `TableClient` angepasst: keine Node-Persistenz, Playlists sind SD-Textdateien der Firmware, der LED-Editor spricht direkt `/sand_led`. Farbgebung bewusst auf **eine Akzentfarbe** (Sandgelb `#FFD749`) reduziert; die Bühne des Sandbetts ist neutralgrau (`--deep: #141414`), das frühere Tiefviolett ist entfallen.

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DS-001 | App-Shell: mobile `max-w-2xl`-Bühne, drei Tabs, Kopfzeile mit Status-Chip, eingehangene Tab-Hosts | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/App.svelte` | portiert (Svelte → React) | `src/web/src/App.tsx` | umgesetzt |
| DS-002 | Steuerungs-Tab: Sandbett-Anzeige mit θ/ρ, **Transport-Leiste wie beim Kassettenrecorder** (Pause, Stop, Home, Unlock, Neu laden — nur Symbole in einer Reihe), **Status und LED als Icon-Knopf in der Anzeige** (Status öffnet ein Blatt mit den Details, der LED-Knopf den LED-Editor), Feed-Kachel | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte` (Sandbett-Karte mit θ/ρ, Speed-Kachel mit Modal, grosse Touch-Knoepfe, Status-/Fortschrittsbereich, LED-Kachel mit Modal; der LED-Knopf und das Lampen-Symbol stammen aus dem Original) | portiert (React; nur die in unserer Firmware vorhandenen `/sand_*`-Routen; die Anzeige trägt Status und LED als Icon, damit keine weiteren Kacheln den Bildschirm füllen) | `src/web/src/ui/ControlTab.tsx`, `src/web/src/ui/SandBed.tsx` | umgesetzt |
| DS-003 | Rundes Sandbett: Bühne, Musterspur, Positionskugel, Pulsieren im Lauf | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/SandBed.svelte` | portiert (React; Polar→Canvas an unsere Firmware-Konvention `x = 50 + rho·R·sin θ`, `y = 50 − rho·R·cos θ` angepasst; die Bühne ist neutralgrau, Spur und Kugel kommen aus dem Relief-Renderer `SF-016`) | `src/web/src/ui/SandBed.tsx` | umgesetzt |
| DS-004 | Player-Leiste über der Navigation: Fortschrittsbalken, Mini-Sandbett, Titel, Pause/Stop | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerBar.svelte` | portiert (React; immer sichtbar, direkt gegen `/sand_status`, Queue/Playlist-Anzeige ergänzt) | `src/web/src/ui/PlayerBar.tsx` | umgesetzt |
| DS-005 | Steuerungs-Tab: Sandbett-Karte mit θ/ρ, Feed-Kachel mit Modal, Touch-Knöpfe, Status-/Fortschrittsbereich | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte` | portiert (React; LED-Kachel öffnet den eigenen LED-Editor `DS-010`) | `src/web/src/ui/ControlTab.tsx` | umgesetzt |
| DS-006 | Muster-Tab/-Generator: Formular-Panel, große Vorschau, Punktzahl-Chip, Primäraktion | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternTab.svelte`, `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternGenerator.svelte` | portiert (React; der Einzel-Generator ist durch das portierte Musterstudio ersetzt, die Sandify-Spirale ist jetzt der Formtyp „Wischer: Spiral“, Playlist-Bereich `DS-009` darunter) | `src/web/src/ui/PatternTab.tsx` | umgesetzt |
| DS-007 | Einstellungs-Tab und Design-Tokens: dunkle Zinc-Basis `#09090b`, **eine** Akzentfarbe `#FFD749` (+`--accent-strong/-soft/-line`), neutralgraues Sandbett-Grau (`--deep: #141414`), Rot/Grün nur semantisch, abgerundete Panels, große Touch-Flächen | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/SettingsTab.svelte`, `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/app.css`, `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/tailwind.config.js` | portiert (Tailwind-Klassen als normales CSS umgesetzt, keine zusätzliche UI-Abhängigkeit) | `src/web/src/ui/SettingsTab.tsx`, `src/web/src/styles.css` | umgesetzt |
| DS-008 | Großer Player im Spotify-Stil: Cover als live gerendertes Sandbett, Titel/Playlist-Zeile, Fortschritt mit Zeiten, runde Transport-Knöpfe, Queue-Ansicht mit aktuellem/nächstem Muster | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerModal.svelte`, `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerControls.svelte`, `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerQueue.svelte` | portiert (React; kein Suchlauf/„vorheriges“, daher Stop/Weiter statt Fake-Zurückspulen; Queue aus `status.playlist`) | `src/web/src/ui/PlayerModal.tsx` | umgesetzt |
| DS-009 | Playlist-Verwaltung unter „Muster“: Name, Muster-Mehrfachauswahl mit Filter, Anlegen als `/playlists/<name>.txt`, Liste vorhandener Playlists mit Cover, Bearbeiten und Löschen (Starten passiert im Player, siehe `ST-013`) | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PlaylistView.svelte`, `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PatternTab.svelte` | portiert (React; SD-Textdatei statt Backend-JSON, Upload über den `.thr`-Mechanismus, Start via `$Playlist/Run`) | `src/web/src/ui/PlaylistPanel.tsx` | umgesetzt |
| DS-010 | LED-Editor: animierte Ring-Vorschau mit **Ein-/Ausschalter in der Ringmitte**, Effekt-Liste mit Vorschau je Effekt, Paletten-Liste mit Farbstreifen, Farbwahl nur für Effekte, die Farben benutzen, Helligkeit/Tempo und der zweite Regler mit der je Effekt geltenden Bedeutung | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte` (Ring-Vorschau, Effekt-/Palettenwahl, Live-Vorgabe ohne Flash-Schreiben; der Schalter in der Ringmitte stammt aus dem Dune-Original); Effekt- und Paletten-Bedeutung aus der eigenen Firmware (`src/firmware/FluidNC/src/Leds.h`, `src/firmware/COMMANDS.md`) | portiert (React; direkter Aufruf von `/sand_led`, Effekt-/Palettenliste aus der Firmware statt Backend; `power` gibt es nicht → `effect=off` wie in der Firmware-Doku; neu: die Vorschau animiert den Effekt wirklich, und der Editor zeigt nur die Regler und Farben, die der gewählte Effekt überhaupt auswertet) | `src/web/src/ui/LedEditor.tsx`, `src/web/src/ui/ledOptions.ts`, `src/web/src/ui/LedRing.tsx`, `src/web/src/ui/ledPreview.ts` | umgesetzt, getestet |

---

## C6c. Musterstudio (Sandtable Studio, Web-App)

> **Repo:** `original-source/myversion_generation/sandtable-studio` · **Basis:** Vanilla JS (Classic Scripts) + Canvas/DOM · **Lizenz:** eigene Arbeit.
> Übernommen wurde die **komplette Mustererzeugung**: Formverzeichnis, Generatoren, Labyrinth-Algorithmen, Layer-Transformation, Tischrand-Clipping, Verbindungen, Werkzeugweg und `.thr`-Export. Die Classic-Scripts wurden zu ES-Modulen mit Typen umgebaut; die Bedienung läuft über Formulare und Schieberegler, die Vorschau zusätzlich über Zeiger-/Touch-Gesten. Die teuren Generatoren (Labyrinth, Kreispacker, Flächenfüller, Flusskacheln, fraktale Linien) berechnen ihre Rohgeometrie nur einmal je Formzustand (`cacheGeometry`). Die Gesten (Ziehen, Eckgriffe, Drehgriff, Mausrad) sind zusätzlich aus **Sandify** übernommen und in `ST-009` belegt.

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| ST-001 | Formgeneratoren: deterministischer Seed-Zufall, L-System-Flächenfüller, fraktale Linien (inkl. Verzweigung), Flusskacheln, Kreispacker, Wischer (Linien/Spirale) | `original-source/myversion_generation/sandtable-studio/src/shapes/generators.js`; Zufall, Flusskachel-Graph und Wischer-Winkel zusätzlich nach `original-source/sandify/src/features/shapes/flow_tile/FlowTile.js`, `.../circle_packer/CirclePacker.js`, `.../Wiper.js` und `seedrandom` | portiert (ES-Modul, `@ts-nocheck`; lokale Normalisierer statt Zugriff auf das Formverzeichnis, Zyklus vermieden; **Abweichungen zum Studio, bewusst in Richtung Sandify korrigiert**: Zufall jetzt über `seedrandom` wie in Sandify statt über die abweichende ARC4-Kopie des Studios, Wischwinkel wie in Sandify auf [0, 180) normalisiert, Flusskacheln mit Rand-Routing, MST-Anbindung und Eulerscher Route nach dem Sandify-Aufbau, BFS-Suche gegen Endlosschleifen abgesichert; die Skalierung auf 18 Einheiten aus Sandify übernimmt bei uns die Pipeline über die Layergröße) | `src/web/src/pattern/studio/generators.ts` | umgesetzt |
| ST-002 | Labyrinth: Rechteck-/Kreis-/Hex-/Dreieckgitter, Algorithmen Backtracker, Division, Eller, Kruskal, Prim, Sidewinder, Wilson, Ein-/Ausgänge, Lösungspfad, Euler-Pfad als Werkzeugweg | `original-source/myversion_generation/sandtable-studio/src/shapes/maze.js`; die Algorithmen- und Gitter-Semantik stammt aus `original-source/sandify/src/features/shapes/maze/Maze.js`, `.../maze/algorithms/*.js`, `.../maze/grids/*.js` | portiert (IIFE und `window`-Globals entfernt, `@ts-nocheck`; der Zufall kommt jetzt über `seedrandom` wie in Sandify, damit der Seed dieselbe Folge ergibt; zwei bewusste Abweichungen bleiben: die Reihenfolge der Wandsegmente (N, O, S, W statt N, W, S, E) und die Auswahl der Ein-/Ausgangskandidaten) | `src/web/src/pattern/studio/maze.ts` | umgesetzt |
| ST-003 | Formverzeichnis: 16 Formmodelle mit Startzustand, Normalisierung, Parameterdefinition und Geometrie (Polygon inkl. abgerundeter Ecken, Stern, Punkt, Kreis, Herz, Reuleaux, Rose, Kleeblatt, Netz, Wischer, Kreispacker, Flächenfüller, Flusskacheln, fraktale Linien, Labyrinth, Linienzug) | `original-source/myversion_generation/sandtable-studio/src/shapes/registry.js`, `original-source/myversion_generation/sandtable-studio/index.html` | portiert (typisierte `ShapeModel`-Schnittstelle, deutsche Labels; Polygon-Parameter aus dem HTML in das Verzeichnis übernommen, dynamische Tabellen über feste Signaturen angebunden) | `src/web/src/pattern/studio/registry.ts` | umgesetzt |
| ST-004 | Werkzeugweg-Pipeline: Layer-Transformation (Skalieren/Drehen/Verschieben), Seitenverhältnis, Clipping am Tischradius, Verbindungen direkt/am Rand, Start-/Endpunkte, 2-mm-Downsampling und `.thr`-Export | `original-source/myversion_generation/sandtable-studio/src/app.js`; das Downsampling und die θ/ρ-Umrechnung stammen aus `original-source/sandify/src/common/geometry.js` (`subsample`, `toThetaRho`) | portiert (reine Funktionen ohne DOM; `subsample`/`toThetaRho` aus `src/web/src/pattern/geometry.ts` wiederverwendet — die Abtastung folgt damit Sandify, nicht der Studio-Variante, und setzt am Streckenanfang mit 2-mm-Schritten an) | `src/web/src/pattern/studio/pipeline.ts` | umgesetzt |
| ST-005 | Studio-Zustand: Standardwerte, neue/duplizierte Layer, Normalisierung gespeicherter Layer, automatische Speicherung im Browser (`localStorage`, eigener Schlüssel `sandtisch-musterstudio`) | `original-source/myversion_generation/sandtable-studio/src/app.js` | portiert (eigener Speicher-Schlüssel, Prüfung gegen das aktuelle Formverzeichnis; Default-Layer ist die Spirale) | `src/web/src/pattern/studio/state.ts`, `src/web/src/pattern/studio/types.ts` | umgesetzt |
| ST-006 | Studio-Vorschau: Tischrand, alle Layerpfade, gestrichelte Verbindungen, Einzelpunkt-Marker, Live-Kugel aus `theta`/`rho` sowie Transformationsrahmen mit vier Eckgriffen, Drehgriff und unsichtbaren Trefferpfaden | `original-source/myversion_generation/sandtable-studio/src/app.js`, `original-source/myversion_generation/sandtable-studio/src/index.html`, `original-source/myversion_generation/sandtable-studio/styles.css` | portiert (React/SVG statt imperativer DOM-Erzeugung; eine Akzentfarbe, aktive Ebene hervorgehoben; Trefferpfade am Touchscreen verbreitert) | `src/web/src/ui/StudioPreview.tsx` | umgesetzt |
| ST-007 | Studio-Oberfläche: Layerliste mit Sichtbarkeit/Reihenfolge, Formauswahl mit dynamischen Parametern, Punkteliste für den manuellen Linienzug, Transformationsfelder (als Zahlen-Fallback), Verbindungsart, Maschinen-/Exporteinstellungen, Punktzahl/Umdrehungen/ρ-Anzeige, Hochladen/Starten/`.thr`-Speichern, Clear-Modus | `original-source/myversion_generation/sandtable-studio/src/app.js`, `original-source/myversion_generation/sandtable-studio/src/index.html` | portiert (React-Formulare; die Zeiger-Gesten liegen in ST-009, Upload/Start gegen die bestehende Firmware-API) | `src/web/src/ui/PatternStudio.tsx`, `src/web/src/ui/PatternTab.tsx`, `src/web/src/styles.css` | umgesetzt |
| ST-008 | Tests für das Musterstudio: Seed-Determinismus, Polygon/Stern/Spirale, Labyrinth, Layer-Normalisierung, Clipping/Tischgrenzen, Start-/Endpunkte, Dateinamen, `.thr`-Format und ρ-Grenzen, Zustands-Normalisierung, Server-Render der Oberfläche, Gestenrechnung (Rastung, lokale Koordinaten, Größe, Mausrad) | `original-source/myversion_generation/sandtable-studio/src/shapes/generators.js`, `.../maze.js`, `.../app.js`, `original-source/sandify/src/common/util.js` | eigene Tests (prüfen die portierten Eigenschaften, keine Originaldatei) | `src/web/src/pattern/studio/__tests__/studio.test.ts`, `src/web/src/pattern/studio/__tests__/transform.test.ts`, `src/web/src/ui/__tests__/studio-render.test.tsx` | umgesetzt |
| ST-009 | Zeiger-/Touch-Gesten im Studio: Layer antippen und ziehen (verschieben), vier Eckgriffe zum Skalieren (mit/ohne Seitenverhältnis, Mindestgröße 5 mm), Drehgriff mit 45°-Rastung (5° Toleranz), Mausrad-Skalierung; Zahlenfelder bleiben als Fallback | `original-source/myversion_generation/sandtable-studio/src/app.js` (`snapRotation`, `layerLocalFromWorld`, Pointer-Handler), `original-source/sandify/src/features/preview/ShapePreview.js` (Ziehen/Eckgriffe/Drehgriff/Mausrad), `original-source/sandify/src/common/util.js` (`scaleByWheel`) | portiert (reine, testbare Rechenfunktionen ohne DOM; Touch-Trefferflächen verbreitert; Rastung 45° statt 90°, weil das Studio-Verhalten für freie Muster besser passt) | `src/web/src/pattern/studio/transform.ts`, `src/web/src/ui/StudioPreview.tsx`, `src/web/src/styles.css` | umgesetzt |
| ST-011 | Bedienhilfen fuer den neuen Playlist-Bereich: Vorschaubilder-Cache (Memory + localStorage), Nachladen erst beim Sichtwerden mit begrenzter Parallelitaet, Umsortieren per Ziehen (Pointer Events statt HTML5-Drag-and-Drop, das auf Touch unzuverlaessig ist) | Eigenentwicklung; Idee der Vorschaubilder aus original-source/myversion_app_firmware/.../PlayerModal.svelte (live gerendertes Cover) | Eigenentwicklung | src/web/src/pattern/thumbnails.ts, src/web/src/ui/PatternThumb.tsx, src/web/src/ui/useInView.ts, src/web/src/ui/useDragReorder.ts | umgesetzt, getestet |
| ST-012 | LED-Effekt-Vorschau im Browser: 39 Effekte als kleine Ring-Vorschauen (Standbild) und als animierter Groß-Ring, Paletten-Farbtabellen der Firmware (16 Stützstellen), zweite Regler-Bedeutung je Effekt | `src/firmware/FluidNC/src/Leds.cpp` (Paletten-Tabellen `palOcean` … `palSunset`, Effekt-IDs), `src/firmware/COMMANDS.md` (Tabelle „Effect \| Speed \| Intensity") | Eigenentwicklung (die Rechnung ist eine Näherung: sie zeigt, "wie es aussieht", nicht pixelgenau die Firmware; die Palettenfarben und die Regler-Bedeutung sind übernommen) | `src/web/src/ui/ledPreview.ts`, `src/web/src/ui/LedRing.tsx`, `src/web/src/ui/__tests__/led.test.ts` | umgesetzt, getestet |
| ST-013 | Abspielen im Player: Blatt „Was abspielen?“ mit den Playlists (Cover, Musterzahl) und den Mustern der SD-Karte (Raster mit Mini-Vorschau); ein Tippen startet eine Playlist (`$Playlist/Run=`) oder ein Muster (`$Sand/Run=`). Der Muster-Tab verwaltet nur noch (anlegen, ändern, löschen) | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/player/PlayerQueue.svelte` (Bibliothek/Queue im Player, Kacheln mit Cover), `original-source/dune-weaver-firmware/API.md` (`$Sand/Run`, `$Playlist/Run`) | Eigenentwicklung (React; der Player sammelt, was laufen kann, der Muster-Tab bleibt Verwaltung - „erstellen“ und „abspielen“ sind getrennte Wege) | `src/web/src/ui/StartSheet.tsx`, `src/web/src/ui/PlayerBar.tsx`, `src/web/src/ui/usePlaylistItems.ts` | umgesetzt |
| ST-014 | Vorschaubilder auf der SD-Karte: Beim Upload eines Musters entsteht aus demselben Relief-Renderer ein 512×512-PNG und wird neben der `.thr` unter `/patterns/cached_images/<unterordner>/<name>.png` abgelegt (fehlende Ordner legt die Firmware beim Upload an). Musterliste, Playlist-Cover und Start-Blatt laden zuerst dieses Bild; fehlt es, wird die `.thr` geholt und lokal gezeichnet. Ein erneuter Upload invalidiert Punkte und Bild im Cache; die Live-Anzeige übernimmt die neue Fassung über eine Cache-Meldung. | `original-source/dune-weaver/modules/core/cache_manager.py` (`CACHE_DIR = <patterns>/cached_images`, Unterordner wie die Muster, 512×512), `original-source/dune-weaver-firmware/PORTING.md` (Vorschauen host-seitig vorrendern, nie auf dem ESP32), `original-source/dune-weaver-firmware/API.md` (Upload: Dateiname = Zielpfad), `original-source/dune-weaver-firmware/FluidNC/src/WebUI/WebServer.cpp` (`create_directories(fpath.parent_path())`) | Eigenentwicklung (Port des Ablageorts und der Bildgröße; PNG statt WebP, weil der Browser es ohne Zusatzbibliothek aus einer Canvas schreibt; Zeichnung mit `SF-016`, nicht mit Pillow) | `src/web/src/ui/previewImage.ts`, `src/web/src/pattern/thumbnails.ts`, `src/web/src/ui/PatternThumb.tsx`, `src/web/src/ui/PatternStudio.tsx`, `src/web/src/api/TableClient.ts` (`uploadBlob`/`fetchBlob`), `src/web/mock/firmwareMock.ts` | umgesetzt, getestet |
| ST-010 | Muster-Tab als Übersicht: Kachel „Musterstudio“ mit Live-Vorschau (öffnet das Studio als Blatt über die ganze Höhe) und Kachel „Playlists“ mit den vorhandenen Playlists (Cover, Start, Bearbeiten, Löschen); eigener Dialog zum Anlegen und Bearbeiten einer Playlist mit Namensfeld, der fertigen Playlist (Reihenfolge per Ziehen) und dem Muster-Raster zum Hinzufügen | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PlaylistView.svelte` (Playlist anlegen/starten/löschen), `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/PlayerModal.svelte` (Kachel-/Cover-Idee); die Bedienform selbst (Übersicht mit Kacheln, Blätter, Dialog) ist Konzept von Streaming-Apps und Eigenentwicklung | Eigenentwicklung (React; die Playlist bleibt eine `.txt` auf der SD-Karte, Format und Start wie in `DS-009`; Anlegen und Bearbeiten passieren im selben Dialog, das Verwalten bleibt in der Übersicht; deutsches UI, eine Akzentfarbe, Touch-Ziele) | `src/web/src/ui/PatternTab.tsx`, `src/web/src/ui/PlaylistPanel.tsx`, `src/web/src/ui/PlaylistDialog.tsx`, `src/web/src/styles.css` | umgesetzt |
| ST-015 | LED-Editor als kompakte Startansicht: aktuelle Effekt-/Palettenwahl mit animiertem Ring, eigenes Browse-Modal mit Effekt-/Palettenliste und **einer** animierten Vorschau, Aktionskarten „Während des Spiels"/„Im Leerlauf" und ein „i"-Bereich für Hooks und Kugel-Details (`direction`, `align`, `size`, `bg`, `fgbright`, `bgbright`). Die Hooks werden über `/sand_led?runeffect=…&idleeffect=…` live gesetzt und von `/sand_settings` mit dem wirksamen Wert gemeldet. | `original-source/dune-weaver/frontend/src/pages/LEDPage.tsx` („While Playing"/„When Idle" als Zustandshooks), `original-source/dune-weaver/frontend/src/pages/BrowsePage.tsx` (eigenes Vorschaumodal), `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte` (bestehender LED-Editor), `src/firmware/FluidNC/src/Leds.cpp`, `src/firmware/FluidNC/src/WebUI/WebServer.cpp`, `src/firmware/FluidNC/src/SandApi.cpp` (neue Live-Keys) | abgeleitet (React; Browse-Idee und Hook-Begriffe aus Dune Weaver, Live-API aus unserer Firmware; Eigenentwicklung: getrenntes Vorschaumodal, nur eine animierte Vorschau statt 39 paralleler Animationen, „i"-Blatt und Mock-Abbildung der Hooks) | `src/web/src/ui/LedEditor.tsx`, `src/web/src/ui/ledOptions.ts`, `src/web/src/styles.css`, `src/web/src/api/types.ts`, `src/web/mock/firmwareMock.ts`, `src/web/src/ui/__tests__/led.test.ts`, `src/firmware/FluidNC/src/Leds.cpp`, `src/firmware/FluidNC/src/Leds.h`, `src/firmware/FluidNC/src/WebUI/WebServer.cpp`, `src/firmware/FluidNC/src/SandApi.cpp` | umgesetzt, getestet |

---

## C7. Vorlage für neue Einträge

Beim Übernehmen/Portieren von Code diese Zeile kopieren und ausfüllen:

```
| DW-FW-0XX | <Kurzbeschreibung des Bausteins> | original-source/dune-weaver-firmware/<exakter/pfad/datei.ext> | übernommen / portiert / abgeleitet | <unsere Zieldatei> | <Status> |
```

Zusätzlich im Code:

```cpp
// Quelle: original-source/dune-weaver-firmware/<exakter/pfad/datei.ext>
// Übernommen: <was genau>
// Angepasst: <was wurde geändert>
```

Für Host-Referenzen (`DW-…`) gilt dieselbe Vorlage mit `original-source/dune-weaver/…` und Python-Kommentaren.

---

## C8. Lizenzhinweis

1. **Dune Weaver** (`original-source/dune-weaver`) ist dual lizenziert: **GPL-3.0** für Open-Source-/Privatnutzung und eine **kommerzielle Lizenz** für proprietäre Nutzung.
2. **Dune Weaver Firmware** (`original-source/dune-weaver-firmware`) ist ein Fork von **FluidNC v3.9.5** und steht damit unter **GPLv3**. Das gilt für den gesamten Firmware-Code inklusive der Sandtable-Erweiterungen (`ThetaRho`, `Playlist`, `Leds`, `SandApi`, `SandStatus`).
3. **Konsequenz:** Wer Code aus einem dieser Repositories übernimmt oder portiert, muss die GPL-Bedingungen einhalten — insbesondere Quellenangabe, Lizenzmitteilung und die Weitergabe abgeleiteter Werke unter GPL. Für unseren Eigenbau ist das unkritisch, solange wir nicht kommerziell/proprietär veröffentlichen.
4. **Arbeitskopie:** `src/firmware/` ist eine 1:1-Kopie des GPLv3-lizenzierten DW-FW-Repos. Eigene Änderungen daran (z. B. `AnalogControls`) stehen ebenfalls unter GPLv3. Für den privaten Eigenbau ist das unkritisch; bei einer Weitergabe/Veröffentlichung müssen Quellenangabe, Lizenztext und die übrigen GPL-Pflichten eingehalten werden. Eine kommerzielle/proprietäre Nutzung ist vorher gesondert zu klären.
5. **Marken/Herkunft:** „FluidNC“ und „Dune Weaver“ bleiben fremde Projekte; unsere Doku nennt sie als Quelle, nicht als Eigenentwicklung.

