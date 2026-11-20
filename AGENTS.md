# Projekt-Regeln: DIY Kinetischer Sandtisch

## 1. Projektziel & Gesamtkontext

- **Gesamtprojekt:** Kompletter Eigenbau eines kinetischen Sandtisches inklusive Mechanik, Elektronik (ESP32 mit FluidNC) und Steuerungs-/Mustergenerator-Software.
- **Software-Ziel:** Kombination der mathematischen Mustergenerierung (inspiriert/übernommen von Sandify) mit der Tischsteuerung und Playlist-Verwaltung (inspiriert/übernommen von Dune Weaver).
- **Tech-Stack (festgelegt, siehe `docs/entscheidungen.md`, Nr. 7 und `docs/software.md`):**
  - **Firmware:** FluidNC-Fork (C++, PlatformIO) in `src/firmware/` auf dem MKS-DLC32 V2.1.
  - **Client:** eigene Web-App in `src/web/` — **TypeScript + React + Vite**, reine Browser-App ohne Backend; UI-Sprache **Deutsch**.
  - **Tests:** `vitest` für die portierten Muster-Algorithmen.
- **Architektur-Entscheidungen** werden weiterhin gemeinsam abgestimmt; der Stack selbst ist entschieden und wird nicht ohne Rücksprache gewechselt.

## 2. Ordnerstruktur & Tabus

- `original-source/`: Dient **NUR** als Referenz und Code-Basis. Dateien in diesem Ordner dürfen **NIEMALS** verändert, verschoben oder gelöscht werden.
- `hardware/schematics/`: Enthält die eigentlichen Schaltpläne unseres Eigenbaus (folgen).
- `hardware/fluidnc/`: Enthält die Konfigurationen für die FluidNC-Firmware. **`config.yaml` ist die einzige Pin-Quelle** (`config_dev_esp32.yaml` nur für den Schreibtisch-Test).
- `docs/`: Enthält die gesamte Projektdokumentation. **Einstieg: `docs/README.md`** mit Links zu `architektur.md`, `hardware.md`, `software.md`, `sicherheit.md`, `entscheidungen.md`, `quellen.md` und `firmware/`. `docs/PROJEKT.md` ist nur noch eine Weiterleitung. **Neue `.md`-Dateien bitte ausschließlich unter `docs/` anlegen — nicht in Unterordnern von `hardware/` oder `src/`.** Ausnahme: die verschachtelten FluidNC-Upstream-Dokus in `src/firmware/FluidNC/` bleiben wegen der Fork-Struktur unangetastet.
- `src/`: Unser eigener Quellcode.
  - `src/firmware/`: **Arbeitskopie** von `original-source/dune-weaver-firmware` (FluidNC-Fork). Hier werden unsere Firmware-Änderungen umgesetzt; `original-source/` bleibt unverändert.
  - `src/web/`: **Eigene Web-App** (TypeScript/React/Vite) — Mustererzeugung, `.thr`-Export, Upload auf die SD-Karte, Tischsteuerung. Dokumentation: `docs/software.md`.

## 3. Pflicht zur Quellenangabe & Dokumentation (SEHR WICHTIG)

- Code, Algorithmen oder Logik dürfen explizit aus `original-source/sandify`, `original-source/dune-weaver` und `original-source/dune-weaver-firmware` übernommen oder portiert werden.
- **Zwingende Belegpflicht:** Jede übernommene, portierte oder stark angelehnte Datei, Klasse oder Funktion MUSS zweifach dokumentiert werden:
  1. **Im Code-Kommentar:** Mit exaktem Dateipfad der Originaldatei und Repository-Name (z. B. `Quelle: original-source/sandify/src/common/geometry.js`). Bei Änderungen in `src/firmware/` zusätzlich den Originalpfad der dort geänderten Datei nennen (z. B. `Original: original-source/dune-weaver-firmware/FluidNC/src/Leds.cpp`).
  2. **Im zentralen Quellenverzeichnis:** Jeder übernommene Baustein wird zusätzlich mit Beschreibung und Originalpfad in **`docs/quellen.md`** eingetragen.

## 4. Arbeitsweise & Workflow

- **Hardware-Abgleich:** Berücksichtige bei allen Steuerungs- und Firmware-Themen `hardware/fluidnc/config.yaml` als **einzige Pin-Quelle**, dazu `docs/hardware.md` und `hardware/schematics/` sowie die Eigenheiten von FluidNC.
- **Schrittweises Vorgehen:** Wir starten in der Planungsphase. Triff keine eigenmächtigen Architektur-Entscheidungen, sondern schlage Optionen vor und stimme sie ab.
- **Qualität:** Schreibe übersichtlichen, gut kommentierten Code (Kommentare auf Deutsch), damit alle Abläufe für die Projektdokumentation nachvollziehbar bleiben.
