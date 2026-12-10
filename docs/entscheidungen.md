# Festgelegtes, offene Punkte & Entscheidungsprotokoll

Kurzstatus fürs Meeting. Technische Details stehen in `architektur.md`,
`hardware.md` und `software.md`; Quellenbelege in `quellen.md`.

## Punkte zum Mitnehmen

1. Die Firmware enthält **keine Oberfläche im Flash**: nur HTTP/JSON-API und WLAN-Portal. Die Web-App liegt als statischer Build auf der SD (`/web`) und wird unter `/app/` ausgeliefert.
2. Raspberry Pi, zweiter ESP32 und WLED entfallen; alles läuft auf einem ESP32.
3. 4 MB Flash sind das Minimum; das Image ist zu ca. 86 % gefüllt.
4. Kein WebSocket im Sandtable-Build; Steuerung per HTTP, Status per Polling (~1 Hz).
5. Erreichbarkeit über **mDNS `sandtisch.local`**; HTTP-Timeout 2000 ms mit Backoff, **kein API-Passwort**.
6. **GPL-3.0 akzeptiert**, SD-Karte **16/32 GB FAT32**, Achsen **X = θ / Y = ρ**.
7. `soft_limits: false` und **`ok` ≠ fertig** — fertig ist erst `state = Idle` in `/sand_status`.
8. Prototyp: **Crash-Homing**, **Netzschalter als Not-Aus-Übergang**, **Standalone-AP** `192.168.0.1/app/` und ein **umfassender Testbereich**, jetzt als Modal in den Einstellungen (siehe Nr. 3/6/17/18/24/26).
9. Die Web-App bietet nur **Mock** und **direkte URL**; Proxy-Modus und API-Passwortfeld sind entfernt (siehe Nr. 19).
10. Der **Tischradius ist eine globale Maschineneinstellung**; Studio, Vorschauen und Export lesen denselben Wert (siehe Nr. 20).
11. Eine Playlist darf **dasselbe Muster mehrfach** enthalten; das Dateiformat bleibt unverändert (siehe Nr. 21).
12. Alle Bool-Optionen sind **iOS-artige Switches**, die Bewegungsfreigabe bleibt warnrot (siehe Nr. 22/23). Die Sand-Optik ist vollständig regelbar, ohne Firmware-Änderung (siehe Nr. 24).
13. Formen über dem Tischrand werden **bewusst beschnitten und am Rand weitergeführt**, nicht automatisch verkleinert (siehe Nr. 25). Alle Punkte bleiben im Tisch.

## Noch offen

Homing, Not-Aus-Übergang und WLAN-Modus sind entschieden (siehe Protokoll).
Es bleiben diese Meeting-Themen:

| Thema | Zu klären / nächster Schritt | Zuständig | Priorität |
|---|---|---|---|
| Verfahrwege / Anschläge | Grenzen aus dem CAD-/Mechanikaufbau vermessen, mechanische Anschläge festlegen (`TODO MECHANIK`); **vor dem ersten Crash-Home `max_travel_mm` Y von 1.1 auf den echten ρ-Weg setzen** | Mechanik | hoch |
| Sicherheitskonzept | Wer zeichnet für Elektrik/Not-Aus und für die Mechanik-Abnahme verantwortlich? Endgültiger Pilztaster statt Netzschalter | alle | hoch |
| Abnahmekriterien | Welche Testmuster (z. B. Spirale, Stern, Dauerlauf) müssen fehlerfrei laufen? Ablauf siehe `testablauf.md` | alle | mittel |

## Entscheidungsprotokoll

| # | Thema | Entscheidung | Entscheider | Datum | Priorität |
|---|---|---|---|---|---|
| 1 | Board | **MKS-DLC32 V2.1** (ESP32-WROOM, 4 MB), I2SO, integrierter microSD-Slot | Team | 2026-11-20 | — |
| 2 | LED-Streifen | **SEZO WS2812B ECO, 1 m, 60 LEDs, 5 V, GRB**, ca. 3,6 A bei Volllast | Team | 2026-11-20 | — |
| 3 | Homing | **Crash-Homing gegen den Mittelanschlag** (stabil), θ wird nur genullt; `ThetaOffset` noch messen. `startup_line0: $Sand/Home` bleibt auskommentiert — erst manuell testen | Team | 2026-11-23 | hoch |
| 4 | Motortreiber | **TMC2209 Standalone** auf X/Y (nur STEP/DIR/EN), **1/16 Microsteps per Jumper** (MS1/MS2 HIGH), kein UART; nur Treiberstrom (Vref) später an die Motoren anpassen | Team | 2026-11-20 | — |
| 5 | SD-Karte | Integrierter Slot, SPI laut `config.yaml`, `card_detect_pin: NO_PIN`, 8 MHz, **16 oder 32 GB, FAT32** | Team | 2026-11-20 | — |
| 6 | Not-Aus | **Übergangslösung: Netzschalter** trennt die Motorversorgung; `estop_pin: NO_PIN`. Endgültiger Pilztaster an der Motorversorgung bleibt offen | Team | 2026-11-23 | hoch |
| 7 | Client | **Ausschließlich eigene Web-App**, TypeScript + React + Vite, browser-only, UI Deutsch | Team | 2026-11-20 | — |
| 8 | API-Passwort | **Kein Passwort** — `$Sand/Password` bleibt offen im abgeschotteten lokalen WLAN | Team | 2026-11-20 | — |
| 9 | Lizenz / Code-Übernahme | **GPL-3.0 akzeptieren** für die Firmware-Basis; privater Eigenbau / Hochschulprojekt, kein kommerzieller Vertrieb geplant | Team | 2026-11-20 | — |
| 10 | Potis | Poti 1 = LED-Helligkeit (**gpio.33** = EXP1 Pin 8, direkter ADC1-Eingang), Poti 2 = Feedrate-Override (**gpio.34** = Z−-Header, ADC1 über die 5-V-Eingangskonditionierung); ADC-Code implementiert. **gpio.32 entfällt** — das ist am V2.1 der Laser-TTL-Ausgang. `analog_controls:` in der Produktiv-Config aktiv, mV-Startwerte 0/3100, nach dem Verdrahten kalibrieren | Team | 2026-12-03 | — |
| 11 | Achs-Benennung | **X = θ (Rotation), Y = ρ (Radial)** verbindlich in Doku, Code, Schaltplan und `config.yaml` | Team | 2026-11-20 | — |
| 12 | Basis-URL / Hostname | **Standalone-AP `192.168.0.1`** als Standard (App unter `/app/`); `sandtisch.local` nur, falls später STA>AP aktiviert wird | Team | 2026-11-23 | — |
| 13 | Timeouts / Backoff | **2000 ms** HTTP-Timeout; bei HTTP 503 oder Timeout **exponentieller Backoff 500 ms → 1 s → 2 s**, maximal **3 Retries** | Team | 2026-11-20 | — |
| 14 | Signalfestlegung | Pinout ist durch das Board (MKS-DLC32 V2.1, I2SO) hardwareseitig fixiert; verbindlich ist ausschließlich `config.yaml`, der Schaltplan wird abgeglichen | Team | 2026-11-20 | — |
| 15 | LED-Versorgung | **Eigenes 5-V-Netzteil (mind. 3–4 A), 4-A-Sicherung und 74AHCT125 Level-Shifter** (3,3-V-Logik → 5-V-Datenpegel); gemeinsame Masse | Team | 2026-11-20 | — |
| 16 | App-Auslieferung | Statischer Web-App-Build auf der SD unter `/web`, ausgeliefert unter `/app/`; `/` bleibt das WLAN-Portal (Captive Detection). Asset-Pfade relativ (`base: './'`) | doublebee-f | 2026-11-22 | — |
| 17 | WLAN-Modus | **Standalone-AP** (`192.168.0.1`), kein Heimnetz-Fallback für den Prototyp; App unter `http://192.168.0.1/app/` | Team | 2026-11-23 | — |
| 18 | Testumfang Prototyp | **Alles inkl. LEDs/Potis**: Web-App-Selbsttest und Hardware-Tests im Einstellungs-Tab; Bewegungen nur mit Freigabe und im Zustand `Idle`, Protokoll exportierbar. Ablauf in `testablauf.md` | Team | 2026-11-23 | hoch |
| 19 | Verbindungsarten der App | **Nur Mock und direkte URL**; „Tisch über Proxy“ und das API-Passwortfeld werden entfernt. Der Vite-Proxy war nur für den Dev-Betrieb gegen den echten ESP32 ohne CORS nötig; der SD-Build liegt unter `/app/` auf derselben Origin. Das Firmware-Protokoll `$Sand/Password` / `X-Sand-Key` bleibt unverändert | Team | 2026-11-23 | — |

| 20 | Tischradius als Maschineneinstellung | **Eine globale Einstellung** (`sandtisch.maschine.v1`) für Radius, `rho`-Maximum und Start-/Endpunkt. Studio übernimmt den Wert, alte Studio-Daten werden einmalig migriert; das `.thr`-Format bleibt unverändert, weil `rho` normiert ist | Team | 2026-11-24 | — |
| 21 | Wiederholungen in Playlists | **Ein Muster darf beliebig oft in derselben Playlist stehen.** Die UI vergibt pro Eintrag eine eigene ID zum Entfernen; die `.txt`-Datei enthält weiterhin eine Pfadzeile pro Eintrag. Keine Änderung an Dateiformat, Mock oder Firmware | Team | 2026-11-24 | — |
| 22 | Einheitliche Schalter | **Alle Checkboxes werden iOS-artige Switches** mit `role="switch"` (Studio, Werkzeugweg, Sand-Optionen, Playlist-Einstellungen). Reine Optik, keine Logikänderung | Team | 2026-11-24 | — |
| 23 | Prototyptesting als eigenes Tab | Der Testbereich zog zeitweise aus den Einstellungen in ein **eigenes Tab „Test"** um: geführte Checkliste, sechs aufklappbare Gruppen, Statusübersicht und Protokollexport. Die Sicherheitslogik blieb unverändert. **Überholt durch Nr. 26** | Team | 2026-11-24 | — |
| 24 | Umfangreiche Sand-Optik | Der flache Stil-Store erhält **Presets, Paletten, Wall-/Kugelprofile, Licht-, Korn- und Feintuning-Werte** (Preview/Live getrennt, Rückfederung opt-in). Die Werkseinstellung entspricht exakt dem bisherigen Aussehen; alle Werte wirken nur in der Anzeige und bleiben im Browser. Statische Vorschauen und SD-PNG teilen sich den Renderer, ein späterer Stilwechsel ändert gecachte Bilder nicht retroaktiv | Team | 2026-11-24 | — |
| 25 | Formen über dem Tischrand | **Clipping behalten** (wie im Sandtable-Studio-Original): Formen werden nicht automatisch in den Radius eingepasst. Außerhalb liegende Strecken werden als Bogen am Rand geführt; alle exportierten Punkte bleiben im Tisch, die Punktzahl steigt mit der Größe. `width`/`height` bleiben exakte Maße; es gibt bewusst keinen Umschalter | Team | 2026-11-24 | — |
| 26 | Testbereich als Modal | Das eigene Test-Tab entfällt wieder. Ein Button in den Einstellungen öffnet ein **Testmodal** mit zwei Spalten: links lesende Diagnose, rechts schreibende Aktionen; Buttons stehen untereinander. Die Bewegung bekommt zusätzlich ein Richtungsraster (↑ = Y+/ρ zum Rand, ↓ = Y−/ρ zur Mitte, ← = X−/θ−, → = X+/θ+, Stopp in der Mitte). Sicherheitslogik bleibt: roter Freigabe-Switch, nur `Idle`, zweite Bestätigung für Homing | Team | 2026-11-25 | — |
| 27 | Sand-Optik als Modal | Der Regler-Block zieht aus der Steuerung in die Einstellungen: Button **„Sand-Optik öffnen"**, eigenes Modal mit fester Beispielspirale links und den Reglern rechts. Store, Renderer und Firmware-Verhalten bleiben unverändert; die Anzeige ist sofort am Beispiel prüfbar | Team | 2026-11-25 | — |
| 28 | Shuffle + Repeat kombinierbar | Shuffle wird ein eigener Toggle und setzt den Wiederholmodus nicht mehr zurück. Shuffle + „Aktuelles Muster" wiederholt den gezogenen Titel endlos, Shuffle + „Ganze Liste" schreibt `# shuffle=on` in die Endlos-Playlist. Ohne Repeat bleibt der Einmallauf. Playlist-Format und Firmware unverändert | Team | 2026-11-25 | — |
| 29 | Freihand-Form im Studio | Neue Form „Freihand zeichnen": Button schaltet die Vorschau in den Zeichenmodus, Maus/Finger erzeugt Punkte direkt in Tischkoordinaten. Punkte unter 1,5 mm Abstand werden verworfen; ein neuer Zug ersetzt die alte Form. Die gezeichneten Punkte durchlaufen dieselbe Pipeline wie der manuelle Linienzug – kein neues Dateiformat, keine Firmware-Änderung | Team | 2026-11-25 | — |
| 30 | Textform im Studio | Neue Form „Text schreiben" mit eigener, dependency-freier Single-Stroke-Vektorschrift (kein `opentype.js`, keine TTF-Dateien): Text, Schrifthöhe und Zeichenabstand als Parameter. Die Buchstaben werden über eine gemeinsame Grundlinie und Retrace-Wege zu einer einzigen Polylinie verbunden; die Form läuft unverändert durch Clipping, Werkzeugweg und `.thr`-Export | Team | 2026-11-25 | — |
| 31 | UI-Verdichtung | Eingeklappter Player nur noch Cover + Start/Pause; Shuffle/Skip/Repeat und alle Texte bleiben im großen Player. Untere Leiste mit genau drei Tabs (Muster, Steuerung, Einstellungen). Bereitschaftspunkt oben links in der Steuerung, θ/ρ als Reihe unter der Livevorschau. Einstellungen mit Panel **Werkzeuge** (Maschine, Tisch & Firmware, Sand-Optik, Testbereich); alte Status-LED bei „Ziel & Zugang" entfernt. Löschen bestätigt in einem eigenen Modal statt `window.confirm` | Team | 2026-11-26 | — |

**Teilnehmer:** Team  
**Datum:** 2026-11-23  
**Nächster Termin:** offen (Team-Meeting) — Verfahrwege/Anschläge, endgültiger Not-Aus, Mechanik, Sicherheit, Abnahme
