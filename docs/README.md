# DIY Kinetischer Sandtisch — Dokumentation

Einstieg für Mensch und KI: aktueller Stand, verbindliche Quellen und Links zu den
einzelnen Themen. Die frühere Monografie `docs/PROJEKT.md` wurde aufgeteilt und
enthält nur noch einen Verweis hierher.

## Aktueller Stand (2026-11-23)

- **Architektur fest:** Option A — ein ESP32 (MKS-DLC32 V2.1) mit FluidNC-Fork;
  kein Raspberry Pi, kein zweiter ESP32, kein WLED.
- **Firmware:** baut und läuft auf dem Test-ESP32; die ADC-Erweiterung für die
  beiden Potis ist in der Produktiv-Config aktiv (mV-Startwerte 0/3100).
  Mechanikwerte in `config.yaml` sind noch Platzhalter (`TODO MECHANIK`).
- **Client:** Musterstudio (22 Formen), Musterbibliothek, Player, Playlists mit
  Einstellungen pro Datei, LED-Editor und ein umfangreicher Hardware-Testbereich
  in den Einstellungen. Als Build auf der SD, erreichbar per
  `http://192.168.0.1/app/` im Standalone-AP.
- **Entschieden:** Achs-Benennung, Timeouts/Backoff, kein API-Passwort in der
  App (nur Mock und direkte URL), GPL-3.0, SD 16/32 GB FAT32, TMC2209 1/16,
  LED-Versorgung, Signalfestlegung, Poti-Eingänge, Crash-Homing, Netzschalter
  als Not-Aus-Übergang, Standalone-AP und der Testumfang für den Prototyp
  (siehe `entscheidungen.md`).
- **Noch offen (3):** Verfahrwege/Anschläge, endgültiger Not-Aus (Pilztaster)
  und Abnahmekriterien. Schaltpläne und der Test am echten Tisch stehen aus.
  Ablauf: `testablauf.md`.

## Verbindliche Quellen

| Thema | Verbindlich | Erläuterung |
|---|---|---|
| **Pins, Pegel, I2SO, SPI, LEDs, Potis, Endschalter** | `hardware/fluidnc/config.yaml` | **einzige Pin-Quelle**; die Doku nennt bewusst keine Pin-Nummern |
| Mechanikwerte und Kalibrierung | `hardware.md` | Werte nachmessen und im Kalibrierprotokoll eintragen |
| Offene Punkte und Entscheidungen | `entscheidungen.md` | Kurzstatus und Meeting-Protokoll |
| Quellennachweis | `quellen.md` | Belegpflicht aus `AGENTS.md` (Kommentar + Eintrag) |

Die Testkonfiguration `hardware/fluidnc/config_dev_esp32.yaml` ist nur für den
Schreibtisch-Aufbau da; für den Tisch gilt immer `config.yaml`.

## Inhalt

| Datei | Worum es geht |
|---|---|
| `architektur.md` | Systemüberblick, Schnittstellen S1/S2, Abläufe, Fehlerfälle, Begriffe |
| `hardware.md` | Komponenten, Pin-Abgleich, Mechanik, LEDs, SD, Potis, Strom, offene Hardware-Punkte |
| `software.md` | Firmware-Build und -Config, HTTP-Vertrag, Web-App, Aufbau und offene Client-Punkte |
| `sicherheit.md` | Not-Aus, Homing, Abnahmekriterien, Sicherheitsgrundsätze |
| `testablauf.md` | Schritt-für-Schritt-Test am Prototyp, Hardware-Checkliste, Protokoll |
| `entscheidungen.md` | Festgelegtes, offene Punkte, Entscheidungsprotokoll |
| `quellen.md` | Quellenverzeichnis inkl. Lizenz- und Formularhinweisen |
| `firmware/` | Firmware-Dokus: API, Befehle, Portierung, Coding Style |
| `DIAGRAM.md` | Vorhandene Diagramme |
| `../README.md` | Repo-Einstieg |
| `../AGENTS.md` | Projektregeln, Ordner-Tabus, Belegpflicht |

Neue `.md`-Dateien bitte hier unter `docs/` anlegen, nicht in Unterordnern von
`hardware/` oder `src/`. Verschachtelte FluidNC-Upstream-Dokus bleiben Teil der
Firmware-Arbeitskopie. `docs/firmware/` enthält englische Upstream-Texte; die
deutschen Hinweise stehen in den übrigen Dateien.

## Pin-Quelle — bitte beachten

`hardware/fluidnc/config.yaml` ist die **einzige** Stelle, an der Pin-Nummern und
aktive Pegel stehen. `docs/hardware.md` erklärt, was die Signale bedeuten und
welche Werte noch gemessen werden müssen; es wiederholt keine Pins. Wenn ein
Pin sich ändert, wird nur die `config.yaml` geändert und anschließend der
Abgleich in `hardware.md` abgehakt. So kann die Doku nicht veralten.
