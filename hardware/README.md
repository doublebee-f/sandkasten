# Hardware — DIY Kinetischer Sandtisch

**Zweck:** Verbindliche Hardware-Übersicht für Mechanik, Elektronik und Firmware.
**Stand:** 2026-11-10 · Hardware-Festlegung (Entscheidungsprotokoll: [`docs/SPEZIFIKATION_TODO.md`](../docs/SPEZIFIKATION_TODO.md), Abschnitt 5)
**Firmware-Konfiguration:** [`hardware/fluidnc/config.yaml`](./fluidnc/config.yaml)
**Schaltpläne:** `hardware/schematics/` (folgen; diese Datei ersetzt den früheren Pinout-Entwurf)

> **Leitsatz:** Diese Datei und `hardware/fluidnc/config.yaml` müssen **immer dieselben Pins und Pegel** nennen. Änderungen werden in beiden Dateien eingetragen und im Entscheidungsprotokoll vermerkt.

---

## 1. Festgelegte Komponenten

| Komponente | Festlegung | Anmerkung |
|---|---|---|
| **Controller** | **MKS-DLC32 V2.1** | ESP32-WROOM, **4 MB Flash**, 3 Treiber-Steckplätze (X/Y/Z), integrierter microSD-Slot, I2SO-Schieberegister |
| **Motortreiber** | **2 × TMC2209 im Standalone-Betrieb** | auf den V2.1-Steckplätzen; Microstepping per Jumper; **kein UART** (siehe Abschnitt 3) |
| **LED-Streifen** | **SEZO WS2812B ECO (WS2812E)**, 1 m, **60 LEDs**, DC **5 V**, Farbordnung **GRB** | Datenpin `gpio.18`; max. ca. **3,6 A** einplanen |
| **Speicher** | **integrierter microSD-Slot** des V2.1 | SPI `gpio.12/13/14/15`, FAT32, 8 MHz |
| **Bedienung** | **2 Potentiometer** | Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override (ADC-Erweiterung implementiert) |
| **Client** | **ausschließlich eigene Web-App** | keine native App, kein Home Assistant, keine Skripte, kein WLED |
| **Firmware** | FluidNC-Fork (v3.9.5, Branch `thr-kinematics`) | Build-Env `sandtable`, Partition `min_littlefs.csv` |

**Noch offen (Team-Meeting):** Homing-Verfahren (Sensor/Anschlag), Not-Aus-Beschaltung, API-Passwort, GPLv3-Freigabe, SD-Kartengröße/FAT32-Bestätigung.

---

## 2. Pinbelegung (MKS-DLC32 V2.1)

> Quelle der Pin-Werte: offizielle FluidNC-Referenz `original-source/dune-weaver-firmware/config_dwg_thetarho.yaml` (`DW-FW-012`) sowie das MKS-DLC32-V2.1-Pinout. Abweichungen unseres Aufbaus sind in der Spalte **Hinweis** markiert.

| Funktion | FluidNC-Pin | Config-Schlüssel | Hinweis |
|---|---|---|---|
| I2SO Takt (BCK) | `gpio.16` | `i2so/bck_pin` | Schieberegister für STEP/DIR |
| I2SO Daten (DATA) | `gpio.21` | `i2so/data_pin` | |
| I2SO Latch (WS) | `gpio.17` | `i2so/ws_pin` | |
| X STEP (theta) | `i2so.1` | `axes/x/motor0/stepstick/step_pin` | |
| X DIR (theta) | `i2so.2` | `axes/x/motor0/stepstick/direction_pin` | |
| Y STEP (rho) | `i2so.5` | `axes/y/motor0/stepstick/step_pin` | |
| Y DIR (rho) | `i2so.6:low` | `axes/y/motor0/stepstick/direction_pin` | invertiert laut V2.1-Referenz |
| Enable (beide Treiber) | `i2so.0` | `axes/shared_stepper_disable_pin` | **ohne `:low`**: FluidNC schreibt „disable“ als logisch 1 → HIGH = aus, LOW = ein |
| Endschalter X | `gpio.36:low` | `axes/x/motor0/limit_neg_pin` | ⚠️ vorläufig aus V2.1-Referenz; Homing noch offen |
| Endschalter Y | `gpio.35:low` | `axes/y/motor0/limit_neg_pin` | ⚠️ vorläufig aus V2.1-Referenz; Homing noch offen |
| SD MISO | `gpio.12` | `spi/miso_pin` | integrierter Slot |
| SD MOSI | `gpio.13` | `spi/mosi_pin` | |
| SD SCK | `gpio.14` | `spi/sck_pin` | |
| SD CS | `gpio.15` | `sdcard/cs_pin` | |
| SD Card-Detect | `NO_PIN` | `sdcard/card_detect_pin` | bewusst nicht angeschlossen |
| LED-Daten | `gpio.18` | `leds/data_pin` | RMT-Kanal 6; `uart1` entfällt dadurch |
| Poti 1 (LED-Helligkeit) | `gpio.32` | `analog_controls/brightness_pin` | ADC-Erweiterung vorhanden; in `config.yaml` noch `NO_PIN`, im Dev-Test aktiv |
| Poti 2 (Feedrate-Override) | `gpio.33` | `analog_controls/feed_pin` | ADC-Erweiterung vorhanden; in `config.yaml` noch `NO_PIN`, im Dev-Test aktiv; dafür `macro0_pin: NO_PIN` |
| Reserve (ADC1) | `gpio.39` | – | input-only, kein interner Pull-Up |
| USB-Konsole / Flashen | `gpio.1` / `gpio.3` | – | UART0 bleibt frei |

**Pin-Regeln geprüft:**

- [x] Keine Flash-Pins verwendet (`gpio.6`–`gpio.11`).
- [x] `gpio.34`–`gpio.39` sind **input-only** und werden nur als Eingänge (Endschalter/ADC) genutzt.
- [x] `gpio.12` und `gpio.15` sind Strapping-Pins, auf dem V2.1 aber **fest für den SD-Slot** verdrahtet (wie in der Referenz) → nicht anderweitig belegen.
- [x] UART0 (`gpio.1`/`gpio.3`) bleibt für USB-Konsole/Flashen frei.
- [x] `gpio.32`/`gpio.33` sind **ADC1** → kein Konflikt mit WLAN (ADC2 wäre problematisch).
- [x] `gpio.18` ist ein echtes GPIO (kein I2SO-Pin) und RMT-fähig.

**Freie Reserven (V2.1):** `gpio.5`, `gpio.19`, `gpio.22`, `gpio.23`, `gpio.25`, `gpio.26`, `gpio.27`, `gpio.32`, `gpio.33`, `gpio.39`, `i2so.7`.
Davon sind `gpio.32`/`gpio.33` für die Potis reserviert, `gpio.22` ist der Probe-Eingang und `gpio.39` input-only.

> **Warum I2SO?** Auf dem MKS-DLC32 V2.1 liegen STEP/DIR nicht auf direkten ESP32-GPIOs, sondern hinter einem 74HC595-Schieberegister. Deshalb `stepping.engine: I2S_STATIC` und `i2so.*`-Pins. Die Step-Engine belegt damit **keinen RMT-Kanal**; der LED-Streifen bekommt Kanal 6.

> **`board:` ist nur ein Anzeige-Label.** In diesem Firmware-Fork wird der Wert beim Boot geloggt, aber nicht zur Pin-Validierung benutzt. Verbindlich sind ausschließlich die expliziten Pins in `config.yaml`.

---

## 3. Motortreiber (TMC2209 Standalone)

- Beide Treiber sitzen auf den **X/Y-Steckplätzen** des V2.1 und werden über `i2so.1/2` (X) bzw. `i2so.5/6` (Y) angesteuert.
- **Enable** läuft gemeinsam über `i2so.0`. TMC2209-EN ist active-low (Low = ein); FluidNC schreibt „disable“ als logisch 1, daher **kein `:low`** in der Config.
- **Microstepping per Jumper** (MS1/MS2): Stufe im Meeting/beim Aufbau festlegen und hier + in `config.yaml` dokumentieren. In FluidNC bleiben `ms1_pin`/`ms2_pin`/`ms3_pin` auf `NO_PIN`.
- **Kein UART:** Der V2.1-Referenzbetrieb nutzt `uart1` auf `gpio.19`/`gpio.18`; `gpio.18` ist bei uns der LED-Datenpin. Damit entfallen TMC2209-UART, StallGuard und Stromauslesen.
- **Treiberstrom** über Vref bzw. Sense-Widerstände einstellen (Werte offen). Kühlkörper und Luftstrom vorsehen.

---

## 4. LEDs (SEZO WS2812B ECO)

| Feld | Wert |
|---|---|
| Typ | SEZO WS2812B ECO (WS2812E), individuell adressierbar |
| Länge / Anzahl | 1 m / **60 LEDs** |
| Versorgung | **DC 5 V** |
| Farbordnung | **GRB** (`color_order: GRB`) |
| Datenpin | **`gpio.18`** |
| Konfiguration | `num_leds: 60`, `frame_ms: 33` (~30 fps) |

**Elektronik-Hinweise:**

- **Strombedarf:** 60 × WS2812B × ca. 60 mA ≈ **3,6 A** bei 5 V (Volllast, alle LEDs weiß). Netzteil/Step-Down **≥ 5 A** dimensionieren, eigene Leitung, **Sicherung** (z. B. 5 A) und gemeinsame Masse mit dem Controller.
- **Eigene Versorgung:** Der LED-Streifen darf die Logik-/Motorversorgung nicht abschalten. Eigenes 5-V-Netzteil oder separater Step-Down.
- **Datenpegel:** 3,3 V → 5 V kann bei kurzen Leitungen funktionieren; **Level-Shifter prüfen**. Zusätzlich 330–470 Ω in Reihe am Datenpin und 1000 µF Elko nahe am Streifen empfohlen.
- **Kein WLED, kein zweiter Controller:** Die LED-Engine läuft direkt auf dem ESP32 (RMT).

---

## 5. Potis & freie Analog-Pins

**Festgelegte Funktion:**

| Poti | Funktion | Vorgesehener Pin | Status |
|---|---|---|---|
| Poti 1 | **LED-Helligkeit** | `gpio.32` (ADC1) | ADC-Code implementiert, auf Test-ESP32 geflasht; Poti noch nicht verdrahtet (Eingang offen) |
| Poti 2 | **Feedrate-Override** | `gpio.33` (ADC1) | ADC-Code implementiert, auf Test-ESP32 geflasht; Poti noch nicht verdrahtet (Eingang offen) |

**Warum diese Pins?**

- Nur **ADC1** (`gpio.32`–`gpio.39`) ist parallel zu WLAN nutzbar. **ADC2** (`gpio.0/2/4/12–15/25–27`) wird von der WLAN-Funktion belegt und ist als Poti-Eingang ungeeignet.
- Auf dem V2.1 sind von ADC1 frei zugänglich: **`gpio.32`** (TTL-Header), **`gpio.33`** (Makro-Header) und **`gpio.39`** (input-only, kein Pull-Up). `gpio.34`/`35`/`36` sind Endschalter-Eingänge, `gpio.37`/`38` sind nicht herausgeführt.
- **`gpio.33` ist in der V2.1-Referenz der Makro-Taster** (`macro0_pin: gpio.33:pu:low`). Für Poti 2 muss `macro0_pin` deshalb auf `NO_PIN` stehen — im Makro-Header sitzt außerdem ein Pull-Up, der für eine saubere ADC-Messung entfernt/umgangen werden muss.
- **`gpio.32` ist der Laser-/TTL-Ausgang** des V2.1. Die Beschaltung (Treiberstufe, Serienwiderstand, Pull-Up) im MKS-Schaltplan prüfen und den ADC-Abgriff ggf. **vor** der Treiberstufe abnehmen.

**Elektronik & Software:**

- Poti-Enden an **3,3 V und GND**, Schleifer an den ADC-Pin. **Niemals 5 V** an die ADC-Eingänge. 10-kΩ-Linear-Poti empfohlen, 100 nF vom Schleifer nach GND gegen Störungen.
- Die Firmware liest `analog0_pin`/`analog1_pin` der `user_inputs` weiterhin **nur digital** (`UserInputs.cpp`: „analog pins are read the same as digital“). Die Potis laufen deshalb über die **eigene Sektion `analog_controls:`** (`AnalogControls`, `src/firmware/FluidNC/src/Machine/AnalogControls.cpp`) mit `analogReadMilliVolts()`, Mittelwertbildung und Deadband.
- In der produktiven `config.yaml` stehen die Potis noch auf `NO_PIN`, bis die Elektronik (Pull-Ups/Treiberstufe) am V2.1 geprüft ist. In `hardware/fluidnc/config_dev_esp32.yaml` sind `gpio.32`/`gpio.33` bereits aktiv.
- Der Code deaktiviert keine Pull-Ups im Treiber; boardseitige Pull-Ups müssen ggf. **hardwaremäßig** entfernt/umgangen werden. Die ADC-Dämpfung ist auf `ADC_11db` (Messbereich ca. 0–3100 mV) festgelegt.
- Alternativ steht `gpio.39` als ADC1-Reserve bereit (input-only, kein interner Pull-Up).

---

## 6. SD-Karte

- **Integrierter microSD-Slot** des MKS-DLC32 V2.1 (kein externer Adapter).
- **SPI-Anbindung:** MISO `gpio.12`, MOSI `gpio.13`, SCK `gpio.14`, CS `gpio.15`.
- **8 MHz**, **FAT32**, `card_detect_pin: NO_PIN` (wie in beiden Referenz-Configs).
- Die SD-Karte ist **Pflicht**: Muster (`/patterns/*.thr`), Playlists (`/playlists/*.txt`) und Clear-Muster liegen dort.
- **Kartengröße noch offen.** Die Referenzbibliothek belegt ca. 580 MB → 8/16/32 GB (FAT32) sind ausreichend; Größe/Marke im Meeting bestätigen.

---

## 7. Strom, Masse & Sicherheit

- **Logik:** 5 V über USB bzw. Board-Eingang; 3,3-V-Logikpegel.
- **Motoren:** Treiberspannung (12/24 V) gemäß TMC2209-Auslegung; Strom pro Treiber begrenzen.
- **Gemeinsame Masse** zwischen Logik, Treibern und LED-Versorgung.
- **Not-Aus:** ⚠️ noch offen. Ein Hardware-Not-Aus muss den **Motorstrom** abschalten, unabhängig von der Firmware. Ein optionaler Meldekontakt (`control/estop_pin`) ersetzt ihn nicht.
- **Endschalter:** ⚠️ Homing-Verfahren noch offen. Die V2.1-Eingänge sind boardseitig beschaltet; `gpio.34`–`39` haben **keine internen Pull-Ups** → Beschaltung im MKS-Schaltplan prüfen.
- **`soft_limits: false`:** Die Software begrenzt den Verfahrweg nicht. Mechanische Endanschläge und Not-Aus sind Pflicht.

---

## 8. Offene Hardware-Punkte

| Punkt | Status | Zuständig |
|---|---|---|
| Homing: Sensor/Endschalter oder Crash gegen Anschlag | **offen** (Team-Meeting) | Mechanik + Elektronik |
| Endschalter-Typ (NO/NC), Montage, Pull-Up-Beschaltung | offen | Elektronik |
| Not-Aus: Beschaltung, Ort, Wirkung | **offen** (Team-Meeting) | Elektronik + alle |
| Poti-Pins `gpio.32`/`gpio.33`: Pull-Ups/Treiberstufe prüfen | offen | Elektronik |
| ADC-Erweiterung in der C++-Firmware | implementiert, Test auf Einzel-ESP32 ausstehend | Software |
| TMC2209: Microstepping-Jumper und Strom (Vref) | offen | Elektronik |
| SD-Kartengröße / FAT32 | offen (kurz im Meeting) | Elektronik + Software |
| LED-Netzteil, Sicherung, Level-Shifter, Serienwiderstand | offen | Elektronik |
| API-Passwort | **offen** (Team-Meeting) | Software |
| Lizenz / GPLv3-Freigabe | **offen** (Team-Meeting) | alle |

---

## 9. Verweise

- [`hardware/fluidnc/config.yaml`](./fluidnc/config.yaml) — verbindliche FluidNC-Konfiguration (Pins, Pegel, Achsen, LEDs).
- [`docs/SPEZIFIKATION_TODO.md`](../docs/SPEZIFIKATION_TODO.md) — Checklisten, offene Werte und Entscheidungsprotokoll.
- [`docs/SYSTEM_ARCHITEKTUR.md`](../docs/SYSTEM_ARCHITEKTUR.md) — Systemüberblick, Schnittstellen, Pin-Referenz.
- [`docs/SOURCES.md`](../docs/SOURCES.md) — Quellenbelege (`DW-FW-012` = V2.1-Referenz, `DW-FW-013` = MAX-Referenz).
- `hardware/schematics/` — eigentliche Schaltpläne (folgen).

> **Belegpflicht:** Die hier dokumentierten Pin-Werte und Board-Eigenschaften sind aus der MKS-DLC32-V2.1-Referenz abgeleitet (`original-source/dune-weaver-firmware/config_dwg_thetarho.yaml`). Sobald eigener Code oder eigene Schaltpläne entstehen, gilt zusätzlich `AGENTS.md` Abschnitt 3 (Quellenkommentar + Eintrag in `docs/SOURCES.md`).
