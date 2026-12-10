# Software & Schnittstellen

## 3.1 Firmware-Konfiguration (unser „Innenleben“)

> Die Firmware ist ein **FluidNC-v3.9.5-Fork**; unsere eigene Arbeit ist im Wesentlichen eine korrekte `config.yaml` plus Client. *(DW-FW-001, DW-FW-014)*

- [x] **Firmware-Quelle / Build:** Eigener Build aus `src/firmware/` (Arbeitskopie von `original-source/dune-weaver-firmware`, Env `sandtable`) *(DW-FW-014, DW-FW-021)* → **Unsere Festlegung:** ☑ eigener Build · Build läuft sauber durch (Flash ca. 86 %), auf Test-ESP32 geflasht
- [x] **Konfigurationsdatei:** Wo liegt unsere `config.yaml` (littlefs auf dem Board)? **Liegt im Projekt:** `hardware/fluidnc/config.yaml` → **Unsere Festlegung:** ☑ `hardware/fluidnc/config.yaml` · Upload nach littlefs per `uploadfs` oder WebUI
- [x] **`kinematics: ThetaRho:`-Block:** Werte aus Abschnitt 1.2 eintragen *(DW-FW-005, DW-FW-012)* → **Unsere Festlegung:** ☑ Block vorhanden (Werte = Platzhalter, `TODO MECHANIK`)
- [x] **`leds:`-Block:** Datenpin, `num_leds: 60`, `color_order: GRB`, `frame_ms: 33` *(DW-FW-008)* → **Unsere Festlegung:** ☑ eingetragen (Pin siehe `config.yaml`)
- [x] **`analog_controls:`-Block:** Helligkeits-/Feed-Eingänge, mV-Grenzen, `poll_ms`, `samples`, `deadband_percent` *(DW-FW-022)* → **Unsere Festlegung:** ☑ implementiert · in `hardware/fluidnc/config.yaml` aktiv (Poti 1 = gpio.33, Poti 2 = gpio.34), mV-Startwerte 0/3100, kalibrierungspflichtig
- [x] **`playlist:`-Block:** `folder`, `clear_from_in`, `clear_from_out`, `clear_sideway` *(DW-FW-007)* → **Unsere Festlegung:** ☑ eingetragen
- [x] **`time:`-Block:** NTP-Server und Zeitzone für Quiet Hours (`$Sands/*`) *(DW-FW-016)* → **Unsere Festlegung:** ☑ `pool.ntp.org`, `CET-1CEST,...` · bei anderer Zone anpassen
- [x] **`spi:` / `sdcard:`-Block:** SPI-Pins, `frequency_hz: 8000000`, `card_detect_pin: NO_PIN` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen (Pins siehe `config.yaml`)
- [x] **`i2so:`-Block:** BCK/DATA/WS, `min_pulse_us: 2` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen (Pins siehe `config.yaml`)
- [x] **`macros:`-Block:** `startup_line0: $Sand/Home`, `after_homing: G90 G1 X0 Y0 F100` *(DW-FW-012)* → **Unsere Festlegung:** ☑ `after_homing` aktiv · `startup_line0` bewusst auskommentiert bis Homing abgenommen
- [x] **`stepping:`-Block:** Engine `I2S_STATIC` (I2SO, kein RMT-Verbrauch) *(DW-FW-012)* → **Unsere Festlegung:** ☑ `engine: I2S_STATIC`, `pulse_us: 4`
- [x] **`axes/*/stepstick`-Blöcke:** STEP/DIR über I2SO, `disable_pin: NO_PIN` (Nutzung über `shared_stepper_disable_pin`), MS1–MS3 `NO_PIN` *(DW-FW-012)* → **Unsere Festlegung:** ☑ eingetragen (Pins siehe `config.yaml`)
- [x] **`control:`-Block:** `macro0_pin: NO_PIN` (ADC-Eingang für Poti 2 reserviert), alle übrigen Steuerpins `NO_PIN` → **Unsere Festlegung:** ☑ eingetragen
- [ ] **Bereinigung vor dem produktiven Flashen:** Alle `TODO MECHANIK`-Werte kalibrieren, Endschalter/Homing klären und die Poti-mV-Grenzen eintragen → **Unsere Festlegung:** offen (Team-Meeting); LED-Versorgung und Microstepping sind entschieden
- [x] **WLAN-Modus:** `$WiFi/Mode=STA>AP` (Heimnetz mit Fallback-Hotspot) oder `AP` (Standalone) *(DW-FW-011)* → **Unsere Festlegung:** ☑ **Standalone-AP** `192.168.0.1`, App unter `http://192.168.0.1/app/`
- [x] **Hostname:** mDNS-Name des Tisches → **Unsere Festlegung:** ☑ `sandtisch.local` (feste IP nur optional im Router)

## 3.2 HTTP-API (einziger Steuerweg)

> Es gibt **kein WebSocket** (im Sandtable-Build deaktiviert) und **keine USB-Steuerung** im Betrieb — nur HTTP/JSON auf Port 80. USB ist nur zum Flashen/Seriell-Log *(DW-FW-010)*.

- [x] **Steuerweg bestätigt:** WLAN/HTTP/JSON, Port 80; USB nur zum Flashen (115200 Baud) *(DW-FW-010)* → **Unsere Festlegung:** ☑ bestätigt
- [x] **Basis-URL:** Feste IP oder mDNS-Hostname? (DHCP kann die IP ändern) → **Unsere Festlegung:** ☑ mDNS `sandtisch.local` als Standard, IP als Fallback
- [x] **Status-Route:** `GET /sand_status` — Felder u. a. `state`, `theta`, `rho`, `progress`, `playlist`, `led`, `heap`, `sd_ok`, `fw`, `mcu` *(DW-FW-009)* → **Unsere Festlegung:** ☑ verwendet
- [x] **Listen-Routen:** `/sand_patterns`, `/sand_playlists`, `/sand_settings` im Client angebunden; `/sand_time`, `/sand_bootlog`, `/sand_log`, `/sand_coredump` über das Testmodal in den Einstellungen „Test" nutzen *(DW-FW-010)* → **Unsere Festlegung:** ☑ verwendet
- [x] **Aktions-Routen:** `/sand_home`, `/sand_stop`, `/sand_pause`, `/sand_resume`, `/sand_goto`, `/sand_feed`, `/sand_led`, `/command?plain=…` *(DW-FW-010)* → **Unsere Festlegung:** ☑ verwendet
- [x] **Datei-Routen:** `POST /upload`, `GET /sd/patterns/…`, `GET /upload?…action=delete…` *(DW-FW-003)* → **Unsere Festlegung:** ☑ verwendet
- [ ] **Polling-Intervall:** Empfehlung **~1 Hz**; jeder Poll ist eine eigene TCP-Verbindung (`Connection: close`) *(DW-FW-003)* → **Unsere Festlegung:** offen (Team-Meeting, Empfehlung ~1000 ms)
- [x] **Lastschutz:** Bei HTTP **503 `busy: low memory`** oder `heap_largest` < ~20 KB → Backoff statt Weiterhämmern *(DW-FW-003)* → **Unsere Festlegung:** ☑ 500 ms → 1 s → 2 s, max. 3 Retries
- [x] **mDNS sparsam:** Max. ~10 Anfragen/s; darüber Heap-Kollaps und Neustart. IP als Fallback merken *(DW-FW-017)* → **Unsere Festlegung:** ☑ beachtet (Firmware-Grenze)
- [x] **API-Passwort:** `$Sand/Password` setzen? Sperrt Steuerbefehle/Uploads, Lesen bleibt offen *(DW-FW-003)* → **Unsere Festlegung:** ☑ kein Passwort im lokalen WLAN; die Web-App sendet keinen Key (Nr. 19)
- [ ] **Mehrere Bediener:** „Wer steuert gerade?“ ist Client-Aufgabe (Kommandos sind „last writer wins“) → **Unsere Festlegung:** offen (Team-Meeting)

## 3.3 Status, Fehler & Neustart

- [x] **Bedeutung von „fertig“:** Nicht die HTTP-Antwort, sondern `state = Idle` und `progress = 1.0` in `/sand_status` *(DW-FW-009)* → **Unsere Festlegung:** ☑ bestätigt
- [x] **Timeouts:** Wie lange wartet der Client auf HTTP-Antworten? (Uploads großzügiger) → **Unsere Festlegung:** ☑ 2000 ms für HTTP-Antworten
- [x] **Wiederholversuche:** Wie oft bei Timeout/Verbindungsfehler? → **Unsere Festlegung:** ☑ maximal 3 Retries mit exponentiellem Backoff
- [x] **Verhalten bei Verbindungsabbruch:** Muster läuft auf dem Tisch weiter (Firmware ist autonom) — Client zeigt „offline“ und verbindet neu → **Unsere Festlegung:** ☑ weiterlaufen
- [x] **Verhalten nach Neustart des Clients:** Status neu abfragen, keine Position übernehmen — die Firmware kennt die Position → **Unsere Festlegung:** ☑ bestätigt
- [ ] **Verhalten nach Neustart des ESP32:** Position unbekannt → Homing erzwingen (`last_reset`/`uptime` prüfen) → **Unsere Festlegung:** offen (Team-Meeting): automatisch oder auf Knopfdruck
- [ ] **Alarm-Behandlung:** Endschalter ausgelöst → `state = Alarm`; entsperren (`$X`) oder Homing erzwingen? → **Unsere Festlegung:** offen (Team-Meeting)
- [ ] **SD-Fehlerbehandlung:** `sd_ok:false`, `error:60`; Playlist bricht nach 5 Fehlern in Folge ab → **Unsere Festlegung:** Client-Hinweis offen (Team-Meeting)
- [ ] **Heap-/Watchdog-Fehler:** `/sand_bootlog`, `/sand_log`, `/sand_coredump` auswerten; passende `.elf` zum Dekodieren aufbewahren *(DW-FW-003)* → **Unsere Festlegung:** offen (Team-Meeting)

## 3.4 Muster, Playlists & Zeit

- [x] **Kanonisches Musterformat:** `.thr` mit `theta rho` pro Zeile, theta in Radiant, rho 0,0–1,0 normiert *(DW-FW-006)* → **Unsere Festlegung:** ☑ bestätigt
- [x] **Musterablage auf SD:** `/patterns/*.thr`, Vorschaubilder unter `/patterns/cached_images/...png`, optional `/patterns/index.json` als Katalog *(DW-FW-003)* → **Unsere Festlegung:** ☑ bestätigt
- [x] **Playlist-Format:** `/playlists/<name>.txt`, eine Pfadzeile pro Muster *(DW-FW-007)* → **Unsere Festlegung:** ☑ bestätigt
- [x] **Playlist-Optionen:** `single|loop`, Shuffle, Pause zwischen Mustern, Clear-Modus (`none|adaptive|in|out|sideway|random`) *(DW-FW-007)* → **Unsere Festlegung:** ☑ umgesetzt (pro Datei via `# key=value`)
- [ ] **Autostart:** `$Playlist/Autostart=<name>` nach erfolgreichem Homing? *(DW-FW-007)* → **Unsere Festlegung:** offen (Team-Meeting)
- [ ] **Quiet Hours („Still Sands“):** Zeitfenster, in denen der Tisch pausiert; braucht NTP *(DW-FW-016)* → **Unsere Festlegung:** offen (Team-Meeting)

## 3.5 Oberfläche & Client

- [x] **Client-Typ:** **Ausschließlich eigene Web-App** — keine native App, kein Home Assistant, keine Skripte. **Kein Backend-Host nötig** → **Unsere Festlegung:** ☑ eigene Web-App
- [x] **Oberflächenumfang:** Musterbibliothek, Playlists, Vorschau, Start/Stopp/Pause, Fortschritt, LED-Steuerung, Homing → **Unsere Festlegung:** ☑ Musterstudio (22 Formen), Bibliothek, Player, Playlists mit Einstellungen, LED-Editor. Offen: Presets und OTA. Details in `software.md`, Abschnitt „Web-App".
- [x] **Sprache der Oberfläche:** Deutsch/Englisch? → **Unsere Festlegung:** ☑ **Deutsch** (Code und Kommentare ebenfalls Deutsch, siehe `AGENTS.md`)
- [x] **Software-Stack:** Sprache/Framework des Clients → **Unsere Festlegung:** ☑ **TypeScript + React + Vite**, reine Browser-App **ohne Backend**; Tests mit `vitest`. Umgesetzt in `src/web/`.
- [x] **Muster-Vorschau:** Client rendert `.thr` lokal (theta/rho) oder nutzt Thumbnails vom Board? → **Unsere Festlegung:** ☑ **beides**: Beim Upload legt der Client ein 512×512-PNG unter `/patterns/cached_images/...png` auf der SD-Karte ab (`ST-014`). Die Listen laden zuerst dieses Bild; fehlt es (alte Karte), wird die `.thr` geholt und lokal als Relief gezeichnet. Das Live-Sandbett nutzt immer die echten Punkte der laufenden Datei.
- [x] **Muster-Erzeugung:** Eigener Generator (Sandify-Konzepte) — wo läuft er? Client oder Offline-Tool? → **Unsere Festlegung:** ☑ **im Client**; 22 Formen im Musterstudio umgesetzt (`SF-001`–`SF-016`, `ST-001`–`ST-014`).
- [x] **Logging im Client:** Verbindungsabbrüche, 503er, fehlgeschlagene Uploads → **Unsere Festlegung:** ☑ Fehler werden im jeweiligen Panel angezeigt; Polling drosselt bei `heap_largest` < 20 KB bzw. HTTP 503. Ein persistentes Log ist offen (Team-Meeting).

## 3.6 Firmware-Update (OTA)

- [ ] **Update-Weg:** `POST /updatefw` über WLAN mit passendem Image (`esp32-firmware.bin` bzw. `esp32s3-firmware.bin`) *(DW-FW-003, DW-FW-019)* → **Unsere Festlegung:** offen (Team-Meeting): OTA oder nur USB
- [ ] **MCU-Prüfung:** `mcu` aus `/sand_status` lesen, **vor** dem Upload passendes Image wählen (falsches Image scheitert erst am Ende) *(DW-FW-003)* → **Unsere Festlegung:** offen (Team-Meeting)
- [x] **Update nur im Idle:** Während eines Jobs antwortet `GET /updatefw` mit **409 busy** *(DW-FW-003)* → **Unsere Festlegung:** ☑ beachtet (Firmware liefert 409)
- [ ] **Rollback / Rettung:** Bei fehlgeschlagenem Update bleibt die alte Firmware aktiv; USB-Flash als Rettungsweg bereithalten → **Unsere Festlegung:** offen (Team-Meeting)

**Abschnitt freigegeben:** Verantwortlich offen (Team-Meeting) · Datum offen (Team-Meeting)

---

## Web-App (`src/web`)

Browser-App zur Bedienung des Sandtischs: Muster erzeugen, als `.thr` exportieren,
auf die SD-Karte des ESP32 laden, starten und den Fortschritt beobachten.

**Status: Musterstudio, Musterbibliothek, Player, Playlists mit Einstellungen und LEDs.**
Layerbasierte Mustererzeugung (22 Formen inkl. Labyrinth, Fraktalen, Flächenfüllern
und den generativen Sandify-Formen Voronoi, Rauschwellen, Chladni, Fraktales
Spirograph, Tessellation Twist und V1 Engineering), Vorschau, Upload,
Start/Stopp/Pause, Status, Live-Geschwindigkeit, Musterbibliothek (Anzeige/Löschen),
Playlist-Editor mit Shuffle/Repeat/Pause/Clear pro Datei, LED-Editor, ein
Spotify-artiger Player und eine kurze Sand-Startanimation bei jedem App-Aufruf.
**Offen:** OTA; der Test am echten Tisch steht aus.

Die Oberfläche übernimmt das eigene mobile Tab-Design „Polar Sandbox" (drei
Tabs: Muster, Steuerung, Einstellungen; runde Sandbett-Vorschau,
kompakte Player-Leiste, dunkle Palette) und nutzt bewusst
**eine Akzentfarbe** (Sandgelb `#FFD749`); die Sandfläche ist warm sandfarben
(Palette aus `sand.html`), die Bühne bleibt dunkel, Rot/Grün sind nur semantisch. Wie auf dem echten Tisch zieht eine Stahlkugel eine Furche
mit aufgeworfenem Wall in den Sand — dieselbe Relief-Optik nutzen Steuerung,
Player, Musterliste und Studio. Alle Bool-Optionen sind einheitlich
iOS-artige Switches; die Bewegungsfreigabe im Testmodal ist bewusst rot.
Details und Quellenbelege stehen in
`quellen.md`, **Abschnitt C6b** (`DS-001`–`DS-010`), **C6**
(`SF-001`–`SF-017`) und **C6c** (`ST-001`–`ST-025`).

## Stack

- **TypeScript + React + Vite**, reine Browser-App, **kein Backend**
  (Festlegung in `entscheidungen.md`, Nr. 7).
- UI-Sprache: **Deutsch**.
- Keine UI-Bibliothek — bewusst wenig Abhängigkeiten.

## Schnellstart

```bash
cd src/web
npm install
npm run dev            # http://localhost:5173
```

Für den Tisch: `npm run build`, danach `src/web/dist` auf die SD unter `web/`
kopieren. In `index.html` müssen die Asset-Pfade relativ sein (`./assets/…`);
das Board liefert den Build unter `/app/` aus. Ohne IP-Zugriff auf das Board
geht das auch über USB: `$Xmodem/Receive=/sd/web/index.html` und die zwei
Dateien unter `/sd/web/assets/` (fehlende Ordner legt die Firmware beim Empfang
an, siehe `ST-027`).

Ohne Board läuft die App im **Mock-Modus**: Der Dev-Server beantwortet
`/sand_status`, `/sand_patterns`, `/sand_playlists`, `/sand_settings`,
`/sand_led`, `/sand_feed`, `/sand_goto`, `/sand_time`, `/sand_bootlog`,
`/sand_log`, `/sand_coredump`, `/command` und `/upload` mit plausiblen Daten
(siehe `mock/firmwareMock.ts`). Der Mock simuliert auch die Poti-Wirkung als
schwankenden Feed-Override, damit die Beobachtung im Testbereich ausprobiert
werden kann. Muster, Playlists, Vorschaubilder und Einstellungen leben nur im
Speicher des Dev-Servers.

Der Ablauf liest die laufende `.thr`-Datei: θ/ρ kommen aus deren Punkten (der
Byte-Fortschritt wird über dieselben Offset-Tabellen wie in der App in einen
Punktindex umgerechnet), die Laufzeit ergibt sich aus der Punktzahl und der
Feedrate statt aus einer festen Zeit. `# repeat=on` bzw. `# mode=loop` startet
die Playlist nach dem letzten Muster erneut; `# shuffle=on` mischt dabei neu.
Beim Stop bleibt die Kugel auf der letzten gemeldeten Position stehen.

### Gegen den echten Tisch

Die App liegt als Build auf der SD (`/web`) und wird vom Board unter `/app/`
ausgeliefert. Damit kommt sie **von derselben Origin** wie die API — CORS ist
kein Problem mehr:

- **Standalone-AP (Unsere Festlegung): `http://192.168.0.1/app/`**
- Heimnetz/`sandtisch.local` nur, falls später doch STA>AP konfiguriert wird

Das WLAN-Portal bleibt unter `/`. In den Einstellungen ist als Ziel entweder
**Mock** (Dev-Server ohne Board) oder **Direkte URL** wählbar. Ein Proxy-Modus
und ein API-Passwortfeld gibt es nicht mehr (Entscheidung Nr. 19); der lokale
Dev-Server `localhost:5173` spricht nur mit dem integrierten Mock.

## Bedienung

Die App hat drei Tabs (untere Leiste), alle bleiben beim Wechsel eingehangen;
Testmodal und Sand-Optik erreicht man über Buttons in den Einstellungen:

1. **Steuerung** (Start-Tab): die Anzeige trägt oben links den
   Bereitschaftspunkt; die Werte **θ/ρ** stehen als eigene Reihe unter dem
   Sandbett und überdecken die Vorschau nicht. Oben rechts bleiben zwei
   Icon-Knöpfe: **„i"** öffnet das **Statusblatt** (Datei, Fortschritt,
   Laufzeit, Feed, LED, SD-Karte), die **LED-Lampe** den LED-Editor. Die
   Sand-Optik wird über die Einstellungen geöffnet.
   Das Sandbett zeichnet Kugel **und**
   Furche aus derselben Position auf dem geladenen Pfad. Der gemeldete
   Fortschritt (von der Firmware in **Datei-Bytes** gerechnet) wird dafür über
   die beim Laden gespeicherten Byte-Offsets in einen geglätteten Punktindex
   umgerechnet. Die echte θ/ρ-Meldung korrigiert nur weich den Versatz zu
   diesem Index; sie zieht die Kugel nicht mehr zum nächsten Sample. So
   sitzt sie auch zwischen zwei gespeicherten Punkten auf der Spur und springt
   nicht mehr davon weg. Zwischen den Punkten wird entlang des Armbogens
   interpoliert und der Sandwall seitlich der Spur aufgeworfen, statt eine
   Sehne mit ringförmigem Wall zu zeichnen. Mit „Position anzeigen" erscheinen
   die gemeldete Position (blau) und die tatsächlich gezeichnete Pfadposition
   (gelb) samt Verbindungslinie. Beim Patronenwechsel bleibt die alte Spur
   kurz stehen, bis die neue `.thr` geladen ist; nach dem Stop wird das
   Relief nach einer kurzen Gnadenfrist eingefroren, damit Muster nicht
   kurzzeitig verschwinden. Darunter sitzt die
   **Transport-Leiste wie beim
   Kassettenrecorder**: Pause, Stop, Home, Unlock, Neu laden – nur Symbole in
   einer Reihe. Der Verbindungsstatus sitzt als Punkt in der Anzeige; bei
   Alarm/Offline steht ein Text dabei. **Home** geht auch während eines Laufs:
   die Firmware stoppt das Muster zuerst sauber und homt danach. Die
   Geschwindigkeit wird im **Statusblatt** eingestellt (`/sand_feed?mm=…`,
   wirkt auch mitten im Muster, ohne Flash-Schreiben).
   Der **Fortschritt** steht nur noch im Player (unten) – er wird zwischen
   den Abfragen hochgerechnet und läuft dadurch nicht mehr im Sekundentakt
   ruckelnd.

Der **LED-Editor** startet kompakt mit der aktuellen Auswahl und einer
animierten Ringvorschau, die jetzt die eingestellte Helligkeit zeigt. Die
Grundfläche des Rings glueht nur noch schwach, dafuer leuchten die einzelnen
LEDs staerker in den umliegenden Bereich. **Effekte**, **Paletten** und
**Regler** stehen als Tabs direkt im Modal; der Paletten-Tab erscheint nur bei
Effekten, die wirklich eine Palette auswerten. Einfarbige Effekte oeffnen
stattdessen sofort die Regler mit einem **Farb-Button** und einem eigenen
Farb-Modal (mit Vorgabefarben). Die Listeneintraege animieren ihre Vorschau
weiterhin mit voller Helligkeit, damit die Effekte erkennbar bleiben. Das
**„i"** oben rechts oeffnet die Feineinstellungen mit den Hooks **„Während des
Spiels"** / **„Im Leerlauf"** und den Kugel-Parametern. Alle Werte gehen live
über `/sand_led`, also ohne Flash-Schreiben und auch mitten im Muster.
LED-Modal, Musterbibliothek und Playlist-Dialoge nutzen dieselbe feste
Aufteilung: Kopfzeile und gegebenenfalls Fusszeile bleiben stehen, nur der
Inhalt scrollt. Die Höhe ändert sich beim Tab-Wechsel nicht; Bibliothek und
Playlists bleiben bewusst breiter als der LED-Editor.

2. **Muster**: zwei Kacheln untereinander, **Muster** und **Playlist**, beide mit
   demselben Symbol und ohne Zusatzinfos. Beide Kacheln öffnen
   einen großen Seitendialog mit fester Kopfzeile und eigener Scrollfläche statt
   eines kleinen Blatts am unteren Rand. Die **Muster**-Kachel zeigt die
   Bibliothek der gespeicherten `.thr`-Dateien (einspaltig mit groesserer Mini-Vorschau; Klick auf die Vorschau oeffnet die Grossansicht;
   Löschen; **+** öffnet das Musterstudio). Das
   **Musterstudio** (Drei-Schritt-Wizard: Dateiname, Muster, Entscheidungen) läuft als
   gleich breiter Seitendialog über die ganze Höhe: Formen kombinieren,
   verbinden, am Tischrand
   beschneiden. Das lokale Speichern der `.thr` entfaellt; hochgeladen wird im dritten Schritt. Layerliste und Form-Editor stehen
    **nebeneinander im zweiten Schritt**: Ein Klick auf einen Layer
    zeigt sofort dessen Form und Parameter. Der Upload erfolgt im dritten Schritt.
    Der Tischradius kommt aus der globalen
    Maschineneinstellung. Beim Hochladen entsteht zusätzlich
   ein 512×512-Vorschaubild auf der SD-Karte (`ST-014`). Jeder Layer hat eine
   Form (Polygon, Stern, Kreis, Herz, Reuleaux, Rose, Kleeblatt, Netz,
   Wischer, Kreispacker, Flächenfüller, Flusskacheln, fraktale Linien,
   Labyrinth, Punkt, Linienzug mit eigener Punkteliste, **Freihand zeichnen** und **Text schreiben** sowie die generativen
   Sandify-Formen **Voronoi**, **Rauschwellen**, **Vibration (Chladni)**,
   **Fraktales Spirograph**, **Tessellation Twist** und **V1 Engineering**)
   und eigene Parameter. Layer lassen sich ein-/ausblenden, kopieren,
   löschen und **per Ziehen am Griff umsortieren**; die Verbindung zur
   vorherigen Ebene läuft direkt oder am Tischrand. Position, Größe und
   Drehung eines Layers werden **direkt in der Vorschau** eingestellt
   (ziehen, Eckgriffe, Drehgriff) – eigene Zahlenfelder gibt es dafür nicht
   mehr. Bei der Form **Freihand zeichnen** schaltet der Button im Formular den
    Zeichenmodus ein; danach folgt die Vorschau Maus oder Finger direkt. Punkte
    unter 1,5 mm Abstand werden verworfen, ein neuer Zug ersetzt die alte Linie.
    Die Punkte liegen in Tischkoordinaten, werden als normale Form gespeichert
    und können einzeln nachbearbeitet werden.
    Bei der Form **Text schreiben** genügt ein Textfeld (z. B. „Test“); Schrifthöhe
    und Zeichenabstand kommen in Millimetern dazu. Die Buchstaben bestehen aus
    einer eigenen Single-Stroke-Vektorschrift ohne zusätzliche Abhängigkeit
    und ohne Font-Dateien. Alle Wechsel zwischen Linienzügen laufen über bereits
    gezeichnete Spuren, damit keine Verbindungsstriche im Sand entstehen.
    Start-/Endpunkt, `rho`-Maximum und Clear-Modus liegen im
   Einstellungsblatt (Zahnrad oben rechts); der Tischradius wird aus der
   zentralen Maschineneinstellung übernommen.
   Eine Form, die über den Rand hinausgeht, wird **nicht kleiner skaliert**,
   sondern am Rand beschnitten; außerhalb liegende Strecken werden als Bogen
   am Rand geführt (Entscheidung Nr. 25). Dabei steigt die Punktzahl, alle
   Punkte bleiben aber im Tisch.
   Die Kachel **Playlist** öffnet die Playlist-Verwaltung mit Anlegen,
   Bearbeiten und Löschen. Verwaltung und Editor haben dieselbe Breite und
   denselben festen, massiven Aufbau wie der LED-Editor (kein Glas-Hintergrund).
   Der Dialog führt in drei Schritten durch
   **Name → Muster/Reihenfolge → Einstellungen**: Shuffle, Repeat, Pause
   zwischen Mustern, Pause ab Musterstart und Clear-Modus. Die Reihenfolge wird nur noch per Ziehen am Griff geändert;
   für die Tastatur reagiert der Griff auf die Pfeiltasten. Die Pause wird in
   **Minuten** eingegeben (Dezimalwerte möglich), in der Datei aber weiterhin
   als Sekunden `# pause=<s>` geschrieben – das Format bleibt damit kompatibel
   mit der Firmware. Diese Werte stehen
   als führende `# key=value`-Zeilen in der `.txt`-Datei und gelten nur für
   diesen Lauf (Firmware: `PlaylistParse.cpp`). Dasselbe Muster darf mehrfach
   in der Liste stehen: Jeder Eintrag bekommt im Dialog eine eigene ID und
   entfernt wird nur genau dieser Eintrag. Die Datei enthält weiterhin eine
   Pfadzeile pro Eintrag – Dateiformat und Firmware bleiben unverändert.
3. **Einstellungen**: Verbindungsart (Mock/Direkte URL) und Verbindungstest;
   die alte Status-LED bei „Ziel & Zugang" gibt es nicht mehr. Das Panel
   **Werkzeuge** bündelt die Knöpfe **„Maschine öffnen"** (Tischradius,
   `rho`-Maximum, Start-/Endpunkt, Zurücksetzen), **„Tisch & Firmware
   öffnen"** (Heap, SD, MAC, Firmware), **„Sand-Optik öffnen"** und
   **„Testbereich öffnen"**. Die Maschinenwerte nutzen weiterhin Studio,
   Kachel-Vorschau und Export; ältere Werte aus dem Studio-State werden beim
   ersten Laden übernommen (`sandtisch.maschine.v1`).
4. **Testmodal** (aus den Einstellungen): Die Befehle stehen in zwei klar
   getrennten Spalten mit untereinander angeordneten Buttons. Links die
   **lesenden Befehle** – Status neu laden, Latenztest (10 Anfragen),
   API-Routen, laufendes Log, Boot-Log, Crash-Report, SD-Inhalt,
   Poti-Beobachtung (5 s), App-Selbsttest, Protokoll kopieren/exportieren.
   Rechts die **schreibenden Befehle** – LED einschalten/weiß/regenbogen/aus
   und Helligkeit, Homing-Werte lesen/einstellen, Referenzfahrt vorbereiten,
   Richtungssteuerung (↑ = ρ zum Rand, ↓ = ρ zur Mitte, ←/→ = θ−/θ+, Stopp in
   der Mitte), Goto, Feed, Unlock, Testmuster hochladen/starten/löschen.
   **Alle bewegenden Aktionen sind erst nach expliziter Freigabe und nur im
   Zustand `Idle` aktiv**; die Referenzfahrt verlangt zusätzlich eine zweite
   Bestätigung. Die Freigabe ist ein roter Switch, damit sie nicht mit einer
   normalen Option verwechselt wird. Konzept und Ablauf stehen in
   `docs/testablauf.md`.
 5. **Sand-Optik** (aus den Einstellungen): Der frühere Regler-Block neben dem
    Sandbett ist jetzt ein eigenes Modal. Links bleibt ein festes
    Beispielmuster stehen, rechts liegen die Presets (Warm, Neutral,
    Kontrastreich, Feinsand), Auswahlen für Sandfarbe, Wall-Profil,
    Kugel-Darstellung und Skalierungsqualität sowie die Gruppen „Furche & Wall",
    „Farbe & Relief", „Kugel & Bewegung" und „Statische Vorschau". Die Switches
    **„Position anzeigen"** (Kalibrierung) und **„Hohe Auflösung"**
    (Überabtastung des Live-Betts, mehr Rechenzeit) bleiben erhalten. Jede
    Änderung wirkt sofort auf das Beispiel und auf alle echten Vorschauen; die
    Werte liegen nur im Browser und lassen sich auf die Werkseinstellung
    zurücksetzen. Die Firmware zeichnet unverändert weiter.

Über der Navigation bleibt die **Player-Leiste** immer sichtbar, ist aber
bewusst auf Muster-Thumbnail (öffnet den großen Player) und Start/Pause
reduziert — ohne Hinweistexte, Shuffle, Skip oder Wiederholung. Diese Knöpfe
stehen im ausgeklappten Player; **Shuffle** und **Wiederholung** sind dort zwei
getrennte Toggle-Knöpfe und können gleichzeitig aktiv sein. Shuffle holt den
Katalog von `/sand_patterns`, wählt ein zufälliges `.thr` und merkt es sich.
Der **Wiederhol-Knopf** schaltet durch `aus → aktuelles Muster → ganze Liste →
aus`; dafür schreibt die App eine kleine temporäre Playlist mit `# mode=loop`
(bzw. `mode=single` beim Ausschalten) unter `/playlists/_player_*.txt` und
startet sie über `$Playlist/Run`. Kombinationen: Bei **Shuffle + aktuellem
Muster** läuft genau der Zufallstreffer endlos; bei **Shuffle + ganzer Liste**
wird `# shuffle=on` in die Endlos-Playlist geschrieben, die Firmware mischt
also selbst. Bei Shuffle ohne Wiederholung startet das gewählte Muster einmal.
Das Dateiformat und die Firmware bleiben unverändert; "ganze Liste" ist die
aktive Playlist oder - ohne Playlist - der gesamte Musterkatalog. Die erzeugten
Dateien erscheinen nicht in den Bibliotheken.
Ein Klick auf das Cover öffnet den **großen Player** mit demselben
Vorschaubild als großem Cover (SD-PNG oder statisches Relief, keine Live-Kugel),
Fortschritt mit Zeiten, Stop/Pause/Weiter und einer Queue-Ansicht mit
aktuellem und nächstem Muster. Dort sitzt auch der Knopf **„Was abspielen?"**:
Er öffnet das Blatt mit den **Playlists** (Cover, Musterzahl) und den
**Mustern** der SD-Karte (Raster mit Mini-Vorschau). Ein Tippen startet die
Playlist bzw. das Muster; die Live-Kugel bleibt im Steuerungs-Tab. Der
Status wird mit ~1 Hz aus `/sand_status` gepollt; der Fortschritt wird zwischen
den Abfragen hochgerechnet, damit der Balken nicht springt, und fällt ohne
laufendes Muster sofort auf 0 % zurück.

## Tests und Build

```bash
npm run test     # Sandify-Port + Musterstudio + Sandrelief + App-Selbsttest + Hardware-Testpanel
npm run build    # tsc --noEmit + Produktionsbuild nach dist/
```

### Fremdbibliotheken der generativen Formen

Die sechs neuen Formen brauchen dieselben Hilfsbibliotheken wie Sandify, damit
die Muster identisch berechnet werden:

| Paket | Wird gebraucht von |
|---|---|
| `seedrandom` | Zufall aller Seed-Formen (wie in Sandify, damit gleicher Seed gleiches Muster ergibt) |
| `d3-delaunay` | Voronoi (Delaunay/Voronoi-Zellen) |
| `poisson-disk-sampling` | Voronoi (Platzierung „Poisson disk sampling") |
| `marching-squares` | Chladni (Konturlinien) |
| `bessel` | Chladni (Bessel-Nullstellen, Kreisplatten) |
| `curve-matcher` | Rauschwellen (Ähnlichkeitsprüfung benachbarter Wellen) |

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/api/types.ts` | Typen des HTTP-Vertrags (`architektur.md`, Abschnitte 2.2/2.3) |
| `src/api/TableClient.ts` | `fetch`-Wrapper: Status, Musterliste, Upload (Text und Blob), Kommandos, Diagnose-Routen |
| `src/pattern/geometry.ts` | `subsample`, `toThetaRho` — **portiert aus Sandify** |
| `src/pattern/thetaRho.ts` | `.thr`-Export — **portiert aus Sandify** |
| `src/pattern/shapes/wiperSpiral.ts` | Spiral-Algorithmus — **portiert aus Sandify** |
| `src/pattern/studio/generators.ts` | Formgeneratoren — **portiert aus Sandtable Studio** (`ST-001`) |
| `src/pattern/studio/maze.ts` | Labyrinth-Algorithmen — **portiert aus Sandtable Studio** (`ST-002`) |
| `src/pattern/studio/registry.ts` | Formverzeichnis mit Parametern — **portiert aus Sandtable Studio**; ergänzt um die eigene Freihand- und Text-Form (`ST-003`, `ST-036`, `ST-037`) |
| `src/pattern/studio/freehand.ts` | Glätten der gezeichneten Punktspur (Mindestabstand 1,5 mm), rein und testbar (`ST-036`) |
| `src/pattern/studio/shapes/vectorFont.ts` | Eigene Single-Stroke-Schrift: Glyphen, Retrace-Wege und Text-zu-Punkte (`ST-037`) |
| `src/pattern/studio/pipeline.ts` | Transformation, Clipping, Verbindungen, `.thr`-Export (`ST-004`) |
| `src/pattern/studio/transform.ts` | Gestenrechnung: Verschieben, Skalieren, Drehen mit Rastung, Mausrad (`ST-009`) |
| `src/pattern/studio/state.ts` | Studiozustand, Defaults, `localStorage` (`ST-005`) |
| `src/pattern/studio/types.ts` | Typen des Studios |
| `src/pattern/studio/graph.ts` | Graph, Kürzeste Wege, Eulersche Route — **portiert aus Sandify** (`SF-004`) |
| `src/pattern/studio/noise.ts` | Perlin-/Simplex-Rauschen — **portiert aus Sandify** (`SF-005`) |
| `src/pattern/studio/shapes/voronoi.ts` | Voronoi-/Delaunay-Muster — **portiert aus Sandify** (`SF-006`) |
| `src/pattern/studio/shapes/noiseWave.ts` | Rauschwellen — **portiert aus Sandify** (`SF-007`) |
| `src/pattern/studio/shapes/chladni.ts` | Chladni-Figuren — **portiert aus Sandify** (`SF-008`) |
| `src/pattern/studio/shapes/fractalSpirograph.ts` | Fraktales Spirograph — **portiert aus Sandify** (`SF-009`) |
| `src/pattern/studio/shapes/tessellationTwist.ts` | Tessellation Twist — **portiert aus Sandify** (`SF-010`) |
| `src/pattern/studio/shapes/v1Engineering.ts` | V1-Engineering-Logo — **portiert aus Sandify** (`SF-011`) |
| `src/types/vendor.d.ts` | Typdeklarationen für `d3-delaunay`, `poisson-disk-sampling`, `bessel` (`SF-012`) |
| `src/machineSettings.ts` | Zentrale Maschineneinstellung (Radius, ρ-Maximum, Endpunkte) mit Migration aus dem alten Studio-State (`ST-022`) |
| `src/hooks/useMachineSettings.ts` | React-Abo auf die zentrale Maschineneinstellung (`ST-022`) |
| `src/hooks/useStatus.ts` | Polling inkl. Backoff bei 503/lowem Heap |
| `src/hooks/useTableAction.ts` | Gemeinsame Busy-/Meldungslogik für Tisch-Aktionen |
| `src/ui/BottomNavigation.tsx` | Untere Tab-Leiste mit genau drei Tabs: Muster, Steuerung, Einstellungen (Design-Port, `ST-038`) |
| `src/ui/SandBed.tsx` | Rundes Sandbett als Canvas: Kugelfurche, Relief, Kugel am Ende der gepflügten Spur, byte-basierter Fortschritt, weiche θ/ρ-Korrektur, Ersatzspur aus `/sand_status`, Positions-Debug (`SF-015`, `SF-016`, `ST-017`) |
| `src/ui/SandPreview.tsx` | Gemeinsame statische Sandbett-Vorschau (Canvas-Relief) für Liste, Player, Kachel und Studio (`SF-016`, `SF-017`) |
| `src/ui/previewImage.ts` | Erzeugt das 512×512-Vorschaubild (PNG) für die SD-Karte (`ST-014`, `SF-017`) |
| `src/ui/sandRender.ts` | Höhenfeld, richtungsabhängiger Kugel/Wall, Relief-Schattierung, Stahlkugel und Positions-Debug — **portiert aus `original-source/sand.html`**, Debug und Supersampling eigene Entwicklung (`SF-016`, `SF-017`, `ST-017`) |
| `src/ui/PlayerBar.tsx` | Immer sichtbare, kompakte Player-Leiste: nur Cover als Öffner und Start/Pause (`ST-026`, `ST-038`) |
| `src/ui/PlayerModal.tsx` | Großer Spotify-Player: Live-Cover, Fortschritt, Shuffle/Wiederholung in der Transportleiste, Queue (`ST-026`, `ST-038`) |
| `src/ui/playerModes.ts`, `src/ui/usePlayerModes.ts`, `src/ui/PlayerModeIcons.tsx` | Shuffle-Auswahl, 3-Stufen-Wiederholung via temporärer Playlist und zugehörige Symbole (`ST-026`) |
| `src/ui/PatternTab.tsx` | Muster-Tab als Übersicht: Kacheln für Bibliothek und Playlists (`ST-010`) |
| `src/ui/PatternLibrarySheet.tsx` | Bibliothek gespeicherter Muster: Vorschau, Löschen über Bestätigungsdialog, Studio öffnen (`ST-038`) |
| `src/ui/PatternStudio.tsx` | Musterstudio: 3-Schritt-Wizard (Dateiname/Muster/Entscheidungen), Layer, Formparameter, Transformation, Upload/Start, globale Maschine und Switches (`ST-007`, `ST-022`, `ST-024`) |
| `src/ui/StudioPreview.tsx` | Studio-Vorschau mit Layern, Verbindungen, mitdrehendem Touch-Transformationsrahmen und Freihand-Zeichenmodus (`ST-006`, `ST-009`, `ST-036`) |
| `src/ui/PlaylistPanel.tsx` | Playlists verwalten: Cover, Bearbeiten, Löschen über Bestätigungsdialog (`ST-010`, `ST-038`) |
| `src/ui/ConfirmDialog.tsx` | Eigenes Modals für Löschaktionen statt `window.confirm` (`ST-038`) |
| `src/ui/PlaylistDialog.tsx` | 3-Schritt-Dialog: Name, Muster/Reihenfolge, Einstellungen (`ST-010`) |
| `src/ui/StartSheet.tsx` | Blatt „Was abspielen?“: Playlists und Muster starten (`ST-013`) |
| `src/ui/StartIntro.tsx` | Kurze Sand-Intro beim App-Start: Kugel zeichnet Spirale, danach Fade in die Steuerung (Eigenentwicklung) |
| `src/ui/usePlaylistItems.ts` | Inhalt einer Playlist laden (für Cover) (`ST-013`) |
| `src/ui/PatternThumb.tsx` | Runde Mini-Vorschau eines Musters: SD-Bild zuerst, Relief aus `.thr` als Fallback (`ST-011`, `ST-014`, `SF-016`) |
| `src/ui/useDragReorder.ts` | Umsortieren per Ziehen (Pointer Events) (`ST-011`) |
| `src/ui/useInView.ts` | Sichtbarkeit melden (lazy laden) (`ST-011`) |
| `src/pattern/thrPreview.ts` | `.thr` mit Byte-Offsets parsen, gemeinsame Polar-Interpolation, Fortschritt → Punktindex, Positionssuche, Polar-zu-SVG und kartesische Punkte für die Vorschau (`SF-014`, `ST-017`) |
| `src/pattern/thumbnails.ts` | Cache der Punktlisten und SD-Vorschaubilder + Ladestrategie für alle Vorschauen (`ST-011`, `ST-014`) |
| `src/ui/ControlTab.tsx` | Live-Status oben links, θ/ρ unter dem Sandbett, Geschwindigkeit, LED-Kachel, Notfall-Knöpfe; Sand-Optik im eigenen Dialog (`ST-018`, `ST-021`, `ST-025`, `ST-034`, `ST-038`) |
| `src/ui/sandStyle.ts` | Flacher, im Browser gespeicherter Sand-Stil: Paletten, Presets, Furchen-/Kugel-/Lichtwerte und Preview-Feintuning (`ST-017`, `ST-018`, `ST-021`, `ST-025`) |
| `src/ui/Toggle.tsx` | Einheitlicher iOS-artiger Switch inkl. roter Warnvariante für die Bewegungsfreigabe (`ST-024`) |
| `src/ui/LedEditor.tsx` | LED-Editor: kompakte Auswahl, Browse-Modal mit animierter Vorschau, Hooks, Kugel-Details und eigenes Farb-Modal (`DS-010`, `ST-015`, `ST-032`) |
| `src/ui/LedRing.tsx` | Ring aus LEDs (animiert oder Standbild) (`ST-012`) |
| `src/ui/ledOptions.ts` | Effekt-, Paletten- und Hook-Optionen mit Beschreibung und Regler-Bedeutung (`DS-010`, `ST-015`) |
| `src/ui/ledPreview.ts` | Effekt-Rechnung im Browser für die Vorschau (`ST-012`) |
| `src/ui/SettingsTab.tsx` | Verbindungsarten (Mock/direkte URL), Panel **Werkzeuge** mit Maschinen-, Firmware-, Sand-Optik- und Testmodal-Buttons (`ST-022`, `ST-033`, `ST-034`, `ST-038`) |
| `src/ui/SandStyleDialog.tsx` | Modal der Sand-Optik mit festem Beispielmuster, Presets, Auswahlen, Reglergruppen und Switches (`ST-017`, `ST-025`, `ST-034`) |
| `src/ui/TestDialog.tsx` | Fester Dialog für den Testbereich mit Titel, Hinweis, Escape und Close-Button (`ST-033`) |
| `src/ui/TestPanel.tsx` | Testmodal mit zwei Spalten (lesend/schreibend), Richtungssteuerung, Sicherheitsfreigabe, Protokollen und Export (`ST-016`, `ST-024`, `ST-033`) |
| `src/diagnostics/selfTest.ts` | Browser-Selbsttest: `.thr`-Erzeugung, Vorschau, Statusvertrag, Speicher (Eigenentwicklung) |
| `mock/firmwareMock.ts` | Firmware-Simulation für den Dev-Server (inkl. LEDs/Playlists/Diagnose/Potis) |

## Vertragsdetails, die man leicht falsch macht

- **Upload:** Der Multipart-**Dateiname** ist der komplette Zielpfad
  (`filename=/patterns/x.thr`), zusätzlich erwartet die Firmware ein Feld
  `<pfad>S` mit der Größe in Bytes. Ein `path`-Argument wird ignoriert.
  Quelle: `original-source/dune-weaver-firmware/API.md`.
- **`/sand_patterns`:** liefert Pfade **relativ zu `/patterns`**
  (z. B. `"custom/star.thr"`), nicht die vollständigen Pfade.
- **Dateien holen:** `GET /sd/<pfad>` (z. B. `/sd/patterns/star.thr`) liefert
  den Inhalt einer Datei von der SD-Karte. Die App holt dort die `.thr` (für
  das Live-Sandbett und als Vorschau-Fallback) und die kleineren
  Vorschaubilder unter `/patterns/cached_images/...png`.
- **Vorschaubilder:** Sie werden beim Upload im Browser als 512×512-PNG
  gerendert (`previewImage.ts`) und mit demselben Multipart-Vertrag wie Muster
  abgelegt (`ST-014`). Fehlende Ordner legt die Firmware beim Upload an; ein
  separates `createdir` ist nicht nötig. Statische Vorschauen werden mit
  doppelter Feldkante (bis 1024) gezeichnet und schrittweise auf 512 px
  verkleinert; Linienbreite und Furchenrelief bleiben dadurch auch bei sehr
  feinen Mustern getrennt (`SF-017`). Das Live-Sandbett nutzt weiterhin die
  kleinere, flüssige Auflösung.
- **Muster starten:** `$Sand/Run=/patterns/<pfad>` (optional `clear=…`).
- **Polling:** ~1 Hz, jeder Request eine eigene Verbindung; bei `heap_largest`
  unter 20 KB oder HTTP 503 drosseln (`architektur.md`, Abschnitt 2.4).
- **`theta` aus `/sand_status`** liegt während eines Laufs in `[0, 2π)` (die
  Firmware normalisiert die Motorzähler), `.thr`-Dateien enthalten dagegen
  kumulierte Winkel; die App gleicht beide über `sin`/`cos` ab. `rho` ist auf
  0..1 normiert.
- **`progress` ist byte-basiert** (Dateiposition ÷ Dateigröße), nicht die
  Nummer der aktuellen Punktzeile. Die App rechnet ihn über die beim Laden
  gemerkten Byte-Offsets auf einen Punktindex um.
- **`/sand_feed?mm=…`** setzt die Basis-Feedrate live (nur ThetaRho-Tische),
  schreibt **nicht** ins Flash und wirkt auch während eines Laufs. `pct=…`
  skaliert stattdessen den Override; `d=up|down|reset` schaltet grob.
- **`/sand_led`** kennt keinen `power`-Parameter; „aus" ist `effect=off`. Farben
  gehen als `RRGGBB` ohne `#` (z. B. `color=FFB060`), Zahlen als 0..255.
  Die Hooks laufen über `runeffect=…` und `idleeffect=…` (`none` oder ein
  Effektname) und erscheinen auch in `/sand_settings` mit dem wirksamen Wert.
- **Playlists:** Datei `/playlists/<name>.txt`, eine Musterzeile pro Eintrag
  (`/patterns/x.thr`); `#`-Kommentare und Leerzeilen werden ignoriert, ein
  fehlender führender `/` wird ergänzt. Start mit `$Playlist/Run=<name>` (`.txt`
  optional), weiter mit `$Playlist/Skip`, alles beenden mit `$Playlist/Stop`.
- **Playlist-Einstellungen:** Führende `# shuffle=…`, `# repeat=…` (Alias
  `mode=single|loop`), `# pause=<sek>`, `# pause_from_start=…` und `# clear=…`
  überschreiben die globalen `$Playlist/*`-Werte nur für diesen Lauf; die
  Firmware liest sie beim Laden der Datei (`PlaylistParse.cpp`).
- **Homing:** `/sand_home` stoppt einen laufenden oder pausierten Job zuerst
  sauber und startet die Referenzfahrt erst, wenn die Maschine Idle ist.
- **`/sand_playlists`** liefert Dateinamen **mit** `.txt`, im Gegensatz zu
  `/sand_patterns` (Pfade relativ zu `/patterns`).
- **`/sand_settings`** liefert alle Werte als **Strings** (z. B.
  `"LED/Color": "FFB060"`); die App castet numerische Felder selbst.

## Quellenpflicht

Die übernommenen Sandify-Bausteine tragen im Code einen `Quelle:`-Kommentar und
stehen in `quellen.md`, **Abschnitt C6** (`SF-001`–`SF-017`). Das
übernommene Oberflächen-Design aus dem eigenen Svelte-Prototyp ist in **C6b**
(`DS-001`–`DS-010`) belegt, das portierte Musterstudio, der neue
Playlist-Bereich und die LED-Browse-Oberfläche in **C6c**
(`ST-001`–`ST-015`). Bei jeder weiteren Portierung gilt dasselbe
(`AGENTS.md`, Abschnitt 3).

## Nächste Schritte

- **Offen im Client:** Presets für Studio-Layer und OTA. Die LED-Hooks
  (`LED/RunEffect`/`LED/IdleEffect`) sind bereits in Firmware und Editor
  umgesetzt. Musterbibliothek und Playlist-Einstellungen sind dagegen bereits
  enthalten.
- **Sobald das Board da ist:** Direkte URL gegen `config.yaml` testen, Upload +
  `Run` auf der echten SD-Karte, `state = Idle` als Abschlusskriterium.

