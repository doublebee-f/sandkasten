# Testablauf für den Prototyp (erste Inbetriebnahme)

Dieses Dokument beschreibt, wie der Sandtisch morgen mit dem
**Hardware-Testbereich** in der Web-App geprüft wird. Der Testbereich liegt
hinter dem Button **„Testbereich öffnen"** in den Einstellungen und öffnet ein
eigenes Modal: links die lesenden Befehle, rechts die schreibenden Aktionen.
Die Logik steht in `src/web/src/ui/TestPanel.tsx`, der Dialograhmen in
`src/web/src/ui/TestDialog.tsx`; die einzelnen Routen und Kommandos sind in
`docs/firmware/API.md` und `docs/firmware/COMMANDS.md` beschrieben.

## 0. Grundregeln vor jeder Bewegung

- **`soft_limits: false`** — die Firmware kennt keine softwaremäßige
  Wegbegrenzung. Nur Mechanik und Anschläge schützen den Tisch.
- Der **Netzschalter ist der Übergangs-Not-Aus** (Entscheidung Nr. 6). Er muss
  während des ganzen Tests erreichbar sein und die Motorversorgung trennen.
- Sandbett freiräumen, Kugel und lockere Gegenstände entfernen.
- Bewegende Aktionen sind im Testbereich erst nach Setzen der Checkbox
  **„Bewegung freigeben"** aktiv und zusätzlich auf den Zustand **`Idle`**
  beschränkt. Die Referenzfahrt braucht eine zweite Bestätigung.
- **Klein anfangen**: Jog-Schritt 1 mm, Vorschub 200 mm/min. Nie direkt große
  Wege oder hohe Feeds fahren.
- Vor dem ersten Homing **muss** `max_travel_mm` der Y-Achse von Platzhalter
  `1.1` auf den echten ρ-Weg gesetzt werden. Der Crash-Home fährt laut
  `Protocol.cpp` blind `$J=G91 Y-<max_travel_mm> F200`. X (`7 mm`) ist
  ebenfalls ein Platzhalter und muss geprüft werden.
- `startup_line0: $Sand/Home` bleibt **auskommentiert**. Homing wird morgen
  ausschließlich manuell ausgelöst.

## 1. Vorbereitung (vor dem Test)

1. Firmware bauen: `src/firmware/.pio/build/sandtable/firmware.bin` muss neuer
   sein als die geänderten C++-Dateien (insbesondere `WebServer.cpp`).
2. Produktiv-Config übernehmen: `hardware/fluidnc/config.yaml` ist die
   **einzige Pin-Quelle** und muss bytegleich nach
   `src/firmware/FluidNC/data/config.yaml` kopiert sein (SHA256 abgleichen).
3. Config auf die SD/littlefs des Boards spielen (`uploadfs` oder WebUI) und
   firmware flashen. Danach das Board in den **Standalone-AP** booten lassen:
   SSID/Passwort laut WLAN-Portal, App unter `http://192.168.0.1/app/`.
4. Web-App neu bauen, weil sich `base: './'` geändert hat:
   ```bash
   cd src/web
   npm run test
   npm run build
   ```
   `dist/` komplett auf die SD unter `web/` kopieren. In `dist/index.html`
   müssen die Assets mit `./assets/…` beginnen.
5. Clear-Muster auf die SD legen: `clear_from_in.thr`, `clear_from_out.thr`,
   `clear_sideway.thr` aus `original-source/dune-weaver/patterns/` nach
   `/patterns/` kopieren (Beleg in `docs/quellen.md`). Der Testbereich meldet
   im SD-Check, ob alle drei Dateien vorhanden sind.
6. Beide Potis auf Minimum/Maximum drehen und die `*_min_mv`/`*_max_mv` in
   `analog_controls:` nachkalibrieren, sobald die Elektronik sitzt. Für den
   ersten Lauf reichen die Startwerte 0/3100 mV.

## 2. Reihenfolge im Testbereich

Jeder Schritt wird im Protokoll festgehalten. Am Ende **„Protokoll
exportieren"** klicken und die `.txt`-Datei ablegen.

| Nr. | Schritt | Erwartung |
|---|---|---|
| 1 | **App-Selbsttest ausführen** | Alle fünf Prüfungen grün: `.thr`-Erzeugung, Polar-Vorschau, Statusvertrag, Browser-Speicher, Verbindungsziel |
| 2 | **Status neu laden** | `state = Idle`, Firmware/MCU/Hostname sichtbar, SD `erkannt`, Heap im grünen Bereich |
| 3 | **Latenz testen** | 10/10 Antworten, möglichst niedriger Ø; keine Timeouts (Backoff beachten) |
| 4 | **API-Routen prüfen** | 8/8 Routen erreichbar, inkl. Boot-Log, Lauf-Log, Crash-Report und `/sand_time` |
| 5 | **Boot-Log / Lauf-Log / Crash-Report** laden | Texte erscheinen; `present: false` beim Crash-Report ist gut |
| 6 | **SD prüfen** | Musterliste nicht leer, Clear-Dateien 3/3 |
| 7 | **LEDs**: Aus → Weiß → Regenbogen → Helligkeit | Jeder Effekt sichtbar; Helligkeit folgt dem Regler |
| 8 | **Potis 5 s beobachten** | Währenddessen beide Potis drehen. Helligkeit und/oder Feed-Override müssen sich ändern. Bleiben sie konstant: ADC/Pull-Ups prüfen |
| 9 | **Homing-Werte lesen** | Modus `crash`, Offset plausibel |
| 10 | **Referenzfahrt vorbereiten → Jetzt homen** | Erst nach Sichtprüfung des Mittelanschlags. Danach θ/ρ und `ThetaOffset` prüfen. Bei Bedarf Offset setzen und erneut homen |
| 11 | **Richtungssteuerung** einzeln | ↑ (Y+/ρ zum Rand), ↓ (Y−/ρ zur Mitte), ← (X−/θ−), → (X+/θ+) mit 1 mm/200 mm/min; Richtung und Geräusch prüfen. Stopp sitzt in der Mitte. Nach jedem Schritt `Idle` abwarten |
| 12 | **Position anfahren / In die Mitte** | θ/ρ im Status stimmen mit der Vorgabe überein |
| 13 | **Testmuster hochladen → starten** | `/patterns/selbsttest.thr` läuft mit `clear=none`; kleine Spirale sichtbar; Fortschritt bis 100 %; danach wieder `Idle` |
| 14 | **Testmuster löschen** (optional) | Datei verschwindet aus der Musterliste |
| 15 | **Protokoll exportieren** | Textdatei enthält Selbsttests, Routenergebnisse und alle Ereignisse mit Zeitstempel |

## 3. Abbruchkriterien

- Tisch fährt unerwartet, ruckelt oder die Richtung stimmt nicht → **Netzschalter
  umlegen**, nicht nur „Stopp" im Browser.
- `state` bleibt nach einem Befehl nicht bei `Idle` → erst `Stopp`, dann Status
  neu laden, kein weiterer Bewegungsversuch.
- HTTP 503 / sinkender Heap → Backoff abwarten, keine schnellen Klicks.
- Potis ohne Wirkung → `analog_controls:` in der Config und die mV-Grenzen
  prüfen; an gpio.33 (EXP1 Pin 8) und gpio.34 (Z−-Header) dürfen keine fremden
  Pull-Ups/Treiberstufen anliegen.
- Crash-Home ohne erkennbaren Anschlag → sofort abbrechen und `max_travel_mm`
  korrigieren.

## 4. Nach dem Test

- Ergebnisse in `docs/hardware.md` (Mechanik/Potis) und
  `docs/entscheidungen.md` (Abnahmekriterien) nachtragen.
- `ThetaOffset` und die gemessenen Verfahrwege dauerhaft in `config.yaml`
  eintragen; danach erneut SHA256 beider Configs abgleichen.
- Auto-Home erst freischalten, wenn Homing mehrfach sauber gelaufen ist.
- Endgültigen Pilztaster planen; der Netzschalter bleibt nur Übergangslösung.
