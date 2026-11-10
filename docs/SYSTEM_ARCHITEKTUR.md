# Systemarchitektur & Schnittstellen

**Projekt:** DIY Kinetischer Sandtisch
**Status:** Entwurf / Planungsphase
**Zweck:** Technisches Nachschlagewerk für das Projektteam. Zeigt, welche Ebene welche Aufgabe hat, welche Informationen an den Übergängen ausgetauscht werden und welche Werte dafür verbindlich festgelegt werden müssen.
**Grundlage:** Analyse von `original-source/dune-weaver` (Dune Weaver) und der FluidNC-Konfigurationen.
**Kurzfassung für das Team-Meeting:** siehe [`TEAM_HANDOUT.md`](./TEAM_HANDOUT.md)
**Quellennachweis:** siehe [`SOURCES.md`](./SOURCES.md)

> **Hinweis zur Quellenangabe:** Alle hier beschriebenen Abläufe sind aus `original-source/dune-weaver` abgeleitet. Beim späteren Übernehmen von Code gilt die Belegpflicht aus `AGENTS.md`: exakter Originalpfad im Code-Kommentar **und** Eintrag in `docs/SOURCES.md`.

---

## Inhaltsverzeichnis

1. [Das System in drei Ebenen](#1-das-system-in-drei-ebenen-meta-überblick)
2. [Die kritischen Schnittstellen](#2-die-kritischen-schnittstellen-was-wir-gemeinsam-abstimmen-müssen)
3. [Schnittstellen-Vertrag (Checkliste)](#3-schnittstellen-vertrag-checkliste-für-unser-team)
4. [Typischer Ablauf (Sequenz)](#4-typischer-ablauf-sequenz)
5. [Fehlerfälle & Sicherheit](#5-fehlerfälle--sicherheit)
6. [Offene Architektur-Entscheidungen](#6-offene-architektur-entscheidungen)
7. [Begriffe kurz erklärt](#7-begriffe-kurz-erklärt)
8. [Anhang A: Datenblatt-Vorlage (Mechanik ↔ Software)](#anhang-a-datenblatt-vorlage-mechanik--software)
9. [Anhang B: Pinout-Vorlage (Elektronik ↔ Firmware)](#anhang-b-pinout-vorlage-elektronik--firmware)
10. [Anhang C: Projekt-Landkarte](#anhang-c-projekt-landkarte)
11. [Anhang D: Quellen-Beleg](#anhang-d-quellen-beleg)

---

## 1. Das System in drei Ebenen (Meta-Überblick)

Unser Tisch besteht aus drei Ebenen. Jede Ebene hat **eine klare Aufgabe** und spricht mit der Nachbarebene über eine **wohldefinierte Schnittstelle**.

```
        NUTZER
          │  tippt / wählt Muster
          ▼
┌───────────────────────────────────────────────┐
│ EBENE 1 — Bedienung & Muster-Logik            │
│  - Oberfläche (Browser / Touchscreen / App)   │
│  - Musterbibliothek, Playlists, Vorschau      │
│  - Rechnet Muster (θ/ρ) in Maschinenbefehle   │
│    (X/Y in mm) um                             │
└───────────────────────────────────────────────┘
          │  Schnittstelle S1: G-code + Status
          │  (USB-Serial oder WLAN)
          ▼
┌───────────────────────────────────────────────┐
│ EBENE 2 — Bewegungs-Steuerung                 │
│  ESP32 mit FluidNC-Firmware                   │
│  - nimmt G-code an ("fahre nach X/Y")         │
│  - erzeugt Schritt-/Richtungssignale          │
│  - liest Endschalter, meldet Status/Fehler    │
│  - führt Referenzfahrt (Homing) aus           │
└───────────────────────────────────────────────┘
          │  Schnittstelle S2: elektrische Signale
          │  STEP / DIR / ENABLE / Endschalter / LED
          ▼
┌───────────────────────────────────────────────┐
│ EBENE 3 — Physische Hardware                  │
│  Motortreiber → Schrittmotoren → Mechanik     │
│  Endschalter, LED-Streifen, Sandfläche,       │
│  Magnet/Kugel, Riemen, Getriebe               │
└───────────────────────────────────────────────┘
```

### Ebene 1 — Bedienung & Muster-Logik (Software)

Hier passiert alles „Denkerische“: Muster auswählen oder erzeugen, Playlists verwalten, Vorschau anzeigen, Fortschritt darstellen.

**Wichtig:** In Dune Weaver rechnet bereits diese Ebene die Muster in Bewegung um. Der Mustergenerator liefert normalisierte **Polar-Koordinaten** `theta` (Winkel in rad) und `rho` (Abstand von der Mitte, 0…1). Die Software übersetzt sie in absolute **X/Y-Millimeter** und schickt diese als G-code an die Elektronik.

> Quelle: `original-source/dune-weaver/modules/core/pattern_manager.py` → `MotionControlThread._move_polar_sync()`; `original-source/dune-weaver/README.md` (Abschnitt „Polar coordinates“).

Dune Weaver trennt diese Ebene intern noch einmal in **Web-Oberfläche** (Browser/PWA/Touchscreen) und **Backend** (Python auf einem Raspberry Pi). Das Backend ist der Teil, der tatsächlich mit dem ESP32 spricht.

### Ebene 2 — Bewegungs-Steuerung (ESP32 + FluidNC)

Der ESP32 ist der „Muskel-Dirigent“. Er versteht **G-code** und macht daraus präzise Schrittimpulse. Er weiß nichts über Sandmuster, Polar-Koordinaten oder Playlists — er bekommt nur „fahre nach X/Y mit Geschwindigkeit F“ und meldet zurück, ob er angekommen ist, ob ein Endschalter ausgelöst hat oder ob ein Fehler vorliegt.

FluidNC ist dabei die Firmware, die auf dem ESP32 läuft und das GRBL-kompatible Protokoll spricht.

### Ebene 3 — Physische Hardware

Motortreiber verstärken die schwachen Logiksignale des ESP32 zu Motorströmen. Die Schrittmotoren bewegen über Riemen/Getriebe den Magneten (radial, `rho`) und den Arm (rotierend, `theta`). Endschalter oder Sensoren liefern der Firmware die Referenzposition. LEDs sind eine **eigene, lose gekoppelte Baugruppe** (siehe 2.2 und 6).

### Ein Durchlauf in einem Satz

Nutzer wählt Muster → Software liest `theta/rho`-Datei → rechnet in X/Y-mm um → sendet `G1 X… Y… F…` → FluidNC erzeugt STEP/DIR-Signale → Treiber und Mechanik bewegen die Kugel → Firmware meldet `ok` / Status „Idle“ → Software zeigt Fortschritt.

---

## 2. Die kritischen Schnittstellen (was wir gemeinsam abstimmen müssen)

Für jede Schnittstelle gilt: **Einheit, Vorzeichen, Wertebereich, Fehlerverhalten und Verantwortlichkeit** müssen schriftlich festgelegt sein. Sonst entstehen Fehler, die keine Disziplin allein finden kann.

### 2.1 SOFTWARE ⇄ ELEKTRONIK (S1)

**Frage:** Wie redet die App mit dem ESP32, und was genau wird übertragen?

#### Transportweg (zu entscheiden, siehe Abschnitt 6)

Dune Weaver nutzt **USB-Serial** zwischen Raspberry Pi und ESP32 (115200 Baud). Alternativ ist im Code bereits ein **WebSocket**-Transport vorhanden (`ws://fluidnc.local:81`), also WLAN.

> Quelle: `original-source/dune-weaver/modules/connection/connection_manager.py` → `SerialConnection`, `WebSocketConnection`, `connect_device()`.

Beide Wege transportieren **denselben G-code/GRBL-Text**. Für uns bedeutet das: Die Entscheidung „Kabel oder WLAN“ ändert nur den Transport, nicht das Protokoll.

#### Befehls- und Antwortfluss (das eigentliche Protokoll)

Die Software ist **Master**: Sie sendet einen Befehl, wartet auf Antwort, sendet den nächsten. Es wird nicht „auf Vorrat“ gestreamt.

| Richtung | Nachricht | Bedeutung |
|---|---|---|
| App → ESP32 | `G1 X123.45 Y6.78 F100` | Fahre **absolut** nach X/Y (mm) mit Vorschub F (mm/min) |
| App → ESP32 | `$J=G91 G21 Y-22 F400` | Relative Jog-Bewegung (wird für Crash-Homing genutzt) |
| App → ESP32 | `?` | Statusabfrage |
| App → ESP32 | `$H` | Referenzfahrt starten (Sensor-Homing) |
| App → ESP32 | `$X` | Alarm entsperren |
| App → ESP32 | `$Bye` | Soft-Reset (setzt Positionszähler auf 0) |
| App → ESP32 | `!` / `~` / `Ctrl-X` | Feed Hold / Weiter / Reset |
| App → ESP32 | `$I` | Firmware-Typ und Version abfragen |
| App → ESP32 | `$/axes/x/steps_per_mm`, `$CD`, `$$` | Konfiguration lesen |
| App → ESP32 | `$/axes/...=wert` | Konfiguration schreiben |
| ESP32 → App | `ok` | Befehl angenommen/ausgeführt |
| ESP32 → App | `error:N` | G-code-Fehler (Code N) |
| ESP32 → App | `ALARM:…` | Maschine im Alarmzustand |
| ESP32 → App | `<Idle\|MPos:x,y,z\|…>` | Statusbericht inkl. Position |
| ESP32 → App | `[MSG:Homed:X]`, `[MSG:Homed:Y]` | Homing-Quittung je Achse |

> Quellen: `connection_manager.py` (`send_grbl_coordinates()`, `home()`, `check_and_unlock_alarm()`, `perform_soft_reset_sync()`, `get_machine_position()`); `modules/connection/fluidnc_config.py` (`read_setting()`, `write_setting()`, `send_command()`); `modules/core/pattern_manager.py` (`_send_grbl_coordinates_sync()`).

#### Was wir dazu verbindlich festlegen müssen

1. **Transport:** USB-Serial (wie Dune Weaver) oder WLAN-WebSocket — oder beides mit definiertem Vorrang.
2. **Wer rechnet Polar → X/Y?** Bei Dune Weaver die Software. FluidNC sieht nur Millimeter.
3. **Bedeutung von `ok`:** Laut GRBL-Protokoll heißt `ok` „Befehl akzeptiert“, **nicht zwingend** „Bewegung fertig“. Dune Weaver wartet auf `ok` **und** prüft zusätzlich den Status `Idle`. Diese Semantik müssen wir für unsere Doku eindeutig definieren, sonst entstehen Timing-Fehler.
4. **Timeout & Retry:** Dune Weaver nutzt 2–10 s Antwort-Timeout, bis zu 120 s Wartezeit auf Bewegungsende, 3–10 Wiederholungen bei Zeitüberschreitung/Serienfehlern.
5. **Verbindungsaufbau:** Beim Start wird `$I` gesendet (Firmware-Erkennung), dann `?` (Alarm prüfen), ggf. `$X`, dann ggf. Homing.
6. **Fehlerverhalten:** Bei `error`/`ALARM`/Verbindungsabbruch stoppt die Software das Muster (`stop_requested`) und meldet es der Oberfläche.

#### Robustheits-Erkenntnisse aus Dune Weaver (direkt übernehmen)

- Vor jedem Befehl Eingangspuffer leeren (`reset_input_buffer`), sonst vermischen sich Antworten.
- Auf Echo-Zeilen achten: FluidNC kann den gesendeten Befehl zurückspiegeln (`G1 …`) — nicht als Fehler werten.
- Nach Timeout **nicht blind wiederholen**, sondern erst `?` fragen: Ist die Maschine `Idle` (Befehl kam an), `Run` (weiter warten) oder `Alarm` (Eingriff)?
- Position regelmäßig abfragen und in `state.json` persistieren, damit nach Neustart kein unnötiges Homing nötig ist.

### 2.2 ELEKTRONIK ⇄ FIRMWARE (FluidNC) (S2)

**Frage:** Welche Pins und elektrischen Signale muss die `config.yaml` kennen?

Die Firmware-Konfiguration ist die **Übersetzungsstelle** zwischen Schaltplan und Software. Jeder Pin im Schaltplan muss dort mit Funktion, Pegel und ggf. Pull-Widerstand stehen.

#### Was in der Konfiguration stehen muss

| Kategorie | Konfigurationsschlüssel (FluidNC) | Was die Elektronik liefern muss |
|---|---|---|
| Board | `board` | Exakter Boardtyp (z. B. `MKS-DLC32 V2.1`, `ESP32`) |
| Schrittmotor X (θ) | `axes/x/motor0/stepstick/step_pin`, `direction_pin` | STEP- und DIR-Leitung, Logikpegel 3,3 V, ggf. Invertierung `:low` |
| Schrittmotor Y (ρ) | `axes/y/motor0/stepstick/step_pin`, `direction_pin` | dito |
| Treiberfreigabe | `axes/shared_stepper_disable_pin` | gemeinsame ENABLE-Leitung (aktiv low) |
| Unipolar-Variante | `motor0/unipolar/phase0..3_pin`, `half_step` | 4 Phasenleitungen (z. B. 28BYJ-48) |
| Endschalter | `limit_neg_pin`, `limit_pos_pin`, `pulloff_mm` | Schaltertyp NO/NC, Anschlussart, Pull-Up/Down, aktiver Pegel (`:pu`, `:pd`, `:low`) |
| Homing | `homing/cycle`, `positive_direction`, `mpos_mm`, `feed_mm_per_min`, `seek_mm_per_min`, `settle_ms`, `seek_scaler`, `feed_scaler` | Wo liegt der Nullpunkt, in welche Richtung fährt die Achse, wie schnell |
| Verfahrweg | `max_travel_mm`, `soft_limits` | Mechanisch zulässiger Weg; Software-Grenzen ja/nein |
| Dynamik | `max_rate_mm_per_min`, `acceleration_mm_per_sec2` | Was Mechanik/Motor verkraften |
| I2S-Expander (DLC32) | `i2so/bck_pin`, `data_pin`, `ws_pin` | STEP/DIR liegen nicht direkt am ESP32, sondern am Schieberegister |
| Bedientaster | `control/macro0_pin`, `macros/macro0` | Taster + gewünschte Aktion (bei Dune Weaver: `G90` = Absolutmodus) |
| UART (z. B. TMC2209) | `uart1/txd_pin`, `rxd_pin`, `baud` | UART-Leitungen, Adressen, Baudrate |
| LED | **nicht** in FluidNC | Adressierbare LEDs (WS2812) kann FluidNC nicht ansteuern — eigene Lösung nötig |

> Quellen: `original-source/dune-weaver/firmware/dune_weaver/config.yaml`, `.../dune_weaver_pro/config.yaml`, `.../dune_weaver_mini/config.yaml`, `.../dune_weaver_gold/config.yaml`; `modules/connection/fluidnc_config.py` (`CURATED_SETTINGS`).

#### Beispielhafte Pin-Belegung (Dune Weaver, **nicht unsere**)

- X: `step = i2so.1`, `dir = i2so.2:low`, Endschalter `gpio.36`, `pulloff_mm = 2`
- Y: `step = i2so.5`, `dir = i2so.6`, Endschalter `gpio.35`
- gemeinsame Freigabe: `i2so.0`
- Taster: `gpio.33:pu:low` → Makro `G90`

Diese Tabelle ist unser Vorbild für das **Pinout-Datenblatt** in `hardware/schematics/` (Vorlage in Anhang B).

#### Elektrische Signale, die wir dokumentieren müssen

- **STEP/DIR:** 3,3-V-Logik, Pulsdauer (Dune Weaver: 4 µs bzw. 10 µs bei RMT), Richtungs-Setup-Zeit 1 µs.
- **Endschalter-Logik:** Ist der Schalter im Normalzustand offen (NO) oder geschlossen (NC)? NC ist aus Sicherheitsgründen zu bevorzugen (Drahtbruch = ausgelöst). Der aktive Pegel muss in FluidNC (`:low`/`:high`, `:pu`/`:pd`) und im Schaltplan **identisch** dokumentiert sein.
- **Versorgung:** Motor- vs. Logikspannung, gemeinsame Masse, Not-Aus, Stromaufnahme pro Treiber.
- **LED:** Datenleitung, Anzahl LEDs, Farbordnung (RGB/GRB/RGBW), Versorgung und Pegelwandler (3,3 V → 5 V Datensignal).

#### LED-Steuerung — bewusst getrennte Schnittstelle

Dune Weaver steuert LEDs **nicht** über FluidNC, sondern über:

- **WLED** per HTTP/JSON im WLAN (`http://<ip>/json/state`), oder
- **direkt am Raspberry Pi** per GPIO (WS2812/NeoPixel).

> Quellen: `modules/led/led_controller.py` (WLED-HTTP-API), `modules/led/dw_led_controller.py` (GPIO), `modules/led/led_interface.py` (Abstraktion).

**Konsequenz für uns:** Wenn der ESP32 FluidNC fährt, kann er nicht gleichzeitig WLED fahren. Wir brauchen eine Entscheidung: zweiter ESP32 für LEDs, WLED auf separater Hardware, oder LED-Ansteuerung durch das Backend/den Pi. Das ist eine Elektronik-Software-Schnittstelle, die früh geklärt werden muss.

### 2.3 FIRMWARE ⇄ MECHANIK (S3)

**Frage:** Welche mechanischen Grenzwerte und Übersetzungen muss die Software/Firmware kennen?

Die Mechanik liefert **Zahlen**, die nirgends „von selbst“ entstehen. Sie müssen gemessen, kalibriert und dokumentiert werden.

#### Pflicht-Datenblatt (Beispielwerte aus Dune Weaver)

| Größe | Wofür | Einheit | Beispiel Dune Weaver | Verantwortlich |
|---|---|---|---|---|
| Schrittwinkel Motor | Grundlage Schritte/Umdrehung | ° | 1,8° (200 Vollschritte) | Elektronik/Mechanik |
| Microstepping | Schritte pro Umdrehung | – | 1/16 … 1/32 | Elektronik |
| **`steps_per_mm` X (θ)** | Wie viele Schritte = 1 mm X-Verfahrweg | steps/mm | 320 | Mechanik + Software |
| **`steps_per_mm` Y (ρ)** | dito für Y | steps/mm | 287 | Mechanik + Software |
| **Getriebeübersetzung** | Umdrehungen Motor : Umdrehung Arm | – | 10 (Mini/Gold: 6,25) | Mechanik |
| **Skalierungsfaktor X/Y** | Polar→X/Y-Umrechnung | – | X = 2, Y = 5 (Mini Y = 3,7) | Software + Mechanik |
| **Max. Verfahrweg X** | Grenze der Linearbewegung | mm | 325 | Mechanik |
| **Max. Verfahrweg Y** | Grenze der Radialbewegung | mm | 22 | Mechanik |
| **Max. Geschwindigkeit** | `max_rate_mm_per_min` | mm/min | 500 (Mini 200) | Mechanik + Elektronik |
| **Beschleunigung** | `acceleration_mm_per_sec2` | mm/s² | 10 | Mechanik |
| **Homing-Richtung** | `positive_direction` | bool | negativ (zum Nullschalter) | Mechanik |
| **Homing-Geschwindigkeit** | `feed`/`seek_mm_per_min` | mm/min | 400 (Mini 100) | Mechanik |
| **Crash-Homing-Weg** | Wie weit ohne Sensor gefahren wird | mm | −22 (Mini −30) | Mechanik |
| **Pull-Off** | Abstand nach Schaltertreffer | mm | 2 | Mechanik |
| **Nullpunkt/Referenzwinkel** | θ-Offset nach Homing | ° | 0 (Compass-Addon) | Mechanik |

> Quellen: `firmware/dune_weaver/config.yaml` und Varianten; `modules/core/pattern_manager.py` (`_move_polar_sync()`, `home()`); `modules/connection/connection_manager.py` (`home()`, `get_machine_steps()`); `steps_calibration/steps_calibration_esp32.ino` (Kalibrierwerkzeug).

**Diese Tabelle ist nur ein Vorbild.** Unsere eigenen Werte gehören in die ausfüllbare Vorlage in Anhang A.

#### Die wichtigste mechanische Erkenntnis: normalisierte Polar-Koordinaten

Ein Muster wird **nicht** in Millimetern gespeichert, sondern als `theta` (rad) und `rho` (0…1). Erst die Software rechnet auf die konkrete Tischgröße um. Dadurch passt **dasselbe Muster** auf Mini und Pro.

Die Umrechnung in Dune Weaver (qualitativ):

```
Δtheta = theta_neu − theta_alt
Δrho   = rho_neu  − rho_alt
x_neu  = x_alt + Δtheta · 100 / (2π · x_skalierung)
y_neu  = y_alt + Δrho  · 100 / y_skalierung  (+ Korrekturterm)
```

Der **Korrekturterm** gleicht die mechanische Kopplung zwischen Rotation und Radialachse aus. Er hängt von `steps_per_mm`, Getriebe und Skalierungsfaktoren ab — also von genau den Zahlen im Datenblatt oben.

> Quelle: `original-source/dune-weaver/modules/core/pattern_manager.py` → `_move_polar_sync()` (Berechnung `offset`).

**Für uns heißt das:** Diese Formel ist nur so gut wie unsere Kalibrierung. Wir brauchen ein definiertes Verfahren: bekannter Testkreis → Ist-Position messen → `steps_per_mm` und Skalierung nachziehen. Dune Weaver liefert dafür ein eigenes Kalibrier-Sketch (`steps_calibration/`).

#### Kalibrierung von `steps_per_mm`

```
steps_per_mm = (Schritte pro Motorumdrehung · Mikroschritte · Getriebeübersetzung)
               / (Umfang bzw. Weg pro Umdrehung)
```

Weil Riemenscheiben-Durchmesser, Riemendehnung und Fertigungstoleranzen eingehen, muss der **theoretische Wert praktisch nachgemessen** werden.

Vorgehen (Vorschlag, im Team abzustimmen):

1. Achse über einen definierten Weg verfahren (z. B. 100 mm).
2. Ist-Weg mit Messschieber/Maßband messen.
3. Korrekturfaktor = Soll-Weg / Ist-Weg.
4. `steps_per_mm` mit dem Korrekturfaktor multiplizieren.
5. Vorgang wiederholen, bis der Fehler klein genug ist.
6. Wert in `hardware/fluidnc/config.yaml` und im Datenblatt (Anhang A) dokumentieren.

#### Zwei Homing-Strategien (mechanisch zu entscheiden)

1. **Crash-Homing (Modus 0):** Achse fährt definiert gegen einen mechanischen Anschlag (−22 mm), Position wird auf 0 gesetzt. Kein Sensor nötig, aber materialschonend auslegen!
2. **Sensor-Homing (Modus 1):** `$H` fährt auf Endschalter, zieht `pulloff_mm` zurück und nullt. Braucht sauber montierte, reproduzierbare Schalter.

> Quelle: `connection_manager.py` → `home()`; `state.py` → `homing` (0 = Crash, 1 = Sensor).

#### Wichtige Warnung für unseren Eigenbau

Dune Weaver **erkennt den Tischtyp an den `steps_per_mm`-Werten** (z. B. 320/287 = „dune_weaver“) und setzt daraus die Getriebeübersetzung (10 bzw. 6,25). Für unsere eigenen Werte greift diese Erkennung **nicht**. Wir müssen diese Logik erweitern oder durch eine explizite Konfiguration ersetzen — sonst rechnet die Software mit falscher Übersetzung.

> Quelle: `connection_manager.py` → `get_machine_steps()` (Tabelle der erkannten Tischtypen, `gear_ratio`).

Ebenso: In den Dune-Weaver-Configs sind `soft_limits: false` und `hard_limits: false`. Es gibt also **keine** Software-Schutzgrenze. Für unseren Tisch müssen wir ein Sicherheitskonzept festlegen (Soft-Limits, Not-Aus, Strombegrenzung).

---

## 3. Schnittstellen-Vertrag (Checkliste für unser Team)

Jede Schnittstelle bekommt ein kurzes „Datenblatt“ mit diesen Feldern:

| Feld | Frage |
|---|---|
| Transport | Kabel? WLAN? Welcher Standard? |
| Protokoll | G-code/GRBL-Version? Eigene API? |
| Einheiten | mm, mm/min, rad, normiert? |
| Vorzeichen | Welche Richtung ist positiv? |
| Wertebereich | Min/Max, gültige Zustände |
| Taktung | Wer sendet wann? Wer wartet auf wen? |
| Fehlercodes | Was bedeutet welcher Fehler? |
| Timeouts | Wie lange warten, was dann? |
| Verantwortlich | Wer ändert/pflegt diese Schnittstelle? |

---

## 4. Typischer Ablauf (Sequenz)

```
Nutzer        Software (Ebene 1)          ESP32/FluidNC (Ebene 2)      Mechanik (Ebene 3)
  │                  │                            │                          │
  │ Muster wählen    │                            │                          │
  ├─────────────────>│                            │                          │
  │                  │ .thr Datei lesen (θ, ρ)     │                          │
  │                  │ θ/ρ → X/Y mm umrechnen      │                          │
  │                  ├──── G1 X… Y… F… ──────────>│                          │
  │                  │                            │ STEP/DIR Impulse         │
  │                  │                            ├─────────────────────────>│
  │                  │                            │                          │ Bewegung
  │                  │<──── ok ───────────────────┤                          │
  │                  │──── ? (Status) ───────────>│                          │
  │                  │<─── <Idle|MPos:…> ─────────┤                          │
  │                  │ nächste Koordinate …        │                          │
  │<── Fortschritt ──┤                            │                          │
```

**Start:** Verbinden → `$I` (Firmware erkennen) → `?` (Alarm?) → ggf. `$X` → ggf. `$H` (Homing) → Position prüfen.
**Ende/Stopp:** Stop-Flag setzen → laufende Bewegung abwarten/abbrechen → `!` (Feed Hold) und ggf. Reset → Status prüfen → LEDs auf Idle.

> Quellen: `connection_manager.py` (`connect_device()`, `device_init()`, `check_and_unlock_alarm()`, `check_idle()`); `pattern_manager.py` (`_execute_pattern_internal()`, `stop_actions()`, `move_polar()`); `main.py` (`/run_theta_rho`, `/stop_execution`, `/send_home`, `/send_coordinate`).

---

## 5. Fehlerfälle & Sicherheit

### 5.1 Fehlerfall-Matrix (Software/Firmware)

| Fall | Erkennung | Reaktion (Dune-Weaver-Vorbild) | Offene Frage für uns |
|---|---|---|---|
| Endschalter ausgelöst | `ALARM`, `Pn:` im Status | `$X` entsperren, sonst Homing erzwingen | Ist ein ausgelöster Schalter ein normaler Zustand oder ein Fehler? |
| Homing fehlgeschlagen | `[MSG:Homed:X/Y]` fehlt | Homing als fehlgeschlagen markieren, Nutzer informieren | Nach wie vielen Versuchen abbrechen? |
| G-code-Fehler | `error:N` | Muster stoppen (bei Syntaxfehlern ggf. 1× wiederholen) | Welche Codes sind wiederholbar? |
| Antwort bleibt aus | Timeout | `?` abfragen; bei `Idle` weiter, bei `Run` warten, bei `Alarm` stoppen | Timeout-Werte pro Aktion festlegen |
| Serien-/Datenfehler | fehlerhafte Zeilen, `MSG:ERR` | Puffer leeren, Befehl wiederholen (begrenzt) | Maximale Wiederholungen? |
| Verbindung tot | Serial-/Socket-Fehler | Verbindung als getrennt markieren, Muster stoppen | Automatischer Reconnect? |
| Nutzer-Stopp | API-Aufruf | Stop-Flag + Feed Hold, Warteschlange leeren | Soll die Kugel zum Rand fahren? |
| Strom weg im Betrieb | Neustart | Position unbekannt → Homing erzwingen | Homing-Automatik beim Start? |
| Positionsdrift | Ist-Position ≠ gespeicherte Position | Homing | Nach wie vielen Mustern automatisch nullen? |
| Not-Aus | Hardware | **muss** Motorstrom abschalten, unabhängig von Software | Beschaltung und Ort des Not-Aus |

### 5.2 Sicherheitsgrundsätze

- **Software darf nie die einzige Schutzmaßnahme sein.** Not-Aus und (falls möglich) Soft-Limits gehören in die Hardware bzw. Firmware-Konfiguration.
- **Endschalter in NC-Logik** verdrahten (Drahtbruch wirkt wie ausgelöst).
- **Verfahrwege** mechanisch so begrenzen, dass ein Softwarefehler keinen Schaden anrichtet.
- **Homing** nach jedem Stromausfall erzwingen, da die Position sonst unbekannt ist.
- **LEDs** dürfen die Bewegungssteuerung nicht blockieren oder zum Absturz bringen (eigene Stromversorgung, eigene Fehlerbehandlung).

---

## 6. Offene Architektur-Entscheidungen

Diese Punkte sind **bewusst nicht** entschieden und müssen im Team beschlossen werden:

### 6.1 Transport Software ⇄ ESP32

| Option | Vorteile | Nachteile |
|---|---|---|
| A) USB-Serial (wie Dune Weaver) | bewährt, robust, kein Netzwerk nötig | braucht einen Host-Computer (Pi/PC) |
| B) WLAN/WebSocket direkt zu FluidNC | weniger Hardware, flexibler Standort | Netzwerkabhängigkeit, Latenz, Sicherheit |
| C) Beides (USB bevorzugt, WLAN als Fallback) | maximal flexibel | mehr Testaufwand |

### 6.2 Wo lebt die Polar→X/Y-Umrechnung?

| Option | Bedeutung |
|---|---|
| A) In der App/Software (wie Dune Weaver) | Firmware bleibt „dumm“ und austauschbar; Muster bleiben tischunabhängig |
| B) In FluidNC über eine Kinematik-Konfiguration | Firmware wird komplexer; `kinematics:` ist in den Dune-Weaver-Configs leer, Unterstützung ist zu prüfen |
| C) Als Vorverarbeitung in fertige G-code-Dateien | einfache Laufzeit, aber keine spontane Musteränderung |

### 6.3 Koordinatensystem der Muster

- **A) Polar `theta/rho` normiert** (Dune-Weaver-Weg): tischunabhängig, gleiche Datei für alle Tischgrößen.
- **B) X/Y in mm** (Sandify-Weg): direkt, aber an die Tischgröße gebunden.
- **Empfehlung zur Diskussion:** Polar als kanonisches Format behalten und nur an der Firmware-Grenze in mm umrechnen.

### 6.4 LED-Topologie

- eigener ESP32 mit WLED,
- WLED auf separater Hardware,
- LEDs am Backend-Rechner (GPIO),
- oder LEDs nur dekorativ über eine unabhängige Steuerung ohne Anbindung an die Software.

### 6.5 Homing-Konzept

- **Crash-Homing:** einfach, keine Sensoren, aber mechanisch belastend.
- **Sensor-Homing:** präziser und schonender, aber mehr Elektronik und Verkabelung.

### 6.6 Software-Stack

Laut `AGENTS.md` noch offen: Programmiersprache, Backend-Framework, ob ein Raspberry Pi nötig ist oder ein Browser direkt mit dem ESP32 spricht.

---

## 7. Begriffe kurz erklärt

| Begriff | Bedeutung |
|---|---|
| **G-code** | Textbasierte Steuersprache für Werkzeugmaschinen, z. B. `G1 X10 Y5 F100` |
| **GRBL / FluidNC** | Firmware/Protokoll für Schrittmotor-Steuerung auf Mikrocontrollern |
| **STEP/DIR** | Zwei Signalleitungen pro Motor: Takt (Schritt) und Richtung |
| **ENABLE** | Freigabeleitung für den Motortreiber (aktiv low = Treiber ein) |
| **Homing** | Referenzfahrt zum Nullpunkt |
| **`steps_per_mm`** | Anzahl Motor-Schritte für einen Millimeter Verfahrweg |
| **Microstepping** | Unterteilung eines Vollschritts in kleinere Teilschritte |
| **θ (theta)** | Drehwinkel des Arms in Radiant |
| **ρ (rho)** | Normierter Abstand von der Tischmitte (0 = Mitte, 1 = Rand) |
| **`.thr`** | Dune-Weaver-Musterdatei: eine `theta rho`-Zeile pro Punkt |
| **Soft-Limits** | Software-Grenzen für den Verfahrweg |
| **Pull-Off** | Rückzug von Endschalter nach dem Homing |

---

## Anhang A: Datenblatt-Vorlage (Mechanik ↔ Software)

Diese Tabelle füllen wir gemeinsam aus. Sie ist die Grundlage für `hardware/fluidnc/config.yaml` und die Umrechnung in der Software.

### A.1 Mechanische Grundwerte

| Größe | Symbol | Wert | Einheit | Verantwortlich | Status |
|---|---|---|---|---|---|
| Tischdurchmesser (Sandfläche) | – | | mm | Mechanik | offen |
| Max. Radius der Kugel | – | | mm | Mechanik | offen |
| Schrittwinkel Motor X (θ) | – | | ° | Elektronik | offen |
| Schrittwinkel Motor Y (ρ) | – | | ° | Elektronik | offen |
| Microstepping X | – | | – | Elektronik | offen |
| Microstepping Y | – | | – | Elektronik | offen |
| Getriebeübersetzung X (Motor : Arm) | – | | – | Mechanik | offen |
| Getriebeübersetzung Y (Motor : Radial) | – | | – | Mechanik | offen |
| Riemenscheibe/Spindel X | – | | mm/U | Mechanik | offen |
| Riemenscheibe/Spindel Y | – | | mm/U | Mechanik | offen |
| **`steps_per_mm` X (θ)** | – | | steps/mm | Mechanik + Software | offen |
| **`steps_per_mm` Y (ρ)** | – | | steps/mm | Mechanik + Software | offen |
| Skalierungsfaktor X | – | | – | Software + Mechanik | offen |
| Skalierungsfaktor Y | – | | – | Software + Mechanik | offen |

### A.2 Grenzwerte & Dynamik

| Größe | Symbol | Wert | Einheit | Verantwortlich | Status |
|---|---|---|---|---|---|
| Max. Verfahrweg X | – | | mm | Mechanik | offen |
| Max. Verfahrweg Y | – | | mm | Mechanik | offen |
| Max. Geschwindigkeit X | – | | mm/min | Mechanik + Elektronik | offen |
| Max. Geschwindigkeit Y | – | | mm/min | Mechanik + Elektronik | offen |
| Beschleunigung X | – | | mm/s² | Mechanik | offen |
| Beschleunigung Y | – | | mm/s² | Mechanik | offen |
| Zulässige Dauerbelastung Motor | – | | A | Elektronik | offen |

### A.3 Homing & Referenz

| Größe | Wert | Einheit | Verantwortlich | Status |
|---|---|---|---|---|
| Homing-Verfahren (Sensor / Crash) | | – | Mechanik + Elektronik | offen |
| Homing-Richtung X | | +/− | Mechanik | offen |
| Homing-Richtung Y | | +/− | Mechanik | offen |
| Homing-Geschwindigkeit X | | mm/min | Mechanik | offen |
| Homing-Geschwindigkeit Y | | mm/min | Mechanik | offen |
| Crash-Homing-Weg X | | mm | Mechanik | offen |
| Crash-Homing-Weg Y | | mm | Mechanik | offen |
| Pull-Off-Weg | | mm | Mechanik | offen |
| Referenzwinkel θ nach Homing | | ° | Mechanik | offen |

### A.4 Kalibrierprotokoll

| Datum | Achse | Soll-Weg (mm) | Ist-Weg (mm) | Korrekturfaktor | Neuer `steps_per_mm` | Wer |
|---|---|---|---|---|---|---|
| | X | | | | | |
| | Y | | | | | |

---

## Anhang B: Pinout-Vorlage (Elektronik ↔ Firmware)

Diese Tabelle wird zum verbindlichen Datenblatt für `hardware/schematics/` und `hardware/fluidnc/config.yaml`. **Beide Dateien müssen dieselben Werte enthalten.**

### B.1 Controller & Board

| Feld | Wert | Anmerkung |
|---|---|---|
| Board-Typ (FluidNC `board`) | | z. B. `MKS-DLC32 V2.1` oder `ESP32` |
| Firmware-Version | | |
| Logikpegel | 3,3 V | |
| Stromversorgung Logik | | V / A |
| Stromversorgung Motoren | | V / A |
| Not-Aus | | Wo greift er ein? |
| Gemeinsame Masse | | ja / nein |

### B.2 Motoren & Treiber

| Achse | Funktion | Treibertyp | STEP-Pin | DIR-Pin | ENABLE-Pin | Invertiert? | Max. Strom | Microstepping |
|---|---|---|---|---|---|---|---|---|
| X | Rotation (θ) | | | | | | | |
| Y | Radial (ρ) | | | | | | | |

**Bei Unipolar-Motoren (z. B. 28BYJ-48) statt STEP/DIR:**

| Achse | Phase 0 | Phase 1 | Phase 2 | Phase 3 | Half-Step |
|---|---|---|---|---|---|
| X | | | | | |
| Y | | | | | |

### B.3 Endschalter & Sensoren

| Achse | Funktion | Pin | Schaltertyp (NO/NC) | Aktiver Pegel | Pull-Up/Down | Montageort | Kabelbruch → ausgelöst? |
|---|---|---|---|---|---|---|---|
| X | Limit negativ | | | | | | |
| X | Limit positiv | | | | | | |
| Y | Limit negativ | | | | | | |
| Y | Limit positiv | | | | | | |
| – | Not-Aus / E-Stop | | | | | | |

### B.4 LEDs

| Feld | Wert | Anmerkung |
|---|---|---|
| LED-Typ | | z. B. WS2812B, WS2815 |
| Anzahl LEDs | | |
| Farbordnung (RGB/GRB/RGBW) | | |
| Datenpin | | |
| Controller | | ESP32 / WLED / Backend |
| Versorgungsspannung | | V |
| Pegelwandler nötig? | | 3,3 V → 5 V |
| Max. Stromaufnahme | | A |

### B.5 Weitere Signale

| Signal | Pin | Funktion | Anmerkung |
|---|---|---|---|
| Bedientaster 0 | | z. B. `G90` (Absolutmodus) | |
| Bedientaster 1 | | | |
| UART TX (TMC2209) | | | |
| UART RX (TMC2209) | | | |
| SD-Karte CS | | | |
| I2S-Expander BCK | | | nur bei DLC32 |
| I2S-Expander DATA | | | nur bei DLC32 |
| I2S-Expander WS | | | nur bei DLC32 |

### B.6 Abgleich Schaltplan ↔ `config.yaml`

- [ ] Jeder Pin im Schaltplan hat einen Eintrag in der `config.yaml`.
- [ ] Jeder Pin in der `config.yaml` existiert im Schaltplan.
- [ ] Aktive Pegel (`:low`, `:high`, `:pu`, `:pd`) stimmen überein.
- [ ] Endschalter-Logik (NO/NC) ist in beiden Dokumenten gleich beschrieben.
- [ ] Not-Aus ist geprüft und funktioniert unabhängig von der Software.
- [ ] Pinout ist mit Datum und Verantwortlichem versioniert.

---

## Anhang C: Projekt-Landkarte

| Ordner/Datei | Inhalt |
|---|---|
| `docs/TEAM_HANDOUT.md` | Einseitige Kurzfassung für das Team-Meeting |
| `docs/SYSTEM_ARCHITEKTUR.md` | Dieses technische Nachschlagewerk |
| `docs/SOURCES.md` | Zentrales Quellenverzeichnis (Belegpflicht) |
| `docs/PLAN.md` | Architektur- und Planungsentscheidungen (noch anzulegen) |
| `hardware/schematics/` | Schaltpläne, Pinout, Endschalter, LEDs |
| `hardware/fluidnc/config.yaml` | FluidNC-Konfiguration unseres Tisches (noch anzulegen) |
| `src/` | Unser eigener Quellcode (noch leer) |
| `original-source/` | **Nur Referenz** — niemals verändern |

---

## Anhang D: Quellen-Beleg

Die vollständige, zentrale Liste steht in [`SOURCES.md`](./SOURCES.md). Kurzübersicht der Hauptdateien, aus denen dieses Dokument abgeleitet wurde:

| Baustein | Originalpfad |
|---|---|
| Systemaufteilung, Polar-Koordinaten, `.thr`-Format | `original-source/dune-weaver/README.md` |
| Verbindung, G-code-Versand, Status, Alarm, Homing | `original-source/dune-weaver/modules/connection/connection_manager.py` |
| FluidNC-Konfigurationszugriff | `original-source/dune-weaver/modules/connection/fluidnc_config.py` |
| Polar→X/Y-Umrechnung, Motion-Thread | `original-source/dune-weaver/modules/core/pattern_manager.py` |
| Persistierte Maschinenparameter | `original-source/dune-weaver/modules/core/state.py` |
| Pin-Belegung, Dynamik, Verfahrwege | `original-source/dune-weaver/firmware/dune_weaver/config.yaml` (+ Varianten) |
| LED über WLED / GPIO | `original-source/dune-weaver/modules/led/` |
| REST-API und Statusmeldungen | `original-source/dune-weaver/main.py` |
| Kalibrierwerkzeug | `original-source/dune-weaver/steps_calibration/` |
