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
| Motortreiber | **2 × TMC2209 Standalone** | 1/16 Microsteps per Jumper, kein UART (der LED-Pin belegt `uart1`); Vref noch anpassen |
| LED-Streifen | **SEZO WS2812B ECO (WS2812E)**, 1 m, 60 LEDs, 5 V, GRB | ca. 3,6 A bei Volllast; eigenes Netzteil + 74AHCT125 |
| Speicher | integrierter microSD-Slot | SPI, FAT32, 8 MHz; 16 oder 32 GB |
| Bedienung | 2 Potentiometer | Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override |
| Firmware | FluidNC v3.9.5, Branch `thr-kinematics` | Build-Env `sandtable`, `min_littlefs.csv` |
| Client | ausschließlich eigene Web-App | siehe `software.md` |

Das `board:`-Label in der Config ist in diesem Fork nur Anzeige; Pins werden
ausschließlich explizit in der Config konfiguriert.

### Stromversorgung / erste Inbetriebnahme

- **USB versorgt das Board nicht.** Für UART, Flash und alle drei Power-LEDs
  ist extern **12–24 V DC** nötig; ohne diese Spannung erscheint auch kein
  COM-Port. Quelle: offizielles MKS-DLC32-Handbuch
  (<https://github.com/makerbase-mks/MKS-DLC32>).
- Stromeingang ist die runde Buchse **„Power 12/24V Fuse Input“** (DC-007B,
  2,1 mm, Innenkontakt = Plus). Die mit „12/24 V“ beschrifteten Stifte an den
  Laser-/CNC-Anschlüssen sind **Ausgänge** (V = durchgeschaltete
  Eingangsspannung) und dürfen nicht gespeist werden. Der Anschluss
  „External power switch“ ist ebenfalls **kein** Stromeingang.
- Nach dem Einschalten müssen **VIN**, **5 V** und **3,3 V** leuchten. Bleibt
  eine LED aus: sofort trennen und Kurzschluss bzw. Polung prüfen.
- Am konkreten Board: Die mit **„+12~24V-“** beschrifteten Stifte zwischen
  Z-Motor und `S-TTL-VIN` sind Ausgänge; die Buchse **„Power 12–24V“** links
  der USB-Buchse ist der Eingang.

## 2. Pin- und Pegel-Abgleich

Die Werte stehen nur in `config.yaml`. Hier wird geprüft, ob Doku, Schaltplan
und Config zusammenpassen:

- [ ] Jeder Pin im Schaltplan hat einen Eintrag in `config.yaml`.
- [ ] Jeder Pin in `config.yaml` existiert im Schaltplan.
- [ ] Aktive Pegel (`:low`, `:high`, `:pu`, `:pd`) stimmen überein.
- [ ] Endschalter-Logik (NO/NC) ist in beiden Dokumenten gleich beschrieben.
- [ ] SD-Card-Detect ist `NO_PIN`.
- [ ] LED-Datenpin ist ein echtes GPIO (kein I2SO-Pin, kein geteiltes Endschalter-Netz).
- [ ] Poti-Eingänge (`analog_controls`) sind frei von störenden Pull-Ups und als ADC1 nutzbar (Poti 1 = EXP1 Pin 8, Poti 2 = Z−-Header mit Spannungsteiler).
- [ ] Not-Aus ist geprüft und funktioniert unabhängig von der Software (Übergang: Netzschalter).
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

- [x] Homing-Methode: **Crash/Anschlag** (Entscheidung Nr. 3 in `entscheidungen.md`)
- [x] Mittelanschlag: **stabil** (Prototyp-Check) — vor jeder Fahrt trotzdem Sichtprüfung
- [ ] Falls Crash-Homing: `ThetaOffset`: ______ ° (Wert wird bei der nächsten Referenzfahrt wirksam)
- [ ] Homing-Richtung X / Y: ☐ positiv ☐ negativ / ☐ positiv ☐ negativ
- [ ] Homing-Geschwindigkeit: Crash-Home fährt laut `Protocol.cpp` mit **200 mm/min**
- [ ] Crash-Homing-Weg: X ______ mm · Y ______ mm
- [ ] Pull-Off (`pulloff_mm`): ______ mm (Referenz 2)
- [ ] Referenzwinkel θ nach Homing: ______ °
- [ ] Auto-Home beim Boot (`startup_line0`): **nein** — bewusst auskommentiert, erst manuell testen
- [ ] Homing nach Stromausfall: **nur auf Knopfdruck**
- [ ] **Vor dem ersten Homing `max_travel_mm` Y von Platzhalter 1.1 auf den echten ρ-Weg setzen** (Crash-Home nutzt `$J=G91 Y-<max_travel_mm> F200`); X (7 mm) ebenfalls prüfen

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
- [x] Microstepping-Stufe per Jumper: **1/16** (MS1/MS2 HIGH) — entschieden
- [ ] Kühlung/Lüfter: ______

## 5. LEDs

Typ, Anzahl, Farbordnung und Datenpin stehen in `config.yaml`. Elektrisch gilt:

- 5 V, 60 LEDs, ca. 3,6 A bei Volllast (Mischbetrieb meist < 1,5 A).
- **Eigenes 5-V-Netzteil (mind. 3–4 A) mit 4-A-Sicherung**; die LEDs dürfen die Logik nicht abschalten.
- Gemeinsame Masse mit dem Controller.
- **74AHCT125 Level-Shifter** (3,3-V-Logik → 5-V-Datenpegel); 330–470 Ω in Reihe und 1000 µF nahe am Streifen empfohlen.
- [x] Netzteil, Sicherung und Level-Shifter festlegen (Entscheidungsprotokoll Nr. 15).
- [ ] LED-Verhalten Run/Idle/Fehler (`$LED/RunEffect`, `$LED/IdleEffect`): ______

## 6. SD-Karte

Integrierter Slot, SPI, 8 MHz, FAT32, `card_detect_pin: NO_PIN` (siehe
`config.yaml`). Die Karte ist **Pflicht**: Muster `/patterns/*.thr`, Playlists
`/playlists/*.txt`, Clear-Muster, Vorschaubilder und der Web-App-Build (`/web`)
liegen dort.

- [x] Kartengröße: **16 oder 32 GB, FAT32** (ab 64 GB verweigert Windows FAT32) · Marke: offen
- [ ] Gehäuse-Zugang zum Slot: ______

## 7. Potis

Poti 1 = LED-Helligkeit (**gpio.33** = EXP1 Pin 8 / `LCD_RS`), Poti 2 =
Feedrate-Override (**gpio.34** = Z−-Header Pin „S"). Beides sind ADC1-Eingänge;
**gpio.32 wird bewusst nicht verwendet**, weil dort am V2.1 der Laser-TTL-Ausgang
(Treiberstufe) liegt. Die ADC-Auswertung (`analog_controls:`, `AnalogControls`)
ist implementiert und in der Produktiv-Config `hardware/fluidnc/config.yaml`
aktiv. Die mV-Grenzen sind Startwerte (0/3100 mV) und müssen nach dem Aufbau
kalibriert werden; gpio.34 läuft über die 5-V-Eingangskonditionierung des
Endstop-Headers und erreicht daher nicht die vollen 3,3 V. Der Testbereich
beobachtet die Wirkung über `/sand_status.led.brightness` und `.feed_override`
(die Firmware meldet keine rohen ADC-Werte).

- Nur 3,3 V an die ADC-Eingänge, **niemals 5 V**; 10-kΩ-Linearpotis, 100 nF gegen GND.
- 3,3 V und GND vom **I²C-Header** abnehmen, nicht vom „V"-Pin des Z−-Headers (5 V).
- gpio.34 ist frei, weil die Z-Achse eine Dummy-Achse ist (`limit_neg_pin: NO_PIN`);
  die Endschalter bleiben auf gpio.36/35.
- [x] Eingänge laut `config.yaml` (ADC1) festgelegt (Entscheidung Nr. 10).
- [x] `analog_controls:` in `hardware/fluidnc/config.yaml` und `src/firmware/FluidNC/data/config.yaml` identisch (Stand 2026-12-03).
- [x] Potis am V2.1 verdrahten: Poti 1 → gpio.33 (EXP1 Pin 8), Poti 2 → gpio.34 (Z−).
- [ ] Funktion prüfen: Poti 1 muss den App-Regler bzw. `$LED/Brightness` überstimmen, Poti 2 den Feed (10–200 %).
- [ ] Nach dem Verdrahten die mV-Grenzen kalibrieren; bei gpio.34 `feed_max_mv` auf den gemessenen Maximalwert setzen.

## 8. Strom, Not-Aus & Sicherheit

- [ ] Versorgung Logik: ______ V / ______ A
- [ ] Versorgung Motoren: ______ V / ______ A
- [ ] Gemeinsame Masse: ☐ ja ☐ nein
- [x] Not-Aus (Übergang): **Netzschalter** — trennt die Motorversorgung hardwaremäßig; für den Prototyp-Aufbau akzeptiert (Entscheidung Nr. 6)
- [ ] Endgültiger Pilztaster an der Motorversorgung: ☐ offen — fernbedienbar, aber unabhängig von der Firmware
- [ ] Hard-Limits in FluidNC aktivieren: ☐ ja ☐ nein
- `soft_limits: false`: die Software begrenzt den Weg nicht; mechanische Anschläge und Not-Aus sind Pflicht.

Details und Abnahme: `sicherheit.md`.

## 9. Offene Hardware-Punkte

Die hardwarebezogenen offenen Punkte stehen als einzige Liste in
[`entscheidungen.md`](entscheidungen.md), Abschnitt „Noch offen". Die konkreten
Messwerte bleiben oben in Abschnitt 3 als Platzhalter stehen und werden dort
nachgetragen.

## 10. Verweise

- `hardware/fluidnc/config.yaml` — **verbindliche Pin- und Konfigurationsquelle**
- `hardware/fluidnc/config_dev_esp32.yaml` — Testaufbau einzelner ESP32
- `hardware/schematics/` — Schaltpläne (folgen)
- `entscheidungen.md` — Entscheidungsprotokoll
- `quellen.md` — Belege für übernommene Werte (`DW-FW-012`, `DW-FW-013`)
