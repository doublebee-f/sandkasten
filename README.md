# DIY Kinetischer Sandtisch

Einstieg: [`docs/README.md`](docs/README.md) — aktueller Stand, verbindliche
Quellen und Links zu allen Themen.

Pins nur in [`hardware/fluidnc/config.yaml`](hardware/fluidnc/config.yaml).
Offene Punkte: [`docs/entscheidungen.md`](docs/entscheidungen.md).
Projektregeln: [`AGENTS.md`](AGENTS.md).

## Online-Vorschau

Die Web-App wird bei Pushes auf `main` automatisch gebaut und auf GitHub Pages veröffentlicht:
<https://doublebee-f.github.io/sandkasten/>

- Muster-Studio, Vorschau und `.thr`-Export sind dort voll nutzbar.
- Die Live-Tischsteuerung funktioniert nur im lokalen WLAN (Build unter
  `http://192.168.0.1/app/`): Eine HTTPS-Seite darf keine unverschlüsselten
  HTTP-Anfragen an den ESP32 senden (Mixed Content, CORS, Private Network Access).
- Deployment: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml);
  in den Repo-Einstellungen muss unter „Pages" die Quelle „GitHub Actions" sein.

## Lizenz

- Eigener Code (Web-App, Dokumentation, Konfiguration): MIT – siehe [`LICENSE`](LICENSE).
- Firmware in [`src/firmware/`](src/firmware/): GPLv3 – Fork von FluidNC bzw.
  dune-weaver-firmware, siehe [`src/firmware/LICENSE`](src/firmware/LICENSE).
- Eingebundene bzw. referenzierte Fremdprojekte (Sandify: MIT, Dune Weaver:
  GPL-3.0/kommerziell) behalten ihre jeweiligen Lizenzen; Übersicht in
  [`docs/quellen.md`](docs/quellen.md).
