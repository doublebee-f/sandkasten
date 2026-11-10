# Spezifikation & offene Aufgaben (Abstimmungsliste)

**Projekt:** DIY Kinetischer Sandtisch
**Zweck:** Gemeinsame Arbeitsliste für das Team-Meeting. Alle Werte, die wir für die **Single-ESP32-Firmware** und unsere Clients **zwingend** brauchen, sind hier als ausfüllbare Checkliste gesammelt.
**Stand:** Architektur festgelegt (Option A: ein ESP32) · Hardware auf MKS-DLC32 V2.1 festgelegt · Mechanik-/Sicherheitswerte noch offen
**Bezug:** [`SYSTEM_ARCHITEKTUR.md`](./SYSTEM_ARCHITEKTUR.md) (technische Details & Diagramme) · [`SOURCES.md`](./SOURCES.md) (Quellen-Belege)

> **Architektur in einem Satz:** Ein einziger ESP32 (FluidNC-Fork) übernimmt Motorsteuerung, ThetaRho-Umrechnung, SD-Playlists, HTTP-API und die WS2812-LEDs. Es gibt **keinen Raspberry Pi, keinen zweiten ESP32 und kein WLED**. Die **eigene Web-App im Browser** bedient den Tisch nur noch über WLAN/HTTP.

---

## So arbeiten wir mit dieser Liste

1. Jeden Punkt im Meeting durchgehen und den Wert bei **Unsere Festlegung** eintragen.
2. Ist ein Wert noch unbekannt: `?` eintragen **und** Namen + Termin für die Nachlieferung dahinter schreiben.
3. Am Ende jedes Abschnitts unterschreibt der Verantwortliche („Abschnitt freigegeben“).
4. Die festgelegten Werte werden **einmal** in `hardware/fluidnc/config.yaml` und **einmal** in `SYSTEM_ARCHITEKTUR.md` (Anhang A/B) übertragen.
5. Jeder aus Dune Weaver bzw. der Dune-Weaver-Firmware abgeleitete Wert bleibt in `SOURCES.md` belegt.

**Legende:** `- [ ]` offen · `- [x]` festgelegt · `?` noch zu klären · ⚠️ = noch nicht bestätigt bzw. bewusst offen · *(DW-xxx)* = Quelle Host-Referenz · *(DW-FW-xxx)* = Quelle Firmware-Referenz (beide in `docs/SOURCES.md`)

## Verantwortlichkeiten auf einen Blick

| Bereich | Verantwortlich | Liefert |
|---|---|---|
| Mechanik | Mechanik-Team | Verfahrwege, Übersetzung, `theta_mm_per_rev`, `rho_mm`, `gear_ratio`, Homing-Richtung, Geschwindigkeitsgrenzen |
| Elektronik | Elektronik-Team | Board + Flash, Pinout, Treiber, SD-SPI, Endschalter, LED-Streifen + Datenpin, Strom, Not-Aus |
| Software | Software-Team | Firmware-Konfiguration, HTTP-API-Nutzung, Polling, Fehlerverhalten, Client-Oberfläche, OTA |
| Gesamtsystem | alle | Sicherheitskonzept, Kalibrierung, Abnahme, Freigabe |

## Fünf Dinge, die wir heute wissen müssen

1. **Die Firmware ist headless.** Sie liefert **keine** Web-Oberfläche aus — nur die HTTP/JSON-API und das WLAN-Einrichtungsportal. Die Bedienoberfläche müssen wir selbst bauen *(DW-FW-001, DW-FW-003)*.
2. **Raspberry Pi, zweiter ESP32 und WLED entfallen.** Polar-Umrechnung, Playlists und LEDs laufen auf demselben ESP32 *(DW-FW-002)*.
3. **4 MB Flash sind das Minimum.** Das Referenz-Image ist zu ca. **80 %** gefüllt; die S3-Variante mit 8 MB hat Luft *(DW-FW-014)*.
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

**Abschnitt freigegeben:** Verantwortlich ______________ · Datum ______________

---

# 2. Elektronik

## 2.0 Hardware-Festlegung & Pin-Abgleich (Stand: `hardware/README.md`)

> **Geprüft gegen:** MKS-DLC32-V2.1-Referenz `DW-FW-012`, ESP32-Pin-Regeln (`FluidNC/src/Pins/GPIOPinDetail.cpp`), RMT-LED-Treiber (`FluidNC/src/Leds.cpp`), SD-SPI (`spi:`/`sdcard:`), TMC2209 als `stepstick` (`FluidNC/src/Motors/StepStick.cpp`).
> **Ergebnis:** Board, Treiber, LEDs, SD-Slot und Poti-Funktionen sind **festgelegt**. Die Pins sind firmware-kompatibel. **Offen** bleiben Homing-Verfahren, Not-Aus, API-Passwort, GPLv3-Freigabe und die SD-Kartengröße.

### Verbindliche Pin-Belegung (MKS-DLC32 V2.1)

| Signal | Pin | FluidNC-Schlüssel | Bewertung |
|---|---|---|---|
| I2SO BCK / DATA / WS | `gpio.16` / `gpio.21` / `gpio.17` | `i2so/bck_pin`, `data_pin`, `ws_pin` | ✅ Schieberegister für STEP/DIR (V2.1-Referenz) |
| X STEP / DIR (theta) | `i2so.1` / `i2so.2` | `axes/x/motor0/stepstick/...` | ✅ |
| Y STEP / DIR (rho) | `i2so.5` / `i2so.6:low` | `axes/y/motor0/stepstick/...` | ✅ DIR invertiert laut Referenz |
| Enable (shared) | `i2so.0` | `axes/shared_stepper_disable_pin` | ✅ active low (Low = ein); **ohne `:low`**, weil FluidNC „disable“ als logisch 1 schreibt → HIGH = aus |
| Endschalter X | `gpio.36:low` | `axes/x/motor0/limit_neg_pin` | ⚠️ vorläufig aus V2.1-Referenz; Homing-Entscheidung offen |
| Endschalter Y | `gpio.35:low` | `axes/y/motor0/limit_neg_pin` | ⚠️ vorläufig aus V2.1-Referenz; Homing-Entscheidung offen |
| SD MISO / MOSI / SCK / CS | `gpio.12` / `gpio.13` / `gpio.14` / `gpio.15` | `spi/...`, `sdcard/cs_pin` | ✅ integrierter microSD-Slot |
| SD Card-Detect | `NO_PIN` | `sdcard/card_detect_pin` | ✅ bewusst nicht angeschlossen |
| LED-Daten | `gpio.18` | `leds/data_pin` | ✅ RMT-Kanal 6; `uart1` entfällt dadurch |
| Poti 1 (LED-Helligkeit) | `gpio.32` | `analog_controls/brightness_pin` | ADC1; ADC-Code implementiert, in `config.yaml` noch `NO_PIN` |
| Poti 2 (Feedrate-Override) | `gpio.33` | `analog_controls/feed_pin` | ADC1; ADC-Code implementiert, dafür `macro0_pin: NO_PIN` |
| Reserve (ADC1) | `gpio.39` | – | input-only, kein interner Pull-Up |

**Pin-Regeln geprüft:**

- [x] Keine Flash-Pins verwendet (`gpio.6`–`gpio.11` sind reserviert).
- [x] `gpio.34`–`gpio.39` sind **input-only** und werden nur als Eingänge (Endschalter/ADC) genutzt.
- [x] `gpio.12`/`gpio.15` sind Strapping-Pins, auf dem V2.1 aber **fest für den SD-Slot** verdrahtet (wie in der Referenz) → nicht anderweitig belegen.
- [x] UART0 (`gpio.1`/`gpio.3`) bleibt frei für USB-Konsole/Flashen.
- [x] `gpio.32`/`gpio.33` sind **ADC1** → kein WiFi-Konflikt (ADC2 wäre problematisch).
- [x] `gpio.18` ist ein echtes GPIO (kein I2SO-Pin) und RMT-fähig.

### Freie Reserven (Stand jetzt)

`gpio.5`, `gpio.19`, `gpio.22`, `gpio.23`, `gpio.25`, `gpio.26`, `gpio.27`, `gpio.32`, `gpio.33`, `gpio.39`, `i2so.7`.

Davon sind `gpio.32`/`gpio.33` für die Potis reserviert, `gpio.22` ist der Probe-Eingang und `gpio.39` input-only.

### Offene Punkte aus dem Abgleich

- [x] **Poti-Funktion:** Poti 1 = **LED-Helligkeit**, Poti 2 = **Feedrate-Override** (festgelegt). Firmware-ADC-Erweiterung ist implementiert (`AnalogControls`) und auf dem Test-ESP32 geflasht; die Potis selbst sind noch nicht verdrahtet.
- [ ] **Poti-Pins prüfen:** `gpio.32` (TTL-Treiberstufe) und `gpio.33` (Makro-Pull-Up) auf störende Pull-Ups/Beschaltung prüfen.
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

- [x] **Firmware-Quelle / Build:** Eigener Build aus `src/firmware/` (Arbeitskopie von `original-source/dune-weaver-firmware`, Env `sandtable`) *(DW-FW-014, DW-FW-021)* → **Unsere Festlegung:** ☑ eigener Build · Build läuft sauber durch (Flash ca. 86 %), Flash-Test auf Hardware ausstehend
- [ ] **Konfigurationsdatei:** Wo liegt unsere `config.yaml` (littlefs auf dem Board)? **Liegt im Projekt:** `hardware/fluidnc/config.yaml` → **Unsere Festlegung:** ☑ `hardware/fluidnc/config.yaml` · Upload nach littlefs: _________
- [ ] **`kinematics: ThetaRho:`-Block:** Werte aus Abschnitt 1.2 eintragen *(DW-FW-005, DW-FW-012)* → **Unsere Festlegung:** ☑ Block vorhanden (Werte = Platzhalter, `TODO MECHANIK`)
- [x] **`leds:`-Block:** `data_pin: gpio.18`, `num_leds: 60`, `color_order: GRB`, `frame_ms: 33` *(DW-FW-008)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`playlist:`-Block:** `folder`, `clear_from_in`, `clear_from_out`, `clear_sideway` *(DW-FW-007)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`time:`-Block:** NTP-Server und Zeitzone für Quiet Hours (`$Sands/*`) *(DW-FW-016)* → **Unsere Festlegung:** ☑ `pool.ntp.org`, `CET-1CEST,...` · bei anderer Zone anpassen
- [x] **`spi:` / `sdcard:`-Block:** `gpio.12/13/14/15`, `frequency_hz: 8000000`, `card_detect_pin: NO_PIN` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`i2so:`-Block:** BCK `gpio.16`, DATA `gpio.21`, WS `gpio.17`, `min_pulse_us: 2` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`macros:`-Block:** `startup_line0: $Sand/Home`, `after_homing: G90 G1 X0 Y0 F100` *(DW-FW-012)* → **Unsere Festlegung:** ☑ `after_homing` aktiv · `startup_line0` bewusst auskommentiert bis Homing abgenommen
- [x] **`stepping:`-Block:** Engine `I2S_STATIC` (I2SO, kein RMT-Verbrauch) *(DW-FW-012)* → **Unsere Festlegung:** ☑ `engine: I2S_STATIC`, `pulse_us: 4`
- [x] **`axes/*/stepstick`-Blöcke:** STEP/DIR `i2so.1/2` bzw. `i2so.5/6:low`, `disable_pin: NO_PIN` (Nutzung über `shared_stepper_disable_pin: i2so.0`), MS1–MS3 `NO_PIN` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`control:`-Block:** `macro0_pin: NO_PIN` (weil `gpio.33` = Poti 2), alle übrigen Steuerpins `NO_PIN` → **Unsere Festlegung:** ☑ eingetragen
- [ ] **Bereinigung vor dem Flashen:** Alle `TODO MECHANIK`-Werte kalibrieren und die offenen Hardware-Punkte (Homing, Poti-Hardwaretest, LED-Versorgung) abhaken → **Unsere Festlegung:** ☐ erledigt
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
- [ ] **Musterablage auf SD:** `/patterns/*.thr`, optional `/patterns/index.json` als Katalog *(DW-FW-003)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Playlist-Format:** `/playlists/<name>.txt`, eine Pfadzeile pro Muster *(DW-FW-007)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Playlist-Optionen:** `single|loop`, Shuffle, Pause zwischen Mustern, Clear-Modus (`none|adaptive|in|out|sideway|random`) *(DW-FW-007)* → **Unsere Festlegung:** _________
- [ ] **Autostart:** `$Playlist/Autostart=<name>` nach erfolgreichem Homing? *(DW-FW-007)* → **Unsere Festlegung:** ☐ ja ☐ nein
- [ ] **Quiet Hours („Still Sands“):** Zeitfenster, in denen der Tisch pausiert; braucht NTP *(DW-FW-016)* → **Unsere Festlegung:** _________

## 3.5 Oberfläche & Client

- [x] **Client-Typ:** **Ausschließlich eigene Web-App** — keine native App, kein Home Assistant, keine Skripte. **Kein Backend-Host nötig** → **Unsere Festlegung:** ☑ eigene Web-App
- [ ] **Oberflächenumfang:** Musterbibliothek, Playlists, Vorschau, Start/Stopp/Pause, Fortschritt, LED-Steuerung, Homing → **Unsere Festlegung:** _________
- [ ] **Sprache der Oberfläche:** Deutsch/Englisch? → **Unsere Festlegung:** _________
- [ ] **Software-Stack:** Sprache/Framework des Clients (laut `AGENTS.md` noch offen) → **Unsere Festlegung:** _________
- [ ] **Muster-Vorschau:** Client rendert `.thr` lokal (theta/rho) oder nutzt Thumbnails vom Board? → **Unsere Festlegung:** _________
- [ ] **Muster-Erzeugung:** Eigener Generator (Sandify-Konzepte, später) — wo läuft er? Client oder Offline-Tool? → **Unsere Festlegung:** _________
- [ ] **Logging im Client:** Verbindungsabbrüche, 503er, fehlgeschlagene Uploads → **Unsere Festlegung:** _________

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
- [ ] **Dokumentationspflicht:** Jeder übernommene Code bekommt Quellenkommentar + Eintrag in `SOURCES.md` *(siehe `AGENTS.md`, Abschnitt 3)* → **Unsere Festlegung:** ☐ bestätigt
- [ ] **Lizenzentscheidung:** Dune Weaver ist GPL-3.0 / kommerziell; die Firmware ist ein **GPLv3**-Fork von FluidNC. Bei Code-Übernahme gelten dieselben Pflichten *(siehe `SOURCES.md`, Abschnitt 8)* → **Unsere Festlegung:** offen (Team-Meeting) · ☐ nur Konzepte ☐ GPL-3.0 akzeptiert ☐ kommerzielle Lizenz prüfen
- [ ] **Übertragung der Werte:** Alle festgelegten Werte in `hardware/fluidnc/config.yaml` + `SYSTEM_ARCHITEKTUR.md` (Anhang A/B) eintragen → **Unsere Festlegung:** Verantwortlich _________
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
| 7 | Client: Web-App, native App, Home Assistant oder Skript | **Ausschließlich eigene Web-App** (keine native App, kein Home Assistant, keine Skripte) | Team | |
| 8 | API-Passwort ja/nein | **Offen** — Abstimmung im Team-Meeting | – | |
| 9 | Lizenz / Code-Übernahme (GPLv3) | **Offen** — Abstimmung im Team-Meeting; Arbeitskopie `src/firmware/` liegt bereits vor (GPLv3, privater Eigenbau). Bei Veröffentlichung/Weitergabe sind die GPL-Pflichten einzuhalten | – | |
| 10 | Potis `gpio.32`/`gpio.33`: Funktion | **Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override.** ADC1-Pins ohne störende Pull-Ups prüfen; ADC-Erweiterung ist inzwischen implementiert (`AnalogControls`, DW-FW-022), Hardware-Test ausstehend | Team | |

**Teilnehmer:** ______________________________
**Datum:** ______________
**Nächster Termin:** ______________

---

## Quellenhinweis

Die Vergleichswerte in dieser Liste (steps/mm, Verfahrwege, Geschwindigkeiten, Pin-Belegungen, LED-Konzepte) stammen aus zwei Quellen und sind in [`SOURCES.md`](./SOURCES.md) belegt:

- **Host-Referenz** `original-source/dune-weaver` — `DW-002`/`DW-003` (Verbindung & Homing), `DW-004` (Tischerkennung), `DW-006` (Polar-Umrechnung), `DW-011`–`DW-015` (Firmware-Configs), `DW-016`–`DW-020` (Kalibrierung & LEDs).
- **Firmware-Referenz** `original-source/dune-weaver-firmware` — `DW-FW-001`/`DW-FW-002` (Single-ESP32-Zielbild & Portierung), `DW-FW-003` (HTTP-API & Status), `DW-FW-005`/`DW-FW-006` (ThetaRho & `.thr`), `DW-FW-007` (Playlists), `DW-FW-008` (LEDs), `DW-FW-012`/`DW-FW-013` (Board-Pinouts), `DW-FW-014` (Build/Flash), `DW-FW-016` (Quiet Hours), `DW-FW-017` (mDNS).

Alle Werte sind **Orientierung, keine Vorgabe** für unseren Eigenbau.
