# Sicherheit, Integration & Abnahme

## Grundsätze

- **Software ist nie die einzige Schutzmaßnahme.** Not-Aus und mechanische
  Endanschläge gehören in die Hardware.
- Endschalter in **NC-Logik** verdrahten (Drahtbruch wirkt wie ausgelöst).
- Verfahrwege mechanisch begrenzen, weil `soft_limits: false` gilt.
- Position ist nach Neustart unbekannt: vor Bewegungen **manuell referenzieren**;
  `startup_line0: $Sand/Home` bleibt bis zur Abnahme auskommentiert (Entscheidung Nr. 3).
- LEDs mit eigener, abgesicherter Versorgung; sie dürfen die Bewegungssteuerung nicht abschalten.
- 4 MB Flash sind das Minimum (Image ca. 86 % voll) — bei Updates im Auge behalten.
- mDNS sparsam (≤ 10 Anfragen/s), Status-Polling bei Heap-Druck drosseln.
- ADC-Pins niemals mit 5 V beaufschlagen; nur 3,3-V-Potentiometer.

Das Fehlerfall-Matrix (Board offline, WLAN weg, 503/low heap, SD-Fehler, Alarm,
Watchdog, OTA während Job, Not-Aus) steht in `architektur.md`, Abschnitt 6.

## Noch zu klären

Für den Prototyp sind **Crash-Homing** gegen den stabilen Mittelanschlag und
der **Netzschalter als Not-Aus-Übergangslösung** festgelegt (Nr. 3/6). Offen
bleiben das endgültige Sicherheitskonzept mit Pilztaster, die Vermessung der
Verfahrwege und die Abnahmekriterien — siehe
[`entscheidungen.md`](entscheidungen.md), Abschnitt „Noch offen". Der konkrete
Testablauf inklusive Abbruchkriterien steht in [`testablauf.md`](testablauf.md).
Festgelegt sind außerdem das Ein-Controller-Prinzip (siehe `architektur.md`,
Abschnitt 7.1) und die Achs-Benennung **X = θ / Y = ρ** (Nr. 11).

## Verweise

- `hardware.md` — Strom, Not-Aus, Endschalter, mechanische Anschläge
- `architektur.md` — Fehlerfälle und Sicherheitsgrundsätze im Systemzusammenhang
- `entscheidungen.md` — Offene Entscheidungen mit Verantwortlichen
