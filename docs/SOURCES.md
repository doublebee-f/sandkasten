# Quellenverzeichnis (SOURCES.md)

**Zweck:** Zentrales Verzeichnis aller übernommenen, portierten oder stark angelehnten Bausteine aus den Referenz-Repositories. Ergänzt die Pflichtangabe direkt im Quellcode (siehe `AGENTS.md`, Abschnitt 3).

**Referenz-Repositories:**

| Kürzel | Repository | Pfad | Lizenz |
|---|---|---|---|
| DW | Dune Weaver | `original-source/dune-weaver/` | GPL-3.0 (Open Source) bzw. kommerzielle Lizenz |
| SF | Sandify | `original-source/sandify/` | siehe Repository |

---

## 1. Regeln (kurz)

1. Jede übernommene, portierte oder stark angelehnte Datei, Klasse oder Funktion wird **hier** eingetragen.
2. Zusätzlich steht im Code ein Kommentar mit **exaktem Originalpfad** und Repository-Name, z. B.:
   ```python
   # Quelle: original-source/dune-weaver/modules/core/pattern_manager.py
   ```
3. Der Eintrag nennt **was** übernommen wurde, **woher** es stammt und **wohin** es bei uns ging.
4. Änderungen am Original werden nicht vorgenommen (`original-source/` ist schreibgeschützt).
5. Bei Code-Übernahme ist die **Lizenzfrage vor der Implementierung** zu klären (GPL-3.0 kann Folgepflichten auslösen).

### Status-Legende

| Status | Bedeutung |
|---|---|
| **übernommen** | Code/Datei 1:1 oder nahezu unverändert kopiert |
| **portiert** | Logik übernommen, aber in unserer Sprache/Struktur neu geschrieben |
| **abgeleitet** | Konzept/Verhalten als Vorbild genutzt, kein Code kopiert |
| **Referenz** | Nur gelesen und dokumentiert (z. B. für Architekturentscheidungen) |

> **Aktueller Stand:** Es wurde noch **kein Code** in `src/` übernommen. Alle Einträge unten sind derzeit **Referenz** bzw. **abgeleitet** (Konzept-Dokumentation). Sobald Code entsteht, wird der Status auf „übernommen“ oder „portiert“ geändert und der Code-Kommentar ergänzt.

---

## 2. Dune Weaver — Architektur & Systemverständnis

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-001 | Systemaufteilung Host ↔ ESP32, Polar-Koordinaten (`theta`/`rho`), `.thr`-Dateiformat, Tischvarianten | `original-source/dune-weaver/README.md` | Dokumentation | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 1 und 2.3 | Referenz |
| DW-002 | Verbindungsaufbau (Serial/WebSocket), G-code-Versand, Warten auf `ok`, Statusabfrage | `original-source/dune-weaver/modules/connection/connection_manager.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.1 und 4 | Referenz |
| DW-003 | Alarm-Erkennung und Entsperren (`$X`), Homing-Ablauf, Soft-Reset (`$Bye`/Ctrl-X), Positionsabfrage | `original-source/dune-weaver/modules/connection/connection_manager.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 2.1, 2.3, 4, 5 | Referenz |
| DW-004 | Erkennung des Tischtyps anhand `steps_per_mm`, Zuordnung Getriebeübersetzung | `original-source/dune-weaver/modules/connection/connection_manager.py` (`get_machine_steps()`) | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.3 (Warnung für Eigenbau) | Referenz |
| DW-005 | FluidNC-Konfigurationszugriff (`$CD`, `$/path`, `$/path=value`), kuratierte Einstellungsliste | `original-source/dune-weaver/modules/connection/fluidnc_config.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.2 | Referenz |
| DW-006 | Polar→X/Y-Umrechnung, Korrekturterm für mechanische Kopplung, Motion-Thread, Pause/Stop, θ-Reset | `original-source/dune-weaver/modules/core/pattern_manager.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 1, 2.3, 4 | Referenz |
| DW-007 | Persistierte Maschinenparameter, Homing-Modus, LED-Einstellungen, `state.json`/`settings.json` | `original-source/dune-weaver/modules/core/state.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 2.2, 2.3 | Referenz |
| DW-008 | Musterverwaltung, Playlists, Ausführungslogik, Fortschrittsberechnung | `original-source/dune-weaver/modules/core/pattern_manager.py`, `modules/core/playlist_manager.py`, `modules/core/cache_manager.py` | Konzept | Spätere Software-Planung | Referenz |
| DW-009 | REST-Endpunkte, Status-WebSocket, Steuerbefehle (Start/Stopp/Homing/Jog) | `original-source/dune-weaver/main.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitte 2.1, 4 | Referenz |
| DW-010 | API-Vertrag zwischen Oberfläche und Backend | `original-source/dune-weaver/frontend/src/lib/apiClient.ts`, `original-source/dune-weaver/frontend/src/lib/types.ts` | Konzept | Spätere Software-Planung | Referenz |

---

## 3. Dune Weaver — Firmware & Hardware-Konfiguration

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-011 | Pin-Belegung, `steps_per_mm`, Max-Rate, Beschleunigung, Verfahrwege, Endschalter, Makro-Taster | `original-source/dune-weaver/firmware/dune_weaver/config.yaml` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.2, Anhang B | Referenz |
| DW-012 | Variante „Pro“ (abweichende Werte, STEP/DIR-Invertierung) | `original-source/dune-weaver/firmware/dune_weaver_pro/config.yaml` | Konzept | Datenblatt-Vorlage (Anhang A) | Referenz |
| DW-013 | Variante „Mini“ (Unipolar-Ansteuerung, keine Endschalter, Crash-Homing) | `original-source/dune-weaver/firmware/dune_weaver_mini/config.yaml` | Konzept | Datenblatt-Vorlage (Anhang A) | Referenz |
| DW-014 | Variante „Mini Pro“ inkl. 28BYJ-48-Variante | `original-source/dune-weaver/firmware/dune_weaver_mini_pro/config.yaml`, `.../config (28BYJ-48 variant).yaml` | Konzept | Datenblatt-Vorlage (Anhang A) | Referenz |
| DW-015 | Variante „Gold“ | `original-source/dune-weaver/firmware/dune_weaver_gold/config.yaml` | Konzept | Datenblatt-Vorlage (Anhang A) | Referenz |
| DW-016 | Kalibrierwerkzeug für Schritte pro Millimeter (ESP32 / TMC2209) | `original-source/dune-weaver/steps_calibration/steps_calibration_esp32.ino`, `.../steps_calibration_tmc2209.ino` | Konzept | Kalibrierprotokoll (Anhang A.4) | Referenz |

---

## 4. Dune Weaver — LEDs, Zusatzsysteme

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| DW-017 | LED-Abstraktion (einheitliche Schnittstelle für mehrere LED-Systeme) | `original-source/dune-weaver/modules/led/led_interface.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.2 | Referenz |
| DW-018 | LED-Steuerung über WLED (HTTP/JSON-API) | `original-source/dune-weaver/modules/led/led_controller.py` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.2 | Referenz |
| DW-019 | LED-Steuerung direkt per GPIO (WS2812/NeoPixel), Effekte, Paletten | `original-source/dune-weaver/modules/led/dw_led_controller.py`, `modules/led/dw_leds/` | Konzept | `docs/SYSTEM_ARCHITEKTUR.md` Abschnitt 2.2 | Referenz |
| DW-020 | Idle-Timeout für LEDs | `original-source/dune-weaver/modules/led/idle_timeout_manager.py` | Konzept | Spätere Software-Planung | Referenz |
| DW-021 | MQTT-Anbindung (Home Assistant) | `original-source/dune-weaver/modules/mqtt/` | Konzept | Optional, später | Referenz |
| DW-022 | WLAN-Einrichtung / Hotspot | `original-source/dune-weaver/modules/wifi/`, `original-source/dune-weaver/wifi/` | Konzept | Optional, später | Referenz |
| DW-023 | Touch-UI (Qt/QML) | `original-source/dune-weaver/dune-weaver-touch/` | Konzept | Optional, später | Referenz |

---

## 5. Sandify

| ID | Baustein | Originalpfad | Art | Verwendung bei uns | Status |
|---|---|---|---|---|---|
| SF-001 | *(noch keine Einträge — folgt bei der Muster-Generator-Planung)* | `original-source/sandify/` | – | – | – |

---

## 6. Vorlage für neue Einträge

Beim Übernehmen/Portieren von Code diese Zeile kopieren und ausfüllen:

```
| DW-0XX | <Kurzbeschreibung des Bausteins> | original-source/dune-weaver/<exakter/pfad/datei.ext> | übernommen / portiert / abgeleitet | <unsere Zieldatei> | <Status> |
```

Zusätzlich im Code:

```python
# Quelle: original-source/dune-weaver/<exakter/pfad/datei.ext>
# Übernommen: <was genau>
# Angepasst: <was wurde geändert>
```

---

## 7. Lizenzhinweis

Dune Weaver ist dual lizenziert: **GPL-3.0** für Open-Source-/Privatnutzung und eine **kommerzielle Lizenz** für proprietäre Nutzung. Das Kopieren von Code unter GPL-3.0 kann bedeuten, dass unser Projekt ebenfalls unter GPL-3.0 veröffentlicht werden muss.

**Konsequenz:** Solange die Lizenzfrage nicht geklärt ist, werden aus Dune Weaver nur **Konzepte und Abläufe** übernommen (Status „Referenz“/„abgeleitet“), kein Code. Diese Entscheidung ist in `docs/PLAN.md` zu dokumentieren.
