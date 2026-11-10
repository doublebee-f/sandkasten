\# Projekt-Regeln: DIY Kinetischer Sandtisch



\## 1. Projektziel \& Gesamtkontext

\- \*\*Gesamtprojekt:\*\* Kompletter Eigenbau eines kinetischen Sandtisches inklusive Mechanik, Elektronik (ESP32 mit FluidNC) und Steuerungs-/Mustergenerator-Software.

\- \*\*Software-Ziel:\*\* Kombination der mathematischen Mustergenerierung (inspiriert/übernommen von Sandify) mit der Tischsteuerung und Playlist-Verwaltung (inspiriert/übernommen von Dune Weaver).

\- \*\*Tech-Stack:\*\* Noch NICHT final festgelegt. Wir evaluieren und entscheiden gemeinsam im Planungsprozess, welche Programmiersprache und Architektur für unser Gesamtsystem optimal ist.



\## 2. Ordnerstruktur \& Tabus

\- `original-source/`: Dient \*\*NUR\*\* als Referenz und Code-Basis. Dateien in diesem Ordner dürfen \*\*NIEMALS\*\* verändert, verschoben oder gelöscht werden.

\- `hardware/schematics/`: Enthält die Schaltpläne unseres Eigenbaus (Pinout, Treiber, Endschalter, LEDs).

\- `hardware/fluidnc/`: Enthält die Konfiguration (`config.yaml`) für die FluidNC-Firmware.

\- `docs/`: Enthält die Projektdokumentation, Architektur-Entscheidungen (`PLAN.md`) und den Quellennachweis (`SOURCES.md`).

\- `src/`: Hier entsteht später unser eigener Quellcode.



\## 3. Pflicht zur Quellenangabe \& Dokumentation (SEHR WICHTIG)

\- Code, Algorithmen oder Logik dürfen explizit aus `original-source/sandify` und `original-source/dune-weaver` übernommen oder portiert werden.

\- \*\*Zwingende Belegpflicht:\*\* Jede übernommene, portierte oder stark angelehnte Datei, Klasse oder Funktion MUSS zweifach dokumentiert werden:

&#x20; 1. \*\*Im Code-Kommentar:\*\* Mit exaktem Dateipfad der Originaldatei und Repository-Name (z. B. `Quelle: original-source/sandify/src/models/Spiral.js`).

&#x20; 2. \*\*Im zentralen Quellenverzeichnis:\*\* Jeder übernommene Baustein wird zusätzlich mit Beschreibung und Originalpfad in `docs/SOURCES.md` eingetragen.



\## 4. Arbeitsweise \& Workflow

\- \*\*Hardware-Abgleich:\*\* Berücksichtige bei allen Steuerungs- und Firmware-Themen die Vorgaben aus `hardware/schematics/` und die Eigenheiten von FluidNC.

\- \*\*Schrittweises Vorgehen:\*\* Wir starten in der Planungsphase. Triff keine eigenmächtigen Architektur-Entscheidungen, sondern schlage Optionen vor und stimme sie ab.

\- \*\*Qualität:\*\* Schreibe übersichtlichen, gut kommentierten Code (Kommentare auf Deutsch), damit alle Abläufe für die Projektdokumentation nachvollziehbar bleiben.



