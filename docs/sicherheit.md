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

- [ ] **Sicherheitskonzept:** Not-Aus + mechanische Endanschläge + Strombegrenzung — wer verantwortet was?
- [ ] **Achs-Benennung** verbindlich: X = θ (Rotation), Y = ρ (Radial) — in Doku, Code, Schaltplan und `config.yaml` gleich.
- [ ] **Ein-Controller-Prinzip** bestätigen: kein Raspberry Pi, kein zweiter ESP32, kein WLED.
- [ ] **Abnahmekriterien:** Wann gilt der Tisch als funktionsfähig? Genauigkeit, Wiederholbarkeit.
- [ ] **Referenz-Testmuster:** Welches Muster nutzen wir zum Einfahren/Abnehmen?

## Verweise

- `hardware.md` — Strom, Not-Aus, Endschalter, mechanische Anschläge
- `architektur.md` — Fehlerfälle und Sicherheitsgrundsätze im Systemzusammenhang
- `entscheidungen.md` — Offene Entscheidungen mit Verantwortlichen
