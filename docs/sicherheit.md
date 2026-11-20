# Sicherheit, Integration & Abnahme

## Grundsätze

- **Software ist nie die einzige Schutzmaßnahme.** Not-Aus und mechanische
  Endanschläge gehören in die Hardware.
- Endschalter in **NC-Logik** verdrahten (Drahtbruch wirkt wie ausgelöst).
- Verfahrwege mechanisch begrenzen, weil `soft_limits: false` gilt.
- Homing nach jedem Stromausfall erzwingen; Position ist nach Neustart unbekannt.
- LEDs mit eigener, abgesicherter Versorgung; sie dürfen die Bewegungssteuerung nicht abschalten.
- 4 MB Flash sind das Minimum (Image ca. 86 % voll) — bei Updates im Auge behalten.
- mDNS sparsam (≤ 10 Anfragen/s), Status-Polling bei Heap-Druck drosseln.
- ADC-Pins niemals mit 5 V beaufschlagen; nur 3,3-V-Potentiometer.

Das Fehlerfall-Matrix (Board offline, WLAN weg, 503/low heap, SD-Fehler, Alarm,
Watchdog, OTA während Job, Not-Aus) steht in `architektur.md`, Abschnitt 6.

## Noch zu klären

Sicherheitskonzept, Not-Aus und Abnahmekriterien stehen als einzige Liste in
[`entscheidungen.md`](entscheidungen.md), Abschnitt „Noch offen". Festgelegt
sind das Ein-Controller-Prinzip (siehe `architektur.md`, Abschnitt 7.1) und die
Achs-Benennung **X = θ / Y = ρ** (Entscheidungsprotokoll Nr. 11).

## Verweise

- `hardware.md` — Strom, Not-Aus, Endschalter, mechanische Anschläge
- `architektur.md` — Fehlerfälle und Sicherheitsgrundsätze im Systemzusammenhang
- `entscheidungen.md` — Offene Entscheidungen mit Verantwortlichen
