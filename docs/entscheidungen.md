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

| Thema | Optionen / nächster Schritt | Zuständig | Priorität |
|---|---|---|---|
| Homing | Sensor/Endschalter vs. Crash gegen Anschlag; Nullpunkt nach Stromausfall | Mechanik + Elektronik | offen (Team-Meeting) |
| Endschalter | Typ (NO/NC), Montage und Beschaltung — hängt von der Homing-Wahl ab | Elektronik | offen (Team-Meeting) |
| Verfahrwege / Anschläge | Grenzen vermessen, mechanische Anschläge festlegen | Mechanik | offen (Team-Meeting) |
| Signalfestlegung | Schaltplan ↔ `config.yaml` widerspruchsfrei abgleichen | Elektronik | offen (Team-Meeting) |
| Not-Aus | Beschaltung, Ort, Wirkung — muss Motorstrom hardwaremäßig abschalten | Elektronik + alle | offen (Team-Meeting) |
| Sicherheitskonzept | Not-Aus + mechanische Endanschläge + Strombegrenzung; Verantwortliche festlegen | Elektronik + alle | offen (Team-Meeting) |
| TMC2209 | Microstepping-Stufe und Strom (Vref/Sense) einstellen | Elektronik | offen (Team-Meeting) |
| LED-Versorgung | Eigenes Netzteil, Sicherung, Level-Shifter prüfen | Elektronik | offen (Team-Meeting) |
| API-Passwort | `$Sand/Password` setzen oder offen lassen | Team | offen (Team-Meeting) |
| Lizenz / GPLv3 | Nur Konzepte, GPL-3.0 akzeptieren oder kommerzielle Lizenz prüfen | Team | offen (Team-Meeting) |
| SD-Karte | 8/16/32 GB, FAT32 bestätigen | Elektronik + Software | offen (Team-Meeting) |
| Poti-Hardware | Pins laut `config.yaml` prüfen, mV-Grenzen kalibrieren | Elektronik | offen (Team-Meeting) |
| Mechanik | Alle `TODO MECHANIK`-Werte vermessen und Kalibrierprotokoll füllen | Mechanik | offen (Team-Meeting) |
| Abnahme | Kriterien, Referenzmuster, Verantwortliche festlegen | alle | offen (Team-Meeting) |
| Achs-Benennung | X = θ (Rotation), Y = ρ (Radial) in Doku, Code, Schaltplan und `config.yaml` vereinheitlichen | Mechanik + Software | offen (Team-Meeting) |
| Basis-URL / Hostname | Feste IP oder mDNS, Tischname festlegen | Software | offen (Team-Meeting) |
| Timeouts / Backoff | HTTP-Zeiten, Retry-Regel, 503-Backoff festlegen | Software | offen (Team-Meeting) |

## Entscheidungsprotokoll

| # | Thema | Entscheidung | Entscheider | Datum | Priorität |
|---|---|---|---|---|---|
| 1 | Board | **MKS-DLC32 V2.1** (ESP32-WROOM, 4 MB), I2SO, integrierter microSD-Slot | Team | offen (Team-Meeting) | — |
| 2 | LED-Streifen | **SEZO WS2812B ECO, 1 m, 60 LEDs, 5 V, GRB**; eigenes 5-V-Netzteil, Sicherung, Level-Shifter prüfen | Team | offen (Team-Meeting) | — |
| 3 | Homing | **Offen** — Abstimmung im Team-Meeting | offen (Team-Meeting) | offen (Team-Meeting) | offen (Team-Meeting) |
| 4 | Motortreiber | **TMC2209 Standalone** auf X/Y (nur STEP/DIR/EN), Microstepping per Jumper, kein UART | Team | offen (Team-Meeting) | — |
| 5 | SD-Karte | Integrierter Slot, SPI laut `config.yaml`, `card_detect_pin: NO_PIN`, 8 MHz, FAT32. Größe offen | Team | offen (Team-Meeting) | — |
| 6 | Not-Aus | **Offen** — Hardware-Not-Aus muss den Motorstrom abschalten | offen (Team-Meeting) | offen (Team-Meeting) | offen (Team-Meeting) |
| 7 | Client | **Ausschließlich eigene Web-App**, TypeScript + React + Vite, browser-only, UI Deutsch | Team | offen (Team-Meeting) | — |
| 8 | API-Passwort | **Offen** — Abstimmung im Team-Meeting | offen (Team-Meeting) | offen (Team-Meeting) | offen (Team-Meeting) |
| 9 | Lizenz / Code-Übernahme | **Offen**; `src/firmware/` liegt als Arbeitskopie vor (privater Eigenbau) | offen (Team-Meeting) | offen (Team-Meeting) | offen (Team-Meeting) |
| 10 | Potis | Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override; ADC-Code implementiert, Hardware noch offen | Team | offen (Team-Meeting) | — |

**Teilnehmer:** offen (Team-Meeting)  
**Datum:** offen (Team-Meeting)  
**Nächster Termin:** offen (Team-Meeting)
