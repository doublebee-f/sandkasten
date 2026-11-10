# Quellenverzeichnis (SOURCES.md)

**Zweck:** Zentrales Verzeichnis aller übernommenen, portierten oder stark angelehnten Bausteine aus den Referenz-Repositories. Ergänzt die Pflichtangabe direkt im Quellcode (siehe `AGENTS.md`, Abschnitt 3).

**Referenz-Repositories:**

| Kürzel | Repository | Pfad | Lizenz |
|---|---|---|---|
| DW | Dune Weaver (Host: Python-Backend, React-SPA, WLED-Anbindung) | `original-source/dune-weaver/` | GPL-3.0 (Open Source) bzw. kommerzielle Lizenz |
| DW-FW | Dune Weaver Firmware (FluidNC-v3.9.5-Fork, Branch `thr-kinematics`) | `original-source/dune-weaver-firmware/` | **GPL-3.0** (erbt von FluidNC) |
| SF | Sandify (Muster-Generator) | `original-source/sandify/` | siehe Repository |

> **Architektur-Hinweis (Option A, Single-ESP32):** Maßgeblich für unser Projekt ist **DW-FW**. Die Firmware vereint Motorsteuerung, ThetaRho-Kinematik, SD-Playlists, HTTP-API und WS2812-LEDs auf einem ESP32. Die DW-Host-Einträge (Abschnitte 2–4) dokumentieren weiterhin das **Vergleichs- und Referenzverhalten** (z. B. `.thr`-Format, Playlist-Logik, Kalibrierung), sind aber **nicht mehr** als Host-Architektur für uns geplant.

---

## 1. Regeln (kurz)

1. Jede übernommene, portierte oder stark angelehnte Datei, Klasse oder Funktion wird **hier** eingetragen.
2. Zusätzlich steht im Code ein Kommentar mit **exaktem Originalpfad** und Repository-Name, z. B.:
   ```cpp
   // Quelle: original-source/dune-weaver-firmware/FluidNC/src/Kinematics/ThetaRho.cpp
   ```
3. Der Eintrag nennt **was** übernommen wurde, **woher** es stammt und **wohin** es bei uns ging.
4. Änderungen am Original werden nicht vorgenommen (`original-source/` ist schreibgeschützt).
5. Bei Code-Übernahme ist die **Lizenzfrage vor der Implementierung** zu klären (GPL-3.0 kann Folgepflichten auslösen, siehe Abschnitt 8).

### Status-Legende

| Status | Bedeutung |
|---|---|
| **übernommen** | Code/Datei 1:1 oder nahezu unverändert kopiert |
| **portiert** | Logik übernommen, aber in unserer Sprache/Struktur neu geschrieben |
| **abgeleitet** | Konzept/Verhalten als Vorbild genutzt, kein Code kopiert |
| **Referenz** | Nur gelesen und dokumentiert (z. B. für Architekturentscheidungen) |

> **Aktueller Stand:** Seit dem Start der Firmware-Programmierung liegt mit `src/firmware/` eine vollständige Arbeitskopie des DW-FW-Repos vor (DW-FW-021). Eigene Ergänzungen (DW-FW-022) sind als Eigenentwicklung markiert; alle übrigen Einträge bleiben Referenz.

---

## 2. Dune Weaver — Architektur & Systemverständnis

> Historische Host-Referenz. Für unser Zielbild (Single-ESP32) liefert sie das **Verhalten**, das die Firmware nachbildet — nicht mehr die geplante Architektur.

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-001 | Systemaufteilung Host ↔ ESP32, Polar-Koordinaten (`theta`/`rho`), `.thr`-Dateiformat, Tischvarianten | `original-source/dune-weaver/README.md` | Dokumentation | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 1 und 4 | Referenz |
| DW-002 | Verbindungsaufbau (Serial/WebSocket), G-code-Versand, Warten auf `ok`, Statusabfrage | `original-source/dune-weaver/modules/connection/connection_manager.py` | Konzept | Vergleich mit dem HTTP-Weg der Firmware (`DW-FW-003`) | Referenz |
| DW-003 | Alarm-Erkennung und Entsperren (`$X`), Homing-Ablauf, Soft-Reset (`$Bye`/Ctrl-X), Positionsabfrage | `original-source/dune-weaver/modules/connection/connection_manager.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 3.6, 5, 6 | Referenz |
| DW-004 | Erkennung des Tischtyps anhand `steps_per_mm`, Zuordnung Getriebeübersetzung | `original-source/dune-weaver/modules/connection/connection_manager.py` (`get_machine_steps()`) | Konzept | **entfällt** in der Firmware — ersetzt durch explizite `kinematics`-Werte (`DW-FW-005`) | Referenz |
| DW-005 | FluidNC-Konfigurationszugriff (`$CD`, `$/path`, `$/path=value`), kuratierte Einstellungsliste | `original-source/dune-weaver/modules/connection/fluidnc_config.py` | Konzept | Konfigurationsweg der Firmware | Referenz |
| DW-006 | Polar→X/Y-Umrechnung, Korrekturterm für mechanische Kopplung, Motion-Thread, Pause/Stop, θ-Reset | `original-source/dune-weaver/modules/core/pattern_manager.py` | Konzept | Vorbild für `ThetaRho` (`DW-FW-005`) | Referenz |
| DW-007 | Persistierte Maschinenparameter, Homing-Modus, LED-Einstellungen | `original-source/dune-weaver/modules/core/state.py` | Konzept | Vorbild für NVS-Einstellungen der Firmware | Referenz |
| DW-008 | Musterverwaltung, Playlists, Ausführungslogik, Fortschrittsberechnung | `original-source/dune-weaver/modules/core/pattern_manager.py`, `modules/core/playlist_manager.py`, `modules/core/cache_manager.py` | Konzept | Vorbild für `Playlist` (`DW-FW-007`) | Referenz |
| DW-009 | REST-Endpunkte, Status-WebSocket, Steuerbefehle (Start/Stopp/Homing/Jog) | `original-source/dune-weaver/main.py` | Konzept | Vergleich mit `/sand_*` (`DW-FW-003`) | Referenz |
| DW-010 | API-Vertrag zwischen Oberfläche und Backend | `original-source/dune-weaver/frontend/src/lib/apiClient.ts`, `original-source/dune-weaver/frontend/src/lib/types.ts` | Konzept | Client-Planung | Referenz |

---

## 3. Dune Weaver — Firmware & Hardware-Konfiguration (Host-Ära)

> Diese `config.yaml`-Varianten gehören zum alten Host-Modell. Die **aktuellen** Board-Konfigurationen stehen in Abschnitt 5 (`DW-FW-012`/`DW-FW-013`).

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-011 | Pin-Belegung, `steps_per_mm`, Max-Rate, Beschleunigung, Verfahrwege, Endschalter, Makro-Taster | `original-source/dune-weaver/firmware/dune_weaver/config.yaml` | Konzept | Datenblatt-Vorlage (Anhang A/B) | Referenz |
| DW-012 | Variante „Pro“ (abweichende Werte, STEP/DIR-Invertierung) | `original-source/dune-weaver/firmware/dune_weaver_pro/config.yaml` | Konzept | Datenblatt-Vorlage (Anhang A) | Referenz |
| DW-013 | Variante „Mini“ (Unipolar-Ansteuerung, keine Endschalter, Crash-Homing) | `original-source/dune-weaver/firmware/dune_weaver_mini/config.yaml` | Konzept | Homing-Vergleich (Anhang A.3) | Referenz |
| DW-014 | Variante „Mini Pro“ inkl. 28BYJ-48-Variante | `original-source/dune-weaver/firmware/dune_weaver_mini_pro/config.yaml`, `.../config (28BYJ-48 variant).yaml` | Konzept | Datenblatt-Vorlage (Anhang A) | Referenz |
| DW-015 | Variante „Gold“ | `original-source/dune-weaver/firmware/dune_weaver_gold/config.yaml` | Konzept | Datenblatt-Vorlage (Anhang A) | Referenz |
| DW-016 | Kalibrierwerkzeug für Schritte pro Millimeter (ESP32 / TMC2209) | `original-source/dune-weaver/steps_calibration/steps_calibration_esp32.ino`, `.../steps_calibration_tmc2209.ino` | Konzept | Kalibrierprotokoll (Anhang A.4) | Referenz |

---

## 4. Dune Weaver — LEDs, Zusatzsysteme (Host-Ära)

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

## 5. Dune Weaver Firmware — Single-ESP32-Referenz (maßgeblich)

> **Repo:** `original-source/dune-weaver-firmware` · **Basis:** FluidNC v3.9.5, Branch `thr-kinematics` · **Lizenz:** GPLv3.
> Diese Einträge sind die Grundlage unseres Zielbilds: ein ESP32 für Motion, Kinematik, Playlists, LEDs und HTTP-API.

### 5.1 Dokumentation & Zielbild

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-001 | Single-ESP32-Zielbild: ein MKS-DLC32 als komplettes Gehirn, kein Pi, kein WLED | `original-source/dune-weaver-firmware/README.md` | Dokumentation | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 1 und 7 | Referenz |
| DW-FW-002 | Portierungsmatrix Host → Firmware, Flash-Budget, Feature-Stand | `original-source/dune-weaver-firmware/PORTING.md` | Dokumentation | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 1.2, 3.1 | Referenz |
| DW-FW-003 | HTTP-Vertrag, `/sand_*`-Routen, `$Sand/Status`-Schema, Upload/OTA, Lastschutz | `original-source/dune-weaver-firmware/API.md` | Dokumentation | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 2.2–2.6, 5.6, 6.1 | Referenz |
| DW-FW-004 | Copy-paste-Befehlsreferenz (Lesen, Starten, LEDs, Playlists, Dateien) | `original-source/dune-weaver-firmware/COMMANDS.md` | Dokumentation | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.2 | Referenz |
| DW-FW-020 | Hardware-/Betriebs-Gotchas: Pin-Konflikte, Flash-vs-ISR, RMT-Kanäle, Board-Unterschiede | `original-source/dune-weaver-firmware/CLAUDE.md`, `original-source/dune-weaver-firmware/POLLING.md` | Dokumentation | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 3, 6; `docs/SPEZIFIKATION_TODO.md` 2.1 | Referenz |

### 5.2 Motion, Kinematik & Muster

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-005 | ThetaRho-Kinematik: `theta_mm_per_rev`, `rho_mm`, `gear_ratio`, `invert_coupling`, Kopplung | `original-source/dune-weaver-firmware/FluidNC/src/Kinematics/ThetaRho.h`, `.../ThetaRho.cpp` | Konzept (Code-Vorbild) | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 4; `docs/SPEZIFIKATION_TODO.md` 1.2 | Referenz |
| DW-FW-006 | `.thr`-Übersetzer: `theta rho` → `G90G1X…Y…F…`, Preamble-Skip, Revolutions-Normalisierung | `original-source/dune-weaver-firmware/FluidNC/src/Kinematics/ThrTranslator.h`, `.../ThrTranslator.cpp` | Konzept (Code-Vorbild) | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 4.1 | Referenz |
| DW-FW-007 | Playlist-Runner: SD-Playlists, Shuffle, Pausen, Clear-Muster, Autostart, Fehlerzähler | `original-source/dune-weaver-firmware/FluidNC/src/Playlist.h`, `.../Playlist.cpp`, `.../PlaylistParse.h`, `.../PlaylistParse.cpp` | Konzept (Code-Vorbild) | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 5.4 | Referenz |
| DW-FW-015 | Job-/Dateifortschritt und Dateioperationen (`progress`, `elapsed`, Löschen/Umbenennen) | `original-source/dune-weaver-firmware/FluidNC/src/InputFile.cpp`, `.../FileCommands.cpp` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 2.3, 5.2 | Referenz |

### 5.3 LEDs

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-008 | LED-Engine: WS2812/SK6812 über RMT, `data_pin`, `num_leds` (1–300), `color_order`, `frame_ms`, Effekte/Paletten, Run-/Idle-Hooks, Auto-White | `original-source/dune-weaver-firmware/FluidNC/src/Leds.h`, `.../Leds.cpp`, `.../LedHook.h`, `.../LedWhite.h` | Konzept (Code-Vorbild) | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 3.5, 5.5; `docs/SPEZIFIKATION_TODO.md` 2.5 | Referenz |

### 5.4 API, Status & WLAN

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-009 | Status-Snapshot als JSON (`state`, `theta`, `rho`, `feed`, `progress`, `playlist`, `led`, `heap`, `sd_ok`, `fw`, `mcu`) | `original-source/dune-weaver-firmware/FluidNC/src/SandApi.h`, `.../SandApi.cpp`, `.../SandStatus.h`, `.../SandStatus.cpp` | Konzept (Code-Vorbild) | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.3 | Referenz |
| DW-FW-010 | HTTP-Server: `/command`, `/sand_*`, `/upload`, `/sd/…`, `/updatefw`; WebSocket im Sandtable-Build deaktiviert | `original-source/dune-weaver-firmware/FluidNC/src/WebUI/WebServer.cpp` | Konzept (Code-Vorbild) | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 2.1, 2.2 | Referenz |
| DW-FW-011 | WLAN-Einrichtung: STA→AP-Fallback, Captive Portal, Standalone-AP, Reconnect-Strategie | `original-source/dune-weaver-firmware/FluidNC/src/WebUI/WifiConfig.h`, `.../WifiConfig.cpp`, `.../CaptiveDns.h`, `.../CaptiveDns.cpp`, `.../WifiPortalPage.h` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.5 | Referenz |
| DW-FW-017 | mDNS-Discovery (`_http._tcp`, TXT `model`/`api`/`mac`) und deren Lastgrenzen | `original-source/dune-weaver-firmware/FluidNC/src/WebUI/Mdns.cpp` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 2.1, 2.4 | Referenz |
| DW-FW-016 | Quiet Hours („Still Sands“) und Zeitbasis (NTP, Zeitzone, Persistenz) | `original-source/dune-weaver-firmware/FluidNC/src/QuietHours.h`, `.../QuietHours.cpp`, `.../TimeKeeper.h`, `.../TimeKeeper.cpp` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 5.5 | Referenz |

### 5.5 Hardware-Konfiguration & Build

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-012 | Board-Konfiguration **MKS-DLC32 V2.1** (ESP32, 4 MB): I2SO, SD-SPI, LED `gpio.18`, Endschalter, Kinematik, Achsen, Makros | `original-source/dune-weaver-firmware/config_dwg_thetarho.yaml` | Konzept (Code-Vorbild) | `hardware/README.md`; `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 3; `docs/SPEZIFIKATION_TODO.md` 2.1–2.7; **Vorlage für `hardware/fluidnc/config.yaml`** | Referenz |
| DW-FW-013 | Board-Konfiguration **MKS DLC32 MAX V1.0** (ESP32-S3, 8 MB): direkte GPIOs, SD-SPI, LED `gpio.2`, Endschalter | `original-source/dune-weaver-firmware/config_dlc32max_thetarho.yaml` | Konzept (Code-Vorbild) | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 3; `docs/SPEZIFIKATION_TODO.md` 2.1–2.7; **Vergleichsreferenz** (nicht mehr Vorlage — unser Board ist der V2.1) | Referenz |
| DW-FW-014 | Build-Umgebungen `sandtable` / `sandtable_s3`, Partitionen (`min_littlefs.csv`, `sandtable_8MB.csv`), Flash-Budget | `original-source/dune-weaver-firmware/platformio.ini`, `.../min_littlefs.csv`, `.../sandtable_8MB.csv` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 3.1; `docs/SPEZIFIKATION_TODO.md` 2.1 | Referenz |

> **Eigene Erweiterung (implementiert, Test ausstehend):** Die Potis an `gpio.32` (LED-Helligkeit) und `gpio.33` (Feedrate-Override) werden jetzt über die eigene `analog_controls:`-Sektion und `AnalogControls` in C++ per ADC gelesen — siehe **DW-FW-022** in Abschnitt 5.7. `user_inputs/analog*` bleibt davon unberührt (die Firmware liest diese weiterhin digital).

### 5.6 Test, Release & OTA

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-018 | Hardware-in-the-Loop-, Soak- und Fixture-Tests (Verhalten über lange Läufe) | `original-source/dune-weaver-firmware/hil/`, `.../soak/`, `.../fixture_tests/` | Konzept | Abnahme-/Testkonzept (Abschnitt 4) | Referenz |
| DW-FW-019 | Release-Bau und OTA-Images (`esp32-firmware.bin` / `esp32s3-firmware.bin`), Update-Endpunkt | `original-source/dune-weaver-firmware/build-dw-release.py`, `.../build-release.py`, `.../releases/`, `.../FluidNC/src/WebUI/OTA.cpp` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 5.6 | Referenz |

### 5.7 Unsere Firmware-Arbeitskopie & eigene Erweiterungen

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-FW-021 | Arbeitskopie der Dune-Weaver-Firmware (FluidNC-v3.9.5-Fork) als Basis für eigene Firmware-Änderungen; `original-source/` bleibt unverändert | `original-source/dune-weaver-firmware/` (kompletter Baum, 907 Dateien) | übernommen (1:1 kopiert) | `src/firmware/` | übernommen |
| DW-FW-022 | ADC-Auswertung der beiden Bedienpotis: `analog_controls:`-Sektion, Mittelwertbildung, Deadband, eigener FreeRTOS-Task; LED-Helligkeit über `Leds::setPotBrightness()`, Feedrate direkt über `sys.f_override` (geklemmt auf `FeedOverride::Min/Max`) | Eigenentwicklung; Vorbilder: `original-source/dune-weaver-firmware/FluidNC/src/Machine/UserInputs.cpp`, `.../src/Config.h`, `.../src/Leds.cpp`, `.../src/Planner.cpp` | abgeleitet / Eigenentwicklung | `src/firmware/FluidNC/src/Machine/AnalogControls.h`, `.../AnalogControls.cpp`; Änderungen in `.../Machine/MachineConfig.h/.cpp`, `.../Main.cpp`, `.../Leds.h/.cpp`, `.../SandApi.cpp`; Testkonfiguration `hardware/fluidnc/config_dev_esp32.yaml` | abgeleitet (Build + Flash ok, `/sand_status` meldet effektive Helligkeit; Potis noch nicht verdrahtet) |
| DW-FW-023 | Build-Fix: `git-version.py` bricht nicht mehr ab, wenn das umgebende Git-Repo keinen `remote.origin.url` besitzt (Fallback ` (noRemote)`); betrifft nur die Versionsanzeige, nicht die Firmware-Funktion | `original-source/dune-weaver-firmware/git-version.py` | angepasst (kleine Änderung) | `src/firmware/git-version.py` | angepasst |

---

## 6. Sandify

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| SF-001 | *(noch keine Einträge — folgt bei der Muster-Generator-Planung)* | `original-source/sandify/` | – | – | – |

---

## 7. Vorlage für neue Einträge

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

## 8. Lizenzhinweis

1. **Dune Weaver** (`original-source/dune-weaver`) ist dual lizenziert: **GPL-3.0** für Open-Source-/Privatnutzung und eine **kommerzielle Lizenz** für proprietäre Nutzung.
2. **Dune Weaver Firmware** (`original-source/dune-weaver-firmware`) ist ein Fork von **FluidNC v3.9.5** und steht damit unter **GPLv3**. Das gilt für den gesamten Firmware-Code inklusive der Sandtable-Erweiterungen (`ThetaRho`, `Playlist`, `Leds`, `SandApi`, `SandStatus`).
3. **Konsequenz:** Wer Code aus einem dieser Repositories übernimmt oder portiert, muss die GPL-Bedingungen einhalten — insbesondere Quellenangabe, Lizenzmitteilung und die Weitergabe abgeleiteter Werke unter GPL. Für unseren Eigenbau ist das unkritisch, solange wir nicht kommerziell/proprietär veröffentlichen.
4. **Arbeitskopie:** `src/firmware/` ist eine 1:1-Kopie des GPLv3-lizenzierten DW-FW-Repos. Eigene Änderungen daran (z. B. `AnalogControls`) stehen ebenfalls unter GPLv3. Für den privaten Eigenbau ist das unkritisch; bei einer Weitergabe/Veröffentlichung müssen Quellenangabe, Lizenztext und die übrigen GPL-Pflichten eingehalten werden. Eine kommerzielle/proprietäre Nutzung ist vorher gesondert zu klären.
5. **Marken/Herkunft:** „FluidNC“ und „Dune Weaver“ bleiben fremde Projekte; unsere Doku nennt sie als Quelle, nicht als Eigenentwicklung.
