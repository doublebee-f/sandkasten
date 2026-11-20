# Festgelegtes, offene Punkte & Entscheidungsprotokoll

Kurzstatus fürs Meeting. Technische Details stehen in `architektur.md`,
`hardware.md` und `software.md`; Quellenbelege in `quellen.md`.

## Fünf Punkte zum Mitnehmen

1. Die Firmware ist **headless**: nur HTTP/JSON-API und WLAN-Portal, keine eigene Oberfläche.
2. Raspberry Pi, zweiter ESP32 und WLED entfallen; alles läuft auf einem ESP32.
3. 4 MB Flash sind das Minimum; das Image ist zu ca. 86 % gefüllt.
4. Kein WebSocket im Sandtable-Build; Steuerung per HTTP, Status per Polling (~1 Hz).
5. `soft_limits: false` und **`ok` ≠ fertig** — fertig ist erst `state = Idle` in `/sand_status`.

## Noch offen

| Thema | Optionen / nächster Schritt |
|---|---|
| Homing | Sensor/Endschalter vs. Crash gegen Anschlag |
| Not-Aus | Beschaltung, Ort, Wirkung — muss Motorstrom hardwaremäßig abschalten |
| API-Passwort | `$Sand/Password` setzen oder offen lassen |
| Lizenz / GPLv3 | Nur Konzepte, GPL-3.0 akzeptieren oder kommerzielle Lizenz prüfen |
| SD-Karte | 8/16/32 GB, FAT32 bestätigen |
| Poti-Hardware | Pins laut `config.yaml` prüfen, mV-Grenzen kalibrieren |
| Mechanik | Alle `TODO MECHANIK`-Werte vermessen und Kalibrierprotokoll füllen |
| Abnahme | Kriterien, Referenzmuster, Verantwortliche festlegen |

## Entscheidungsprotokoll

| # | Thema | Entscheidung | Entscheider | Datum |
|---|---|---|---|---|
| 1 | Board | **MKS-DLC32 V2.1** (ESP32-WROOM, 4 MB), I2SO, integrierter microSD-Slot | Team | |
| 2 | LED-Streifen | **SEZO WS2812B ECO, 1 m, 60 LEDs, 5 V, GRB**; eigenes 5-V-Netzteil, Sicherung, Level-Shifter prüfen | Team | |
| 3 | Homing | **Offen** — Abstimmung im Team-Meeting | – | |
| 4 | Motortreiber | **TMC2209 Standalone** auf X/Y (nur STEP/DIR/EN), Microstepping per Jumper, kein UART | Team | |
| 5 | SD-Karte | Integrierter Slot, SPI laut `config.yaml`, `card_detect_pin: NO_PIN`, 8 MHz, FAT32. Größe offen | Team | |
| 6 | Not-Aus | **Offen** — Hardware-Not-Aus muss den Motorstrom abschalten | – | |
| 7 | Client | **Ausschließlich eigene Web-App**, TypeScript + React + Vite, browser-only, UI Deutsch | Team | |
| 8 | API-Passwort | **Offen** — Abstimmung im Team-Meeting | – | |
| 9 | Lizenz / Code-Übernahme | **Offen**; `src/firmware/` liegt als GPLv3-Arbeitskopie vor (privater Eigenbau) | – | |
| 10 | Potis | Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override; ADC-Code implementiert, Hardware noch offen | Team | |

**Teilnehmer:** ______________________________  
**Datum:** ______________  
**Nächster Termin:** ______________
