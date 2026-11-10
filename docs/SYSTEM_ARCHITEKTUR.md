# Systemarchitektur & Schnittstellen

**Projekt:** DIY Kinetischer Sandtisch
**Status:** Architektur festgelegt (Option A: Single-ESP32) — Detailwerte offen
**Zweck:** Technisches Nachschlagewerk **und** Meeting-Unterlage. Oben die Kurzfassung mit Diagrammen, darunter die Details für Mechanik, Elektronik und Software.
**Grundlage:** `original-source/dune-weaver` (Host-Konzept) und `original-source/dune-weaver-firmware` (FluidNC-Fork für genau diese Single-ESP32-Architektur).
**Offene Werte / Aufgaben:** siehe [`SPEZIFIKATION_TODO.md`](./SPEZIFIKATION_TODO.md)
**Quellennachweis:** siehe [`SOURCES.md`](./SOURCES.md)

> **Belegpflicht:** Alle hier beschriebenen Abläufe sind aus den beiden Referenz-Repositories abgeleitet. Beim späteren Übernehmen von Code gilt `AGENTS.md`: exakter Originalpfad im Code-Kommentar **und** Eintrag in `docs/SOURCES.md`.

---

## Auf einen Blick (für das Team-Meeting)

**Ein Satz:** Der Nutzer bedient unsere **eigene Web-App im Browser**, die App schickt per WLAN einen HTTP-Befehl an **einen einzigen ESP32**, und dieser ESP32 rechnet das Muster selbst in Motor-Schritte um, liest die Playlist von der SD-Karte und steuert zusätzlich die LEDs.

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
6. **Potis:** Poti 1 = **LED-Helligkeit**, Poti 2 = **Feedrate-Override** (ADC-Erweiterung implementiert).

### Die Entscheidungen, die noch offen sind

1. **Homing:** Sensor/Endschalter oder Crash gegen den Anschlag?
2. **Not-Aus:** Beschaltung und Wirkung.
3. **API-Passwort** und **GPLv3-Freigabe**.
4. **SD-Kartengröße / FAT32** (kurz im Meeting bestätigen).

> Diese und alle weiteren Werte werden in [`SPEZIFIKATION_TODO.md`](./SPEZIFIKATION_TODO.md) eingetragen. Die verbindliche Hardware-Übersicht steht in [`hardware/README.md`](../hardware/README.md).

---

## Inhaltsverzeichnis

1. [Systemüberblick](#1-systemüberblick)
2. [Schnittstelle S1: Client ⇄ ESP32](#2-schnittstelle-s1-client--esp32-httpjson)
3. [Schnittstelle S2: ESP32 ⇄ Hardware](#3-schnittstelle-s2-esp32--hardware)
4. [Firmware ⇄ Mechanik (ThetaRho)](#4-firmware--mechanik-thetarho)
5. [Ablauf im Detail](#5-ablauf-im-detail)
6. [Fehlerfälle & Sicherheit](#6-fehlerfälle--sicherheit)
7. [Architektur-Entscheidungen](#7-architektur-entscheidungen)
8. [Begriffe kurz erklärt](#8-begriffe-kurz-erklärt)
- [Anhang A: Datenblatt-Vorlage](#anhang-a-datenblatt-vorlage-mechanik--firmware)
- [Anhang B: Pinout-Vorlage](#anhang-b-pinout-vorlage-elektronik--firmware)
- [Anhang C: Projekt-Landkarte](#anhang-c-projekt-landkarte)
- [Anhang D: Quellen-Beleg](#anhang-d-quellen-beleg)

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
| `GET /sand_tivme` | Uhrzeit; `?epoch=` / `?tz=` zum Setzen |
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
| `GET /sand_feed?mm=…` / `?pct=…` / `?d=up\|down\|reset` | Geschwindigkeit |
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

1. Stack der **eigenen Web-App** (Framework, Build, Hosting) — der Client-Typ ist festgelegt.
2. Polling-Intervall und Backoff-Regeln in der App.
3. Passwort ja/nein, und wie es verteilt wird.
4. Umgang mit mehreren Bedienern („wer steuert gerade?“ ist App-Aufgabe).

---

## 3. Schnittstelle S2: ESP32 ⇄ Hardware

Die Firmware-Konfiguration ist die **Übersetzungsstelle** zwischen Schaltplan und Software. Jeder Pin im Schaltplan muss dort mit Funktion, Pegel und ggf. Pull-Widerstand stehen.

### 3.1 Board-Varianten und unser Aufbau

> **Unser Tisch nutzt den MKS-DLC32 V2.1.** Die V2.1-Referenz `DW-FW-012` ist die Vorlage; der MKS DLC32 MAX (`DW-FW-013`) bleibt Vergleichsreferenz. Die verbindliche Pin-Liste steht in [`hardware/README.md`](../hardware/README.md) und [`hardware/fluidnc/config.yaml`](../hardware/fluidnc/config.yaml).

| Merkmal | MKS-DLC32 V2.1 (Referenz) | MKS DLC32 MAX V1.0 (Alternative) | **Unser Aufbau (V2.1)** |
|---|---|---|---|
| MCU | ESP32 (WROOM) | ESP32-S3 | ESP32 (WROOM) |
| Flash | **4 MB** (2 × 1,92 MB OTA + 192 KB littlefs) | **8 MB** | **4 MB** (Image ~80 % voll) |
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

**Firmware-Budget:** Das ESP32-Image ist zu ca. **80 %** gefüllt. 4 MB sind das Minimum — unser V2.1 liegt genau dort. Updates und neue Features müssen das Flash-Budget im Auge behalten.

### 3.2 Wichtige FluidNC-Konfigurationsschlüssel

| Bereich | Schlüssel | Bedeutung |
|---|---|---|
| Board | `board` | **nur Anzeige-Label** (wird beim Boot geloggt); Pins stehen ausschließlich explizit in der Config |
| Kinematik | `kinematics: ThetaRho:` mit `theta_mm_per_rev`, `rho_mm`, `gear_ratio`, `invert_coupling`, `default_feed_mm_per_min` | Polar-Mathematik |
| Achsen | `axes/x|y/steps_per_mm`, `max_rate_mm_per_min`, `acceleration_mm_per_sec2`, `max_travel_mm`, `soft_limits` | Dynamik und Grenzen |
| Motoren | `axes/.../motor0/stepstick/step_pin`, `direction_pin`, `disable_pin` | STEP/DIR/ENABLE |
| I2SO | `i2so/bck_pin`, `data_pin`, `ws_pin` | nur DLC32 V2.1 |
| SD | `spi/miso_pin`, `mosi_pin`, `sck_pin`; `sdcard/cs_pin`, `card_detect_pin`, `frequency_hz` | SD-Karte |
| LEDs | `leds/data_pin`, `num_leds`, `color_order`, `frame_ms` | WS2812/SK6812 |
| Playlist | `playlist/folder`, `clear_from_in`, `clear_from_out`, `clear_sideway` | Clear-Muster |
| Zeit | `time/ntp`, `server`, `tz` | Quiet Hours |
| Makros | `macros/startup_line0: $Sand/Home`, `after_homing` | Auto-Homing |

### 3.3 Pin-Referenz in Kurzform

**MKS-DLC32 V2.1**

| Signal | Pin |
|---|---|
| I2SO BCK / DATA / WS | `gpio.16` / `gpio.21` / `gpio.17` |
| X STEP / DIR | `i2so.1` / `i2so.2` |
| Y STEP / DIR | `i2so.5` / `i2so.6:low` |
| Enable (shared) | `i2so.0` |
| Endschalter X / Y | `gpio.36:low` / `gpio.35:low` |
| SD MISO / MOSI / SCK / CS | `gpio.12` / `gpio.13` / `gpio.14` / `gpio.15` |
| LED-Daten | `gpio.18` |
| Makro-Taster | `gpio.33:pu:low` → bei uns **Poti 2** (`macro0_pin: NO_PIN`) |

**MKS DLC32 MAX (ESP32-S3)**

| Signal | Pin |
|---|---|
| X STEP / DIR | `gpio.16` / `gpio.15:low` |
| Y STEP / DIR | `gpio.7` / `gpio.6` |
| Enable (shared) | `gpio.8` |
| Endschalter X / Y | `gpio.39:low` / `gpio.40:low` |
| SD MISO / MOSI / SCK / CS | `gpio.12` / `gpio.14` / `gpio.13` / `gpio.21` |
| LED-Daten | `gpio.2` (Laser-TTL) |

> **Falle:** Auf dem MAX sind `gpio.39/40/41` geteilte Endschalter-/Probe-/Door-Netze mit Eingangskonditionierung. Sie sehen wie freie GPIOs aus, taugen aber **nicht** als LED-Datenleitung — der Streifen bleibt dunkel.

**Unser Tisch (MKS-DLC32 V2.1, `hardware/fluidnc/config.yaml`)**

| Signal | Pin | Status |
|---|---|---|
| I2SO BCK / DATA / WS | `gpio.16` / `gpio.21` / `gpio.17` | fest (V2.1) |
| X STEP / DIR (theta) | `i2so.1` / `i2so.2` | fest |
| Y STEP / DIR (rho) | `i2so.5` / `i2so.6:low` | fest |
| Enable (shared, active low) | `i2so.0` | fest (ohne `:low`) |
| Endschalter X / Y | `gpio.36:low` / `gpio.35:low` | ⚠️ vorläufig, Homing offen |
| SD MISO / MOSI / SCK / CS | `gpio.12` / `gpio.13` / `gpio.14` / `gpio.15` | fest (integrierter Slot) |
| LED-Daten | `gpio.18` | fest (RMT-Kanal 6) |
| Poti 1 / Poti 2 | `gpio.32` / `gpio.33` | ADC-Code implementiert, Hardware-Test ausstehend |

### 3.4 SD-Karte

- **Integrierter microSD-Slot** des MKS-DLC32 V2.1.
- **SPI-Anbindung** `gpio.12/13/14/15`, 8 MHz, `card_detect_pin: NO_PIN` (beim MAX würde ein Card-Detect fälschlich „nicht gefunden“ melden).
- Dateisystem **FAT32**; die Referenzbibliothek belegt ~580 MB (Muster + Thumbnails) → Karte großzügig wählen.
- Ablage: `/patterns/*.thr`, `/playlists/*.txt`, Clear-Muster im Root, `/patterns/index.json` als Katalog.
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

### 3.8 Was für S2 bereits festliegt — und was noch offen ist

**Festgelegt:**

1. **Board:** MKS-DLC32 V2.1 (4 MB), I2SO, integrierter microSD-Slot.
2. **Treiber:** TMC2209 Standalone, Microstepping per Jumper, kein UART.
3. **SD-Pins:** `gpio.12/13/14/15`, `NO_PIN` Card-Detect, 8 MHz, FAT32.
4. **LEDs:** SEZO WS2812B ECO, 60 LEDs, 5 V, GRB, `gpio.18`.
5. **Potis:** `gpio.32` (Helligkeit) / `gpio.33` (Feedrate-Override), ADC-Erweiterung implementiert.

**Noch offen:**

1. **Homing-Verfahren** (Sensor/Endschalter vs. Crash) und damit Endschalter-Typ/-Beschaltung.
2. **Not-Aus** (Beschaltung, Ort, Wirkung).
3. **TMC2209-Strom** (Vref/Sense) und Microstepping-Stufe.
4. **SD-Kartengröße** und FAT32-Bestätigung.
5. **Poti-Beschaltung** (Pull-Ups/Treiberstufe auf `gpio.32`/`gpio.33` prüfen).

### 3.9 Firmware-Build & Testkonfiguration

**Arbeitskopie:** `src/firmware/` (DW-FW-021). Gebaut wird mit der PlatformIO-Umgebung **`sandtable`**; PlatformIO liegt nicht im PATH:

```powershell
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run -e sandtable
```

**Stand:** Der Build läuft sauber durch (`SUCCESS`, ca. 3 min). RAM ca. 24 %, Flash ca. 86 % (4-MB-Board mit `min_littlefs.csv`). Ergebnis: `src/firmware/.pio/build/sandtable/firmware.bin`. Auf dem Test-ESP32 (COM3) geflasht: Config lädt fehlerfrei, `/sand_status` antwortet, beide Potis werden initialisiert. Die ADC-Eingänge sind aktuell offen (keine Potis verdrahtet) und liefern deshalb streuende Werte.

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
6. Wert in `hardware/fluidnc/config.yaml` **und** im Datenblatt (Anhang A) dokumentieren.

> **Vorteil der neuen Architektur:** Die alte Host-Software erkannte den Tischtyp an `steps_per_mm`-Fingerabdrücken und leitete daraus die Übersetzung ab. Das ist hier **weggefallen** — die Firmware nutzt ausschließlich die explizit konfigurierten Werte. Für unseren Eigenbau ist das genau richtig.

### 4.5 Was wir für die Mechanik festlegen müssen

1. `theta_mm_per_rev` (mm Motorweg pro Armumdrehung).
2. `rho_mm` (mm Motorweg für den vollen Radialhub).
3. `gear_ratio` und `invert_coupling`.
4. `steps_per_mm` X/Y (gemessen, nicht nur gerechnet).
5. Verfahrwege in mm, max. Speed, Beschleunigung.
6. Homing-Richtung, Homing-Geschwindigkeit, Pull-Off.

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
| 6 | **Potis** | Poti 1 = **LED-Helligkeit**, Poti 2 = **Feedrate-Override** |

### 7.3 Offen (Team-Entscheidungen)

| # | Thema | Optionen |
|---|---|---|
| 1 | **Homing** | Sensor/Endschalter vs. Crash gegen Anschlag |
| 2 | **Not-Aus** | Beschaltung, Ort, Wirkung |
| 3 | **API-Passwort** | `$Sand/Password` setzen oder offen lassen |
| 4 | **Lizenz / GPLv3** | Nur Konzepte vs. GPL-3.0 akzeptieren vs. kommerzielle Lizenz prüfen |
| 5 | **SD-Kartengröße** | 8/16/32 GB, FAT32 bestätigen |
| 6 | **Poti-ADC** | C++-Erweiterung umgesetzt (`AnalogControls`, `analog_controls:`); Build + Flash auf Test-ESP32 ok, Potis noch nicht verdrahtet |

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
| **Homing** | Referenzfahrt zum Nullpunkt |
| **Pull-Off** | Rückzug vom Endschalter nach dem Homing |
| **Quiet Hours** | Zeitfenster, in denen der Tisch pausiert („Still Sands“) |
| **Heap** | freier Arbeitsspeicher; `heap_largest` zeigt die größte zusammenhängende Lücke |

---

## Anhang A: Datenblatt-Vorlage (Mechanik ⇄ Firmware)

Diese Tabellen füllen wir gemeinsam aus. Sie sind die Grundlage für `hardware/fluidnc/config.yaml`.

### A.1 Mechanische Grundwerte

| Größe | Symbol | Wert | Einheit | Verantwortlich | Status |
|---|---|---|---|---|---|
| Tischdurchmesser (Sandfläche) | – | | mm | Mechanik | offen |
| Max. Radius der Kugel | – | | mm | Mechanik | offen |
| Schrittwinkel Motor X (theta) | – | | ° | Elektronik | offen |
| Schrittwinkel Motor Y (rho) | – | | ° | Elektronik | offen |
| Microstepping X | – | | – | Elektronik | offen |
| Microstepping Y | – | | – | Elektronik | offen |
| Getriebeübersetzung X | `gear_ratio` | | – | Mechanik | offen |
| Weg pro Armumdrehung | `theta_mm_per_rev` | | mm/U | Mechanik | offen |
| Radialhub (voller Weg) | `rho_mm` | | mm | Mechanik | offen |
| Kopplung invertieren? | `invert_coupling` | | ja/nein | Mechanik | offen |
| **`steps_per_mm` X** | – | | steps/mm | Mechanik + Software | offen |
| **`steps_per_mm` Y** | – | | steps/mm | Mechanik + Software | offen |

### A.2 Grenzwerte & Dynamik

| Größe | Symbol | Wert | Einheit | Verantwortlich | Status |
|---|---|---|---|---|---|
| Max. Verfahrweg X | `max_travel_mm` | | mm | Mechanik | offen |
| Max. Verfahrweg Y | `max_travel_mm` | | mm | Mechanik | offen |
| Max. Geschwindigkeit X | `max_rate_mm_per_min` | | mm/min | Mechanik + Elektronik | offen |
| Max. Geschwindigkeit Y | `max_rate_mm_per_min` | | mm/min | Mechanik + Elektronik | offen |
| Beschleunigung X | `acceleration_mm_per_sec2` | | mm/s² | Mechanik | offen |
| Beschleunigung Y | `acceleration_mm_per_sec2` | | mm/s² | Mechanik | offen |
| Standard-Feed | `default_feed_mm_per_min` | | mm/min | Mechanik + Software | offen |
| Zulässige Dauerbelastung Motor | – | | A | Elektronik | offen |

### A.3 Homing & Referenz

| Größe | Wert | Einheit | Verantwortlich | Status |
|---|---|---|---|---|
| Homing-Verfahren (Sensor / Crash) | | – | Mechanik + Elektronik | offen |
| Homing-Richtung X | | +/− | Mechanik | offen |
| Homing-Richtung Y | | +/− | Mechanik | offen |
| Homing-Geschwindigkeit X | | mm/min | Mechanik | offen |
| Homing-Geschwindigkeit Y | | mm/min | Mechanik | offen |
| Pull-Off-Weg | | mm | Mechanik | offen |
| Sensor-Offset theta | | ° | Mechanik | offen |
| Auto-Home beim Boot? | | ja/nein | Mechanik + Software | offen |

### A.4 Kalibrierprotokoll

| Datum | Achse | Soll-Weg (mm) | Ist-Weg (mm) | Korrekturfaktor | Neuer `steps_per_mm` | Wer |
|---|---|---|---|---|---|---|
| | X | | | | | |
| | Y | | | | | |

---

## Anhang B: Pinout-Vorlage (Elektronik ⇄ Firmware)

Diese Tabellen werden zum verbindlichen Datenblatt für `hardware/schematics/` und `hardware/fluidnc/config.yaml`. **Beide Dateien müssen dieselben Werte enthalten.**

### B.1 Controller & Board

| Feld | Wert | Anmerkung |
|---|---|---|
| Board-Typ (FluidNC `board`) | **MKS-DLC32 V2.1** | I2SO, integrierter microSD-Slot |
| MCU | **ESP32 (WROOM)** | |
| Flash-Größe | **4 MB** | Minimum; Image ~80 % voll |
| PSRAM | **nein** | |
| USB-Serial-Chip | **CH340** (beim ersten Anschluss prüfen) | |
| Firmware-Build-Env | **`sandtable`** | |
| Firmware-Version | **v3.9.5, Branch `thr-kinematics`** | noch zu bestätigen |
| Logikpegel | 3,3 V | |
| Stromversorgung Logik | | V / A |
| Stromversorgung Motoren | | V / A |
| Not-Aus | **offen** | Wo greift er ein? |
| Gemeinsame Masse | | ja / nein |

### B.2 Motoren & Treiber

| Achse | Funktion | Treibertyp | STEP-Pin | DIR-Pin | ENABLE-Pin | Invertiert? | Max. Strom | Microstepping |
|---|---|---|---|---|---|---|---|---|
| X | Rotation (theta) | TMC2209 Standalone | `i2so.1` | `i2so.2` | `i2so.0` (shared) | nein | offen | Jumper |
| Y | Radial (rho) | TMC2209 Standalone | `i2so.5` | `i2so.6:low` | `i2so.0` (shared) | ja (DIR) | offen | Jumper |

### B.3 SD-Karte (SPI)

| Signal | DLC32 V2.1 | DLC32 MAX | Anmerkung |
|---|---|---|---|
| MISO | `gpio.12` | `gpio.12` | |
| MOSI | `gpio.13` | `gpio.14` | |
| SCK | `gpio.14` | `gpio.13` | |
| CS | `gpio.15` | `gpio.21` | |
| Card-Detect | `NO_PIN` | `NO_PIN` | **nicht** anschließen |
| Frequenz | 8 MHz | 8 MHz | |
| Kartengröße / Typ | **offen** | – | **FAT32** bestätigen |

### B.4 Endschalter & Sensoren

| Achse | Funktion | Pin | Schaltertyp (NO/NC) | Aktiver Pegel | Pull-Up/Down | Montageort | Kabelbruch → ausgelöst? |
|---|---|---|---|---|---|---|---|
| X | Limit negativ | `gpio.36:low` | offen | `:low` | boardseitig prüfen | offen | offen |
| X | Limit positiv | `NO_PIN` | – | – | – | – | – |
| Y | Limit negativ | `gpio.35:low` | offen | `:low` | boardseitig prüfen | offen | offen |
| Y | Limit positiv | `NO_PIN` | – | – | – | – | – |
| – | Not-Aus / E-Stop | **offen** | | | | | |

### B.5 LEDs (am selben ESP32)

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

### B.6 Weitere Signale

| Signal | Pin | Funktion | Anmerkung |
|---|---|---|---|
| Bedientaster 0 | `NO_PIN` | kein Taster vorgesehen | `gpio.33` ist Poti 2 |
| I2SO BCK / DATA / WS | `gpio.16` / `gpio.21` / `gpio.17` | STEP/DIR/Enable | Pflicht auf V2.1 |
| UART TX / RX (TMC2209) | **entfällt** | kein UART im Standalone-Betrieb | `gpio.18` ist LED-Datenpin |
| Poti 1 / Poti 2 | `gpio.32` / `gpio.33` | LED-Helligkeit / Feedrate-Override | ADC-Erweiterung implementiert |

### B.7 Abgleich Schaltplan ↔ `config.yaml`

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

## Anhang C: Projekt-Landkarte

| Ordner/Datei | Inhalt |
|---|---|
| `docs/SYSTEM_ARCHITEKTUR.md` | Dieses Dokument (Architektur + Meeting-Kurzfassung) |
| `docs/SPEZIFIKATION_TODO.md` | Ausfüllbare Abstimmungs- und Aufgabenliste |
| `docs/SOURCES.md` | Zentrales Quellenverzeichnis (Belegpflicht) |
| `docs/PLAN.md` | Architektur- und Planungsentscheidungen (noch anzulegen) |
| `hardware/README.md` | Verbindliche Hardware-Übersicht (Board, Pinbelegung, LEDs, SD, Potis, offene Punkte) |
| `hardware/schematics/` | Schaltpläne (folgen) |
| `hardware/fluidnc/config.yaml` | FluidNC-Konfiguration unseres Tisches |
| `src/` | Unser eigener Quellcode (noch leer) |
| `original-source/dune-weaver/` | Host-Referenz (nur lesen) |
| `original-source/dune-weaver-firmware/` | Single-ESP32-Firmware-Referenz (nur lesen) |
| `original-source/sandify/` | Muster-Generator-Referenz (nur lesen) |

---

## Anhang D: Quellen-Beleg

Die vollständige Liste steht in [`SOURCES.md`](./SOURCES.md). Hauptquellen dieses Dokuments:

| Baustein | Originalpfad |
|---|---|
| Single-ESP32-Zielbild | `original-source/dune-weaver-firmware/README.md` |
| Portierung Host → Firmware | `original-source/dune-weaver-firmware/PORTING.md` |
| HTTP-Vertrag & Status-Schema | `original-source/dune-weaver-firmware/API.md` |
| Befehls-/Routen-Übersicht | `original-source/dune-weaver-firmware/COMMANDS.md` |
| Polar-Kinematik | `original-source/dune-weaver-firmware/FluidNC/src/Kinematics/ThetaRho.{h,cpp}` |
| `.thr`-Parser | `original-source/dune-weaver-firmware/FluidNC/src/Kinematics/ThrTranslator.{h,cpp}` |
| Playlist-Runner | `original-source/dune-weaver-firmware/FluidNC/src/Playlist.{h,cpp}` |
| LED-Engine | `original-source/dune-weaver-firmware/FluidNC/src/Leds.{h,cpp}` |
| API/Status-Code | `original-source/dune-weaver-firmware/FluidNC/src/SandApi.{h,cpp}`, `SandStatus.{h,cpp}` |
| HTTP-Server | `original-source/dune-weaver-firmware/FluidNC/src/WebUI/WebServer.cpp` |
| WLAN-Portal | `original-source/dune-weaver-firmware/FluidNC/src/WebUI/WifiConfig.*` |
| Board-Konfiguration V2.1 | `original-source/dune-weaver-firmware/config_dwg_thetarho.yaml` |
| Board-Konfiguration S3 | `original-source/dune-weaver-firmware/config_dlc32max_thetarho.yaml` |
| Build/Flash-Partitionen | `original-source/dune-weaver-firmware/platformio.ini` |
| Host-Konzept (Vergleich) | `original-source/dune-weaver/README.md` |
| Host-Verbindungslogik (historisch) | `original-source/dune-weaver/modules/connection/connection_manager.py` |
| Host-Polar-Mathematik (historisch) | `original-source/dune-weaver/modules/core/pattern_manager.py` |
