# Festgelegtes, offene Punkte & Entscheidungsprotokoll

Kurzstatus fürs Meeting. Technische Details stehen in `architektur.md`,
`hardware.md` und `software.md`; Quellenbelege in `quellen.md`.

## Punkte zum Mitnehmen

1. Die Firmware ist **headless**: nur HTTP/JSON-API und WLAN-Portal, keine eigene Oberfläche.
2. Raspberry Pi, zweiter ESP32 und WLED entfallen; alles läuft auf einem ESP32.
3. 4 MB Flash sind das Minimum; das Image ist zu ca. 86 % gefüllt.
4. Kein WebSocket im Sandtable-Build; Steuerung per HTTP, Status per Polling (~1 Hz).
5. Erreichbarkeit über **mDNS `sandtisch.local`**; HTTP-Timeout 2000 ms mit Backoff, **kein API-Passwort**.
6. **GPL-3.0 akzeptiert**, SD-Karte **16/32 GB FAT32**, Achsen **X = θ / Y = ρ**.
7. `soft_limits: false` und **`ok` ≠ fertig** — fertig ist erst `state = Idle` in `/sand_status`.

## Noch offen

Von den ursprünglich 17 offenen Punkten sind **10 entschieden** (siehe Protokoll).
Die restlichen sind zu **5 echten Meeting-Themen** gebündelt:

| Thema | Zu klären / nächster Schritt | Zuständig | Priorität |
|---|---|---|---|
| Homing & Endschalter | Sensor (NO/NC, Hall, Mikroschalter) oder Crash gegen Anschlag? Sensorless ist ungenauer und belastet die Mechanik; besonders für die ρ-Achse relevant, da θ oft ohne Endpunkt durchdrehen kann | Mechanik + Elektronik | offen (Team-Meeting) |
| Not-Aus | Ort des Pilztasters und Wirkung: nur 12/24-V-Motorversorgung trennen (empfohlen — ESP32 bleibt für Statusmeldungen online) oder gesamtes System? | Elektronik + alle | offen (Team-Meeting) |
| Verfahrwege / Anschläge | Grenzen aus dem CAD-/Mechanikaufbau vermessen, mechanische Anschläge festlegen (`TODO MECHANIK`) | Mechanik | offen (Team-Meeting) |
| Sicherheitskonzept | Wer zeichnet für Elektrik/Not-Aus und für die Mechanik-Abnahme verantwortlich? | alle | offen (Team-Meeting) |
| Abnahmekriterien | Welche Testmuster (z. B. Spirale, Stern, Dauerlauf) müssen fehlerfrei laufen? | alle | offen (Team-Meeting) |

## Entscheidungsprotokoll

| # | Thema | Entscheidung | Entscheider | Datum | Priorität |
|---|---|---|---|---|---|
| 1 | Board | **MKS-DLC32 V2.1** (ESP32-WROOM, 4 MB), I2SO, integrierter microSD-Slot | Team | 2026-11-20 | — |
| 2 | LED-Streifen | **SEZO WS2812B ECO, 1 m, 60 LEDs, 5 V, GRB**, ca. 3,6 A bei Volllast | Team | 2026-11-20 | — |
| 3 | Homing | Offen — Sensor vs. Crash; Endschalter hängt davon ab | offen (Team-Meeting) | offen (Team-Meeting) | offen (Team-Meeting) |
| 4 | Motortreiber | **TMC2209 Standalone** auf X/Y (nur STEP/DIR/EN), **1/16 Microsteps per Jumper** (MS1/MS2 HIGH), kein UART; nur Treiberstrom (Vref) später an die Motoren anpassen | Team | 2026-11-20 | — |
| 5 | SD-Karte | Integrierter Slot, SPI laut `config.yaml`, `card_detect_pin: NO_PIN`, 8 MHz, **16 oder 32 GB, FAT32** | Team | 2026-11-20 | — |
| 6 | Not-Aus | Offen — Hardware-Not-Aus muss den Motorstrom abschalten | offen (Team-Meeting) | offen (Team-Meeting) | offen (Team-Meeting) |
| 7 | Client | **Ausschließlich eigene Web-App**, TypeScript + React + Vite, browser-only, UI Deutsch | Team | 2026-11-20 | — |
| 8 | API-Passwort | **Kein Passwort** — `$Sand/Password` bleibt offen im abgeschotteten lokalen WLAN | Team | 2026-11-20 | — |
| 9 | Lizenz / Code-Übernahme | **GPL-3.0 akzeptieren** für die Firmware-Basis; privater Eigenbau / Hochschulprojekt, kein kommerzieller Vertrieb geplant | Team | 2026-11-20 | — |
| 10 | Potis | Poti 1 = LED-Helligkeit, Poti 2 = Feedrate-Override; ADC-Code implementiert. Eingänge laut `config.yaml` (ADC1), mV-Grenzen (0–3300 mV) nach dem Verdrahten kalibrieren | Team | 2026-11-20 | — |
| 11 | Achs-Benennung | **X = θ (Rotation), Y = ρ (Radial)** verbindlich in Doku, Code, Schaltplan und `config.yaml` | Team | 2026-11-20 | — |
| 12 | Basis-URL / Hostname | **mDNS `sandtisch.local`** als Standard, optionale feste IP im Router als Fallback | Team | 2026-11-20 | — |
| 13 | Timeouts / Backoff | **2000 ms** HTTP-Timeout; bei HTTP 503 oder Timeout **exponentieller Backoff 500 ms → 1 s → 2 s**, maximal **3 Retries** | Team | 2026-11-20 | — |
| 14 | Signalfestlegung | Pinout ist durch das Board (MKS-DLC32 V2.1, I2SO) hardwareseitig fixiert; verbindlich ist ausschließlich `config.yaml`, der Schaltplan wird abgeglichen | Team | 2026-11-20 | — |
| 15 | LED-Versorgung | **Eigenes 5-V-Netzteil (mind. 3–4 A), 4-A-Sicherung und 74AHCT125 Level-Shifter** (3,3-V-Logik → 5-V-Datenpegel); gemeinsame Masse | Team | 2026-11-20 | — |

**Teilnehmer:** Team  
**Datum:** 2026-11-20  
**Nächster Termin:** offen (Team-Meeting) — Homing/Endschalter, Not-Aus, Mechanik, Sicherheit, Abnahme
