# Hardware

**Pin-Quelle:** Verbindlich ist ausschließlich
[`hardware/fluidnc/config.yaml`](../hardware/fluidnc/config.yaml). Dort stehen
Pins, aktive Pegel, I2SO, SPI, LED- und Poti-Eingänge. Dieses Dokument erklärt
die Bedeutung und die offenen Werte und nennt deshalb **keine Pin-Nummern**.
Schaltpläne in `hardware/schematics/` fehlen noch; die Abgleichpunkte unten
bleiben daher unbehakt, bis die Pläne vorliegen.

## 1. Festgelegte Komponenten

| Komponente | Festlegung | Anmerkung |
|---|---|---|
| Controller | **MKS-DLC32 V2.1** | ESP32-WROOM, 4 MB Flash, I2SO-Schieberegister, integrierter microSD-Slot |
| Motortreiber | **2 × TMC2209 Standalone** | Microstepping per Jumper, kein UART (der LED-Pin belegt `uart1`) |
| LED-Streifen | **SEZO WS2812B ECO (WS2812E)**, 1 m, 60 LEDs, 5 V, GRB | ca. 3,6 A bei Volllast |
| Speicher | integrierter microSD-Slot | SPI, FAT32, 8 MHz; Kartengröße noch offen |
| Bedienung | 2 Potentiometer | Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override |
| Firmware | FluidNC v3.9.5, Branch `thr-kinematics` | Build-Env `sandtable`, `min_littlefs.csv` |
| Client | ausschließlich eigene Web-App | siehe `software.md` |

Das `board:`-Label in der Config ist in diesem Fork nur Anzeige; Pins werden
ausschließlich explizit in der Config konfiguriert.

## 2. Pin- und Pegel-Abgleich

Die Werte stehen nur in `config.yaml`. Hier wird geprüft, ob Doku, Schaltplan
und Config zusammenpassen:

- [ ] Jeder Pin im Schaltplan hat einen Eintrag in `config.yaml`.
- [ ] Jeder Pin in `config.yaml` existiert im Schaltplan.
- [ ] Aktive Pegel (`:low`, `:high`, `:pu`, `:pd`) stimmen überein.
- [ ] Endschalter-Logik (NO/NC) ist in beiden Dokumenten gleich beschrieben.
- [ ] SD-Card-Detect ist `NO_PIN`.
- [ ] LED-Datenpin ist ein echtes GPIO (kein I2SO-Pin, kein geteiltes Endschalter-Netz).
- [ ] Poti-Eingänge (`analog_controls`) sind frei von störenden Pull-Ups und als ADC1 nutzbar.
- [ ] Not-Aus ist geprüft und funktioniert unabhängig von der Software.
- [ ] Pinout ist mit Datum und Verantwortlichem versioniert.

Geprüft und festgelegt: keine Flash-Pins, nur-Eingangs-Pins entsprechend Board-Datenblatt,
UART0 frei für USB, ADC1 für die Potis, LED-Pin RMT-fähig. Die V2.1-Referenz
(`DW-FW-012`, siehe `quellen.md`) war die Vorlage; abweichend davon sind
`macro0_pin: NO_PIN`, 60 GRB-LEDs und die beiden Potis.

## 3. Mechanik & ThetaRho

### 3.1 Motoren & Übersetzung

- [ ] Schrittwinkel Motor X (θ): ______ ° (typisch 1,8° = 200 Vollschritte)
- [ ] Schrittwinkel Motor Y (ρ): ______ °
- [ ] Microstepping X / Y (Jumper): ______ / ______
- [ ] Getriebe-/Riemenübersetzung X / Y: ______ / ______
- [ ] Weg pro Motorumdrehung X / Y: ______ mm/U / ______ mm/U
- [ ] `steps_per_mm` X / Y (berechnet): ______ / ______ steps/mm
- [ ] Umkehrspiel (Backlash): ______ mm (oder „vernachlässigbar")

### 3.2 Kinematik-Werte in `config.yaml`

Diese fünf Werte stehen unter `kinematics: ThetaRho:` und ersetzen die frühere
Umrechnung im Host *(DW-FW-005, DW-FW-012)*. Aktuell sind es Platzhalter.

- [ ] `theta_mm_per_rev`: ______ mm/U (Referenz 50)
- [ ] `rho_mm`: ______ mm (Referenz 20)
- [ ] `gear_ratio`: ______ (Referenz 6,25)
- [ ] `invert_coupling`: ☐ false ☐ true
- [ ] `default_feed_mm_per_min`: ______ mm/min (Referenz 100)
- [ ] Kopplungsformel geprüft: `coupling = steps_per_mm_X / (gear_ratio · steps_per_mm_Y)` → Ergebnis: ______

### 3.3 Geometrie & Verfahrwege

- [ ] Tischdurchmesser / Sandfläche: ______ mm
- [ ] Maximaler Kugelradius (Randabstand einplanen): ______ mm
- [ ] `max_travel_mm` X / Y: ______ mm / ______ mm
- [ ] Mechanische Endanschläge: ______

### 3.4 Homing & Referenz

- [ ] Homing-Methode: ☐ Sensor/Endschalter ☐ Crash/Anschlag — **offen**
- [ ] Falls Crash-Homing: `ThetaOffset`: ______ °
- [ ] Homing-Richtung X / Y: ☐ positiv ☐ negativ / ☐ positiv ☐ negativ
- [ ] Homing-Geschwindigkeit X / Y (Suchlauf/Feinlauf): ______ / ______ mm/min
- [ ] Crash-Homing-Weg: X ______ mm · Y ______ mm
- [ ] Pull-Off (`pulloff_mm`): ______ mm (Referenz 2)
- [ ] Referenzwinkel θ nach Homing: ______ °
- [ ] Auto-Home beim Boot (`startup_line0`): ☐ ja ☐ nein — aktuell bewusst auskommentiert
- [ ] Homing nach Stromausfall: ☐ immer automatisch ☐ nur auf Knopfdruck

### 3.5 Geschwindigkeit & Dynamik

- [ ] `max_rate_mm_per_min` X / Y: ______ / ______ mm/min (Referenz 500)
- [ ] `acceleration_mm_per_sec2` X / Y: ______ / ______ mm/s² (Referenz 40)
- [ ] Zulässige Dauerbelastung Motor: ______ A

### 3.6 Kalibrierung

Vorgehen: definierten Weg fahren → Ist-Weg messen → Korrekturfaktor = Soll/Ist →
`steps_per_mm` nachziehen → wiederholen. Danach die Werte in `config.yaml`
eintragen und hier dokumentieren.

- [ ] Kalibrierverfahren festgelegt: ______
- [ ] Testweg und Messmittel: ______ mm, ______
- [ ] Zulässige Abweichung: ______ mm auf ______ mm
- [ ] Wer kalibriert und dokumentiert: ______

| Datum | Achse | Soll (mm) | Ist (mm) | Faktor | Neuer `steps_per_mm` | Wer |
|---|---|---|---|---|---|---|
| | X | | | | | |
| | Y | | | | | |

## 4. Motortreiber

TMC2209 im Standalone-Betrieb auf den X/Y-Steckplätzen; STEP/DIR/Enable laufen
über das I2SO-Schieberegister (siehe `config.yaml`). shared Enable ist active-low
und deshalb ohne Invertierung konfiguriert.

- [ ] Treiberstrom (RMS/Peak): ______ A / ______ A (Vref/Sense, Kühlung beachten)
- [ ] Microstepping-Stufe per Jumper: ______ (z. B. 1/16)
- [ ] Kühlung/Lüfter: ______

## 5. LEDs

Typ, Anzahl, Farbordnung und Datenpin stehen in `config.yaml`. Elektrisch gilt:

- 5 V, 60 LEDs, ca. 3,6 A bei Volllast.
- **Eigenes, abgesichertes Netzteil** (≥ 5 A); die LEDs dürfen die Logik nicht abschalten.
- Gemeinsame Masse mit dem Controller.
- Pegelwandler 3,3 V → 5 V prüfen; 330–470 Ω in Reihe und 1000 µF nahe am Streifen empfohlen.
- [ ] Netzteil, Sicherung, Level-Shifter und Serienwiderstand festlegen.
- [ ] LED-Verhalten Run/Idle/Fehler (`$LED/RunEffect`, `$LED/IdleEffect`): ______

## 6. SD-Karte

Integrierter Slot, SPI, 8 MHz, FAT32, `card_detect_pin: NO_PIN` (siehe
`config.yaml`). Die Karte ist **Pflicht**: Muster `/patterns/*.thr`, Playlists
`/playlists/*.txt`, Clear-Muster und Vorschaubilder liegen dort.

- [ ] Kartengröße/Marke: ______ GB, ______ · FAT32 bestätigen ☐
- [ ] Gehäuse-Zugang zum Slot: ______

## 7. Potis

Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override. Die ADC-Auswertung
(`analog_controls:`, `AnalogControls`) ist implementiert und auf dem Test-ESP32
geflasht; in der Produktiv-Config stehen die Eingänge noch auf `NO_PIN`.

- Nur 3,3 V an die ADC-Eingänge, **niemals 5 V**; 10-kΩ-Linearpotis, 100 nF gegen GND.
- [ ] Pins laut `config.yaml` auf störende Pull-Ups/Treiberstufen prüfen.
- [ ] Nach dem Verdrahten die mV-Grenzen beider Potis kalibrieren.
- [ ] Potis am V2.1 verdrahten.

## 8. Strom, Not-Aus & Sicherheit

- [ ] Versorgung Logik: ______ V / ______ A
- [ ] Versorgung Motoren: ______ V / ______ A
- [ ] Gemeinsame Masse: ☐ ja ☐ nein
- [ ] Not-Aus: ☐ offen — muss den **Motorstrom hardwaremäßig** abschalten, unabhängig von der Firmware
- [ ] Hard-Limits in FluidNC aktivieren: ☐ ja ☐ nein
- `soft_limits: false`: die Software begrenzt den Weg nicht; mechanische Anschläge und Not-Aus sind Pflicht.

Details und Abnahme: `sicherheit.md`.

## 9. Offene Hardware-Punkte

| Punkt | Status | Zuständig |
|---|---|---|
| Homing: Sensor/Anschlag | offen (Team-Meeting) | Mechanik + Elektronik |
| Endschalter-Typ (NO/NC), Montage, Beschaltung | offen | Elektronik |
| Not-Aus: Beschaltung, Ort, Wirkung | offen (Team-Meeting) | Elektronik + alle |
| Poti-Pins prüfen und kalibrieren | offen | Elektronik |
| TMC2209: Microstepping und Strom (Vref) | offen | Elektronik |
| SD-Kartengröße/FAT32 | offen | Elektronik + Software |
| LED-Netzteil, Sicherung, Level-Shifter | offen | Elektronik |
| Mechanikwerte und Kalibrierung | offen | Mechanik |

## 10. Verweise

- `hardware/fluidnc/config.yaml` — **verbindliche Pin- und Konfigurationsquelle**
- `hardware/fluidnc/config_dev_esp32.yaml` — Testaufbau einzelner ESP32
- `hardware/schematics/` — Schaltpläne (folgen)
- `entscheidungen.md` — Entscheidungsprotokoll
- `quellen.md` — Belege für übernommene Werte (`DW-FW-012`, `DW-FW-013`)
