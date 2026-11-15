# Sandtisch Web-App (`src/web`)

Browser-App zur Bedienung des Sandtischs: Muster erzeugen, als `.thr` exportieren,
auf die SD-Karte des ESP32 laden, starten und den Fortschritt beobachten.

**Status: M1 (senkrechter Schnitt) mit Musterstudio, Player, Playlists und LEDs.**
Layerbasierte Mustererzeugung (22 Formen inkl. Labyrinth, Fraktalen, Flächenfüllern
und den generativen Sandify-Formen Voronoi, Rauschwellen, Chladni, Fraktales
Spirograph, Tessellation Twist und V1 Engineering), Vorschau, Upload,
Start/Stopp/Pause, Status, Live-Geschwindigkeit, Playlist-Editor, LED-Editor und
ein Spotify-artiger Player. Bibliothek, OTA und Passwort-Verwaltung folgen in M2/M3.

Die Oberfläche übernimmt das eigene mobile Tab-Design „Polar Sandbox" (drei
Tabs, runde Sandbett-Vorschau, Player-Leiste, dunkle Palette) und nutzt bewusst
**eine Akzentfarbe** (Sandgelb `#FFD749`); Violett bleibt die Bühne des
Sandbetts, Rot/Grün sind nur semantisch. Details und Quellenbelege stehen in
`docs/PROJEKT.md`, **Teil C, Abschnitt C6b** (`DS-001`–`DS-010`), **C6**
(`SF-001`–`SF-013`) und **C6c** (`ST-001`–`ST-009`).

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
(siehe `mock/firmwareMock.ts`). Muster, Playlists und Einstellungen leben nur im
Speicher des Dev-Servers.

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

## Bedienung (M1)

Die App hat drei Tabs (untere Leiste), alle bleiben beim Wechsel eingehangen:

1. **Steuerung** (Start-Tab): rundes Sandbett mit θ/ρ, Fortschritt und Laufzeit.
   Kachel **Feed** öffnet die Geschwindigkeit (`/sand_feed?mm=…`, wirkt auch
   mitten im Muster, ohne Flash-Schreiben). Die Kachel **LED** öffnet den
   LED-Editor: Primär-/Zweitfarbe, Effekt, Palette, Helligkeit, Tempo und
   Intensität wirken sofort über `/sand_led` (kein Flash-Schreiben). „LEDs aus"
   setzt den Effekt auf `off`, weil die Firmware keinen `power`-Parameter kennt.
   Darunter Pause/Weiter, Stop, Home, Unlock und Status-Details.
2. **Muster**: Das **Musterstudio** (Port des Sandtable Studio) erzeugt Muster
   aus mehreren Layern. Jeder Layer hat eine Form (Polygon, Stern, Kreis, Herz,
   Reuleaux, Rose, Kleeblatt, Netz, Wischer, Kreispacker, Flächenfüller,
   Flusskacheln, fraktale Linien, Labyrinth, Punkt, Linienzug mit eigener
   Punkteliste sowie die generativen Sandify-Formen **Voronoi**,
   **Rauschwellen**, **Vibration (Chladni)**, **Fraktales Spirograph**,
   **Tessellation Twist** und **V1 Engineering**), eigene Parameter und eine
   Transformation (Position, Größe, Drehung, Seitenverhältnis). Layer lassen sich
   ein-/ausblenden, kopieren, löschen und umsortieren; die Verbindung zur
   vorherigen Ebene läuft direkt oder am Tischrand. Start-/Endpunkt, Tischradius,
   `rho`-Maximum und Clear-Modus sind einstellbar. Die Vorschau zeigt alle
   Layerpfade und die Live-Kugel.
   **Direkt in der Vorschau** lässt sich der aktive Layer per Maus oder Finger
   bearbeiten: antippen/ziehen verschiebt, die vier Eckgriffe skalieren
   (Seitenverhältnis optional), der Griff über dem Rahmen dreht mit 45°-Rastung
   (5° Toleranz), das Mausrad skaliert. Die Zahlenfelder bleiben als exakter
   Fallback. Formen mit fester Tischgeometrie (Wischer, Labyrinth,
   Flächenfüller) werden über die Layerliste ausgewählt.
   **Hochladen & starten** legt die Datei als `/patterns/<name>.thr` auf die SD.
   „Nur hochladen" und „.thr speichern" erzeugen dieselbe Datei ohne Start.
   Der Studiozustand wird automatisch im Browser gespeichert
   (`localStorage`, Schlüssel `sandtisch-musterstudio`). Darunter der
   **Playlist-Editor**: Muster per Checkliste auswählen (mit Filter), Playlist
   benennen und als `/playlists/<name>.txt` anlegen, vorhandene Playlists starten
   oder löschen.
3. **Einstellungen**: Verbindungsart (Mock/Proxy/Direkte URL), optionales
   API-Passwort, Verbindungstest und Diagnose (Heap, SD, MAC, Firmware).

Über der Navigation bleibt die **Player-Leiste** immer sichtbar (Spotify-Stil):
Mini-Sandbett, Titel, Playlist/Status, Fortschritt sowie Weiter/Pause/Queue.
Ein Klick auf das Cover öffnet den **großen Player** mit live gerendertem
Sandbett-Cover, Fortschritt mit Zeiten, Stop/Pause/Weiter und einer Queue-Ansicht
mit aktuellem und nächstem Muster. Der Fortschritt wird mit ~1 Hz aus
`/sand_status` gepollt.

## Tests und Build

```bash
npm run test     # Sandify-Port + Musterstudio (Generatoren, Pipeline, Export, Gesten, Render, neue Formen)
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
| `src/api/TableClient.ts` | `fetch`-Wrapper: Status, Musterliste, Upload, Kommandos |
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
| `src/ui/SandBed.tsx` | Rundes Sandbett: Vorschau, Spur, Positionskugel |
| `src/ui/PlayerBar.tsx` | Immer sichtbare Player-Leiste mit Fortschritt, Weiter/Pause/Queue |
| `src/ui/PlayerModal.tsx` | Großer Spotify-Player: Live-Cover, Fortschritt, Queue |
| `src/ui/PatternTab.tsx` | Muster-Tab: Musterstudio oben, Playlist-Bereich darunter |
| `src/ui/PatternStudio.tsx` | Musterstudio: Layer, Formparameter, Transformation, Export/Upload (`ST-007`) |
| `src/ui/StudioPreview.tsx` | Studio-Vorschau mit Layern, Verbindungen, Live-Kugel und Touch-Transformationsrahmen (`ST-006`, `ST-009`) |
| `src/ui/PlaylistPanel.tsx` | Playlist anlegen/starten/löschen (`.txt` auf der SD) |
| `src/ui/ControlTab.tsx` | Live-Status, Geschwindigkeit, LED-Kachel, Notfall-Knöpfe |
| `src/ui/LedEditor.tsx` | LED-Farben/Effekte/Helligkeit über `/sand_led` |
| `src/ui/ledOptions.ts` | Effekt-/Palettenlisten und Farbhilfen |
| `src/ui/SettingsTab.tsx` | Verbindungsarten, API-Passwort, Diagnose |
| `mock/firmwareMock.ts` | Firmware-Simulation für den Dev-Server (inkl. LEDs/Playlists) |

## Vertragsdetails, die man leicht falsch macht

- **Upload:** Der Multipart-**Dateiname** ist der komplette Zielpfad
  (`filename=/patterns/x.thr`), zusätzlich erwartet die Firmware ein Feld
  `<pfad>S` mit der Größe in Bytes. Ein `path`-Argument wird ignoriert.
  Quelle: `original-source/dune-weaver-firmware/API.md`.
- **`/sand_patterns`:** liefert Pfade **relativ zu `/patterns`**
  (z. B. `"custom/star.thr"`), nicht die vollständigen Pfade.
- **Muster starten:** `$Sand/Run=/patterns/<pfad>` (optional `clear=…`).
- **Polling:** ~1 Hz, jeder Request eine eigene Verbindung; bei `heap_largest`
  unter 20 KB oder HTTP 503 drosseln (`docs/PROJEKT.md` 2.4).
- **`theta` zählt kumuliert** über Umdrehungen; `rho` ist auf 0..1 normiert.
- **`/sand_feed?mm=…`** setzt die Basis-Feedrate live (nur ThetaRho-Tische),
  schreibt **nicht** ins Flash und wirkt auch während eines Laufs. `pct=…`
  skaliert stattdessen den Override; `d=up|down|reset` schaltet grob.
- **`/sand_led`** kennt keinen `power`-Parameter; „aus" ist `effect=off`. Farben
  gehen als `RRGGBB` ohne `#` (z. B. `color=FFB060`), Zahlen als 0..255.
- **Playlists:** Datei `/playlists/<name>.txt`, eine Musterzeile pro Eintrag
  (`/patterns/x.thr`); `#`-Kommentare und Leerzeilen werden ignoriert, ein
  fehlender führender `/` wird ergänzt. Start mit `$Playlist/Run=<name>` (`.txt`
  optional), weiter mit `$Playlist/Skip`, alles beenden mit `$Playlist/Stop`.
- **`/sand_playlists`** liefert Dateinamen **mit** `.txt`, im Gegensatz zu
  `/sand_patterns` (Pfade relativ zu `/patterns`).
- **`/sand_settings`** liefert alle Werte als **Strings** (z. B.
  `"LED/Color": "FFB060"`); die App castet numerische Felder selbst.

## Quellenpflicht

Die übernommenen Sandify-Bausteine tragen im Code einen `Quelle:`-Kommentar und
stehen in `docs/PROJEKT.md`, **Teil C, Abschnitt C6** (`SF-001`–`SF-013`). Das
übernommene Oberflächen-Design aus dem eigenen Svelte-Prototyp ist in **C6b**
(`DS-001`–`DS-010`) belegt, das portierte Musterstudio in **C6c**
(`ST-001`–`ST-009`). Bei jeder weiteren Portierung gilt dasselbe
(`AGENTS.md`, Abschnitt 3).

## Nächste Schritte

- **M2:** Musterbibliothek (Liste + Löschen), Presets für Studio-Layer,
  Playlist-Pause/Shuffle-Einstellungen in der Oberfläche.
- **M3:** OTA, optionales API-Passwort, LED-Effekt-Presets je Zustand
  (`LED/RunEffect`/`LED/IdleEffect`).
- **Sobald das Board da ist:** Proxy-Modus gegen `config.yaml` testen, Upload +
  `Run` auf der echten SD-Karte, `state = Idle` als Abschlusskriterium.
