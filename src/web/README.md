# Sandtisch Web-App (`src/web`)

Browser-App zur Bedienung des Sandtischs: Muster erzeugen, als `.thr` exportieren,
auf die SD-Karte des ESP32 laden, starten und den Fortschritt beobachten.

**Status: Musterstudio, Musterbibliothek, Player, Playlists mit Einstellungen und LEDs.**
Layerbasierte Mustererzeugung (22 Formen inkl. Labyrinth, Fraktalen, Flächenfüllern
und den generativen Sandify-Formen Voronoi, Rauschwellen, Chladni, Fraktales
Spirograph, Tessellation Twist und V1 Engineering), Vorschau, Upload,
Start/Stopp/Pause, Status, Live-Geschwindigkeit, Musterbibliothek (Anzeige/Löschen),
Playlist-Editor mit Shuffle/Repeat/Pause/Clear pro Datei, LED-Editor und ein
Spotify-artiger Player. **Offen:** OTA und API-Passwort; der Test am echten Tisch steht aus.

Die Oberfläche übernimmt das eigene mobile Tab-Design „Polar Sandbox" (drei
Tabs, runde Sandbett-Vorschau, Player-Leiste, dunkle Palette) und nutzt bewusst
**eine Akzentfarbe** (Sandgelb `#FFD749`); das Sandbett ist neutralgrau, Rot/Grün
sind nur semantisch. Wie auf dem echten Tisch zieht eine Stahlkugel eine Furche
mit aufgeworfenem Wall in den Sand — dieselbe Relief-Optik nutzen Steuerung,
Player, Musterliste und Studio. Details und Quellenbelege stehen in
`docs/PROJEKT.md`, **Teil C, Abschnitt C6b** (`DS-001`–`DS-010`), **C6**
(`SF-001`–`SF-016`) und **C6c** (`ST-001`–`ST-014`).

## Stack

- **TypeScript + React + Vite**, reine Browser-App, **kein Backend**
  (Festlegung aus `docs/PROJEKT.md`, Teil B, Abschnitt 3.5).
- UI-Sprache: **Deutsch**.
- Keine UI-Bibliothek — bewusst wenig Abhängigkeiten.

## Schnellstart

```bash
cd src/web
npm install
npm run dev            # http://localhost:5173
```

Ohne Board läuft die App im **Mock-Modus**: Der Dev-Server beantwortet
`/sand_status`, `/sand_patterns`, `/sand_playlists`, `/sand_settings`,
`/sand_led`, `/sand_feed`, `/command` und `/upload` mit plausiblen Daten
(siehe `mock/firmwareMock.ts`). Muster, Playlists, Vorschaubilder und
Einstellungen leben nur im Speicher des Dev-Servers.

### Gegen den echten Tisch (Dev-Server)

Der ESP32 sendet **keine CORS-Header** (`docs/PROJEKT.md` 2.6). Deshalb läuft der
Dev-Betrieb über den Vite-Proxy:

```bash
# Windows (PowerShell)
$env:VITE_TABLE_URL = "http://192.168.0.42"
npm run dev
```

In der App dann **„Tisch über Proxy"** wählen. Der Proxy reicht `/table/...`
an die Board-URL weiter.

### Direkte URL

Modus **„Direkte URL"** spricht das Board ohne Proxy an. Das funktioniert nur,
wenn die App von derselben Origin geladen wird (z. B. wenn sie später vom Tisch
selbst oder aus einem Hosting mit passenden Headern kommt). Im Dev-Server
blockiert der Browser das wegen CORS.

## Bedienung

Die App hat drei Tabs (untere Leiste), alle bleiben beim Wechsel eingehangen:

1. **Steuerung** (Start-Tab): die Anzeige (Sandbett mit θ/ρ) trägt oben
   rechts drei Icon-Knöpfe: **„i"** öffnet das **Statusblatt** (Datei,
   Fortschritt, Laufzeit, Feed, LED, SD-Karte), die **LED-Lampe** den
   LED-Editor und der **Regler-Knopf** die **Sand-Optik**. Dort lassen sich
   Rillentiefe, Rillenstärke, Wallhöhe, Wallbreite, Kugelgröße und
   Relief-Kontrast per Regler anpassen – nur für die Anzeige, ohne Einfluss
   auf die Firmware. Die Werte bleiben im Browser gespeichert und können auf
   die Werkseinstellung zurückgesetzt werden. Das Sandbett selbst zeigt die
   Stahlkugel auf einer echten Furche: die Spur wird mit dem gemeldeten
   Fortschritt Stück für Stück gepflügt, statt als Linie darübergelegt zu
   werden. Ist ein Muster fertig, bleibt das Relief stehen, bis ein neues
   Muster startet. Darunter sitzt die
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
animierten Ringvorschau. Über **„Effekte & Paletten durchsuchen"** öffnet sich
ein eigenes Modal: dort stehen alle Effekte und Paletten, die Liste zeigt
Standbilder, und ein einziger großer Ring animiert die gerade angetippte
Vorschau. Zwei Karten zeigen **„Während des Spiels"** und **„Im Leerlauf"**;
das **„i"** oben rechts öffnet die Feineinstellungen mit diesen Hooks und den
Kugel-Parametern. Alle Werte gehen live über `/sand_led`, also ohne
Flash-Schreiben und auch mitten im Muster.

2. **Muster**: zwei Kacheln, **Muster** und **Playlist**. Die Kachel **Muster**
   öffnet die Bibliothek der gespeicherten `.thr`-Dateien (Liste mit
   Mini-Vorschau, Löschen; **+** öffnet das Musterstudio). Das
   **Musterstudio** (mit Live-Vorschau des aktuellen Standes) läuft als Blatt
   über die ganze Höhe: Formen kombinieren, verbinden, am Tischrand
   beschneiden und als `.thr` exportieren. Beim Hochladen entsteht zusätzlich
   ein 512×512-Vorschaubild auf der SD-Karte (`ST-014`). Jeder Layer hat eine
   Form (Polygon, Stern, Kreis, Herz, Reuleaux, Rose, Kleeblatt, Netz,
   Wischer, Kreispacker, Flächenfüller, Flusskacheln, fraktale Linien,
   Labyrinth, Punkt, Linienzug mit eigener Punkteliste sowie die generativen
   Sandify-Formen **Voronoi**, **Rauschwellen**, **Vibration (Chladni)**,
   **Fraktales Spirograph**, **Tessellation Twist** und **V1 Engineering**)
   und eigene Parameter. Layer lassen sich ein-/ausblenden, kopieren,
   löschen und **per Ziehen am Griff umsortieren**; die Verbindung zur
   vorherigen Ebene läuft direkt oder am Tischrand. Position, Größe und
   Drehung eines Layers werden **direkt in der Vorschau** eingestellt
   (ziehen, Eckgriffe, Drehgriff) – eigene Zahlenfelder gibt es dafür nicht
   mehr. Start-/Endpunkt, Tischradius, `rho`-Maximum und Clear-Modus liegen
   im Einstellungsblatt (Zahnrad oben rechts).
   Die Kachel **Playlist** öffnet die Playlist-Verwaltung mit Anlegen,
   Bearbeiten und Löschen. Der Dialog führt in drei Schritten durch
   **Name → Muster/Reihenfolge → Einstellungen**: Shuffle, Repeat, Pause
   zwischen Mustern, Pause ab Musterstart und Clear-Modus. Diese Werte stehen
   als führende `# key=value`-Zeilen in der `.txt`-Datei und gelten nur für
   diesen Lauf (Firmware: `PlaylistParse.cpp`).
3. **Einstellungen**: Verbindungsart (Mock/Proxy/Direkte URL), optionales
   API-Passwort, Verbindungstest und Diagnose (Heap, SD, MAC, Firmware).

Über der Navigation bleibt die **Player-Leiste** immer sichtbar (Spotify-Stil):
Muster-Thumbnail, Titel/Playlist/Status, Fortschritt sowie Weiter/Pause.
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
npm run test     # Sandify-Port + Musterstudio + Sandrelief (Generatoren, Pipeline, Export, Gesten, Render, neue Formen)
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
| `src/api/types.ts` | Typen des HTTP-Vertrags (`docs/PROJEKT.md` 2.2/2.3) |
| `src/api/TableClient.ts` | `fetch`-Wrapper: Status, Musterliste, Upload (Text und Blob), Kommandos |
| `src/pattern/geometry.ts` | `subsample`, `toThetaRho` — **portiert aus Sandify** |
| `src/pattern/thetaRho.ts` | `.thr`-Export — **portiert aus Sandify** |
| `src/pattern/shapes/wiperSpiral.ts` | Spiral-Algorithmus — **portiert aus Sandify** |
| `src/pattern/studio/generators.ts` | Formgeneratoren — **portiert aus Sandtable Studio** (`ST-001`) |
| `src/pattern/studio/maze.ts` | Labyrinth-Algorithmen — **portiert aus Sandtable Studio** (`ST-002`) |
| `src/pattern/studio/registry.ts` | Formverzeichnis mit Parametern — **portiert aus Sandtable Studio** (`ST-003`) |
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
| `src/hooks/useStatus.ts` | Polling inkl. Backoff bei 503/lowem Heap |
| `src/hooks/useTableAction.ts` | Gemeinsame Busy-/Meldungslogik für Tisch-Aktionen |
| `src/ui/BottomNavigation.tsx` | Untere Tab-Leiste (Design-Port) |
| `src/ui/SandBed.tsx` | Rundes Sandbett als Canvas: Kugelfurche, Relief, metallische Kugel, Ersatzspur aus `/sand_status` (`SF-015`, `SF-016`) |
| `src/ui/SandPreview.tsx` | Gemeinsame statische Sandbett-Vorschau (Canvas-Relief) für Liste, Player, Kachel und Studio (`SF-016`) |
| `src/ui/previewImage.ts` | Erzeugt das 512×512-Vorschaubild (PNG) für die SD-Karte (`ST-014`) |
| `src/ui/sandRender.ts` | Höhenfeld, Kugel/Wall, Relief-Schattierung und Stahlkugel — **portiert aus `original-source/sand.html`** (`SF-016`) |
| `src/ui/PlayerBar.tsx` | Immer sichtbare Player-Leiste mit Fortschritt, Weiter/Pause/Queue |
| `src/ui/PlayerModal.tsx` | Großer Spotify-Player: Live-Cover, Fortschritt, Queue |
| `src/ui/PatternTab.tsx` | Muster-Tab als Übersicht: Kacheln für Bibliothek und Playlists (`ST-010`) |
| `src/ui/PatternLibrarySheet.tsx` | Bibliothek gespeicherter Muster: Vorschau, Löschen, Studio öffnen |
| `src/ui/PatternStudio.tsx` | Musterstudio: Layer, Formparameter, Transformation, Export/Upload (`ST-007`) |
| `src/ui/StudioPreview.tsx` | Studio-Vorschau mit Layern, Verbindungen, Live-Kugel und Touch-Transformationsrahmen (`ST-006`, `ST-009`) |
| `src/ui/PlaylistPanel.tsx` | Playlists verwalten: Cover, Bearbeiten, Löschen (`ST-010`) |
| `src/ui/PlaylistDialog.tsx` | 3-Schritt-Dialog: Name, Muster/Reihenfolge, Einstellungen (`ST-010`) |
| `src/ui/StartSheet.tsx` | Blatt „Was abspielen?“: Playlists und Muster starten (`ST-013`) |
| `src/ui/usePlaylistItems.ts` | Inhalt einer Playlist laden (für Cover) (`ST-013`) |
| `src/ui/PatternThumb.tsx` | Runde Mini-Vorschau eines Musters: SD-Bild zuerst, Relief aus `.thr` als Fallback (`ST-011`, `ST-014`, `SF-016`) |
| `src/ui/useDragReorder.ts` | Umsortieren per Ziehen (Pointer Events) (`ST-011`) |
| `src/ui/useInView.ts` | Sichtbarkeit melden (lazy laden) (`ST-011`) |
| `src/pattern/thrPreview.ts` | `.thr` parsen, Polar-zu-SVG-Rechnung, Ausdünnen und kartesische Punkte für die Vorschau (`SF-014`) |
| `src/pattern/thumbnails.ts` | Cache der Punktlisten und SD-Vorschaubilder + Ladestrategie für alle Vorschauen (`ST-011`, `ST-014`) |
| `src/ui/ControlTab.tsx` | Live-Status, Geschwindigkeit, LED-Kachel, Notfall-Knöpfe |
| `src/ui/LedEditor.tsx` | LED-Editor: kompakte Auswahl, Browse-Modal mit animierter Vorschau, Hooks und Kugel-Details (`DS-010`, `ST-015`) |
| `src/ui/LedRing.tsx` | Ring aus LEDs (animiert oder Standbild) (`ST-012`) |
| `src/ui/ledOptions.ts` | Effekt-, Paletten- und Hook-Optionen mit Beschreibung und Regler-Bedeutung (`DS-010`, `ST-015`) |
| `src/ui/ledPreview.ts` | Effekt-Rechnung im Browser für die Vorschau (`ST-012`) |
| `src/ui/SettingsTab.tsx` | Verbindungsarten, API-Passwort, Diagnose |
| `mock/firmwareMock.ts` | Firmware-Simulation für den Dev-Server (inkl. LEDs/Playlists) |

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
  separates `createdir` ist nicht nötig.
- **Muster starten:** `$Sand/Run=/patterns/<pfad>` (optional `clear=…`).
- **Polling:** ~1 Hz, jeder Request eine eigene Verbindung; bei `heap_largest`
  unter 20 KB oder HTTP 503 drosseln (`docs/PROJEKT.md` 2.4).
- **`theta` zählt kumuliert** über Umdrehungen; `rho` ist auf 0..1 normiert.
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
stehen in `docs/PROJEKT.md`, **Teil C, Abschnitt C6** (`SF-001`–`SF-016`). Das
übernommene Oberflächen-Design aus dem eigenen Svelte-Prototyp ist in **C6b**
(`DS-001`–`DS-010`) belegt, das portierte Musterstudio, der neue
Playlist-Bereich und die LED-Browse-Oberfläche in **C6c**
(`ST-001`–`ST-015`). Bei jeder weiteren Portierung gilt dasselbe
(`AGENTS.md`, Abschnitt 3).

## Nächste Schritte

- **Offen im Client:** Presets für Studio-Layer, OTA und optionales
  API-Passwort. Die LED-Hooks (`LED/RunEffect`/`LED/IdleEffect`) sind bereits
  in Firmware und Editor umgesetzt. Musterbibliothek und
  Playlist-Einstellungen sind dagegen bereits enthalten.
- **Sobald das Board da ist:** Proxy-Modus gegen `config.yaml` testen, Upload +
  `Run` auf der echten SD-Karte, `state = Idle` als Abschlusskriterium.
