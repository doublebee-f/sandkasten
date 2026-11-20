# Quellenverzeichnis

**Zweck:** Zentrales Verzeichnis aller übernommenen, portierten oder stark angelehnten Bausteine aus den Referenz-Repositories. Ergänzt die Pflichtangabe direkt im Quellcode (siehe [`../AGENTS.md`](../AGENTS.md), Abschnitt 3).

**Hinweis zur alten Nummerierung:** Die früheren Bezeichnungen *Teil A* (Systemarchitektur & Schnittstellen), *Teil B* (Spezifikation & offene Aufgaben) und *Teil C* (dieses Quellenverzeichnis) stammen aus dem aufgelösten `PROJEKT.md`. Die Verweise in den Tabellen beziehen sich weiter auf die alten Abschnittsnummern.

| Alte Bezeichnung | Heute |
|---|---|
| Teil A, Abschnitte 1–8 | [`architektur.md`](architektur.md) (gleiche Abschnittsnummern) |
| Teil B, Abschnitt 1 (Mechanik) | [`hardware.md`](hardware.md), Abschnitt 3 |
| Teil B, Abschnitt 2 (Elektronik) | [`hardware.md`](hardware.md), Abschnitte 1–2 und 4–8 |
| Teil B, Abschnitt 3 (Software) | [`software.md`](software.md) |
| Teil B, Abschnitt 4 (Sicherheit) | [`sicherheit.md`](sicherheit.md) |
| Teil B, Abschnitt 5 (Entscheidungen) | [`entscheidungen.md`](entscheidungen.md) |
| Teil C, Abschnitte C1–C7 | [`quellen.md`](quellen.md) (gleiche Abschnittsnummern) |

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
5. **Lizenz geklärt:** GPL-3.0 wird für die Firmware-Basis akzeptiert (Entscheidungsprotokoll Nr. 9); bei Weitergabe die Pflichten aus Abschnitt C8 beachten.

### Status-Legende

| Status | Bedeutung |
|---|---|
| **übernommen** | Code/Datei 1:1 oder nahezu unverändert kopiert |
| **portiert** | Logik übernommen, aber in unserer Sprache/Struktur neu geschrieben |
| **abgeleitet** | Konzept/Verhalten als Vorbild genutzt, kein Code kopiert |
| **Referenz** | Nur gelesen und dokumentiert (z. B. für Architekturentscheidungen) |

> **Aktueller Stand:** Mit `src/firmware/` liegt eine vollständige Arbeitskopie des DW-FW-Repos vor (DW-FW-021). Eigene Ergänzungen (DW-FW-022, DW-FW-023) sind als Eigenentwicklung bzw. Anpassung markiert. Mit `src/web/` existiert der Client; die drei daraus portierten Sandify-Bausteine stehen in **C6** (`SF-001`–`SF-003`), die sechs zusätzlich portierten generativen Sandify-Formen samt ihrer Hilfsbausteine und der Mini-Vorschau aus `.thr`-Dateien in **C6** (`SF-004`–`SF-014`, dazu das live mitlaufende Canvas-Sandbett `SF-015` und das gemeinsame Kugelfurchen-Relief `SF-016` aus `original-source/sand.html`), das übernommene Oberflächen-Design des eigenen Svelte-Prototyps in **C6b** (`DS-001`–`DS-010`), das portierte Musterstudio, der neu aufgebaute Playlist-Bereich, die LED-Vorschau und die LED-Browse-Oberfläche in **C6c** (`ST-001`–`ST-015`). Alle übrigen Einträge bleiben Referenz.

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
| DW-FW-012 | Board-Konfiguration **MKS-DLC32 V2.1** (ESP32, 4 MB): I2SO, SD-SPI, LEDs, Endschalter, Kinematik, Achsen, Makros | `original-source/dune-weaver-firmware/config_dwg_thetarho.yaml` | Konzept (Code-Vorbild) | `hardware.md`; `architektur.md`, Abschnitt 3; **Vorlage für `hardware/fluidnc/config.yaml`** | Referenz |
| DW-FW-013 | Board-Konfiguration **MKS DLC32 MAX V1.0** (ESP32-S3, 8 MB): direkte GPIOs, SD-SPI, LED `gpio.2`, Endschalter | `original-source/dune-weaver-firmware/config_dlc32max_thetarho.yaml` | Konzept (Code-Vorbild) | Teil A, Abschnitt 3; Teil B, Abschnitte 2.1–2.7; **Vergleichsreferenz** (nicht mehr Vorlage — unser Board ist der V2.1) | Referenz |
| DW-FW-014 | Build-Umgebungen `sandtable` / `sandtable_s3`, Partitionen (`min_littlefs.csv`, `sandtable_8MB.csv`), Flash-Budget | `original-source/dune-weaver-firmware/platformio.ini`, `.../min_littlefs.csv`, `.../sandtable_8MB.csv` | Konzept | Teil A, Abschnitt 3.1; Teil B, Abschnitt 2.1 | Referenz |

> **Eigene Erweiterung (implementiert, Hardware-Test ausstehend):** Die beiden Potis (LED-Helligkeit und Feedrate-Override; Eingänge siehe `config.yaml`) werden über die eigene `analog_controls:`-Sektion und `AnalogControls` in C++ per ADC gelesen — siehe **DW-FW-022** in Abschnitt C5.7. `user_inputs/analog*` bleibt davon unberührt (die Firmware liest diese weiterhin digital).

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
| DS-010 | LED-Editor: animierte Ring-Vorschau mit **Ein-/Ausschalter in der Ringmitte**, Effekt-Liste mit Vorschau je Effekt, Paletten-Liste mit Farbstreifen, Farbwahl nur für Effekte, die Farben benutzen, Helligkeit/Tempo und der zweite Regler mit der je Effekt geltenden Bedeutung | `original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte` (Ring-Vorschau, Effekt-/Palettenwahl, Live-Vorgabe ohne Flash-Schreiben; der Schalter in der Ringmitte stammt aus dem Dune-Original); Effekt- und Paletten-Bedeutung aus der eigenen Firmware (`src/firmware/FluidNC/src/Leds.h`, `firmware/COMMANDS.md`) | portiert (React; direkter Aufruf von `/sand_led`, Effekt-/Palettenliste aus der Firmware statt Backend; `power` gibt es nicht → `effect=off` wie in der Firmware-Doku; neu: die Vorschau animiert den Effekt wirklich, und der Editor zeigt nur die Regler und Farben, die der gewählte Effekt überhaupt auswertet) | `src/web/src/ui/LedEditor.tsx`, `src/web/src/ui/ledOptions.ts`, `src/web/src/ui/LedRing.tsx`, `src/web/src/ui/ledPreview.ts` | umgesetzt, getestet |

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
| ST-012 | LED-Effekt-Vorschau im Browser: 39 Effekte als kleine Ring-Vorschauen (Standbild) und als animierter Groß-Ring, Paletten-Farbtabellen der Firmware (16 Stützstellen), zweite Regler-Bedeutung je Effekt | `src/firmware/FluidNC/src/Leds.cpp` (Paletten-Tabellen `palOcean` … `palSunset`, Effekt-IDs), `firmware/COMMANDS.md` (Tabelle „Effect \| Speed \| Intensity") | Eigenentwicklung (die Rechnung ist eine Näherung: sie zeigt, "wie es aussieht", nicht pixelgenau die Firmware; die Palettenfarben und die Regler-Bedeutung sind übernommen) | `src/web/src/ui/ledPreview.ts`, `src/web/src/ui/LedRing.tsx`, `src/web/src/ui/__tests__/led.test.ts` | umgesetzt, getestet |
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

