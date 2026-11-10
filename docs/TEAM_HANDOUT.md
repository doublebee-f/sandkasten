# Sandtisch – So spielt alles zusammen

**Ein Satz:** Der Nutzer wählt ein Muster, die Software rechnet es in Fahrbefehle um, der ESP32 bewegt die Motoren, die Mechanik zeichnet das Muster in den Sand.

## Die drei Ebenen

```mermaid
flowchart TD
    U["Nutzer<br/>wählt ein Muster"] --> SW1

    subgraph L1["EBENE 1 · Software"]
        SW1["Web-Oberfläche<br/>Muster · Playlists · Vorschau"]
        SW2["Umrechnung<br/>Muster → Fahrbefehle"]
        SW1 --> SW2
    end

    SW2 -- "S1 · USB-Kabel oder WLAN<br/>Fahrbefehl + Status" --> E1

    subgraph L2["EBENE 2 · Elektronik (ESP32 + FluidNC)"]
        E1["Bewegungssteuerung<br/>führt Fahrbefehle aus"]
        E2["Motortreiber<br/>verstärken die Signale"]
        E1 --> E2
    end

    E2 -- "S2 · elektrische Signale<br/>STEP / DIR / ENABLE" --> M1

    subgraph L3["EBENE 3 · Mechanik & Hardware"]
        M1["Schrittmotoren<br/>drehen und schieben"]
        M2["Riemen · Getriebe · Magnet<br/>bewegen die Kugel im Sand"]
        M3["Endschalter & LEDs"]
        M1 --> M2
    end

    M3 -. "Signal: ausgelöst? / LED an" .-> E1
    E1 -. "Rückmeldung: Position · Fehler · Fertig" .-> SW2
```

## Ein typischer Ablauf

```mermaid
sequenceDiagram
    actor N as Nutzer
    participant SW as Software
    participant ESP as ESP32 / FluidNC
    participant MEC as Motoren & Mechanik

    N->>SW: Muster starten
    SW->>SW: Muster in Fahrbefehle umrechnen
    SW->>ESP: Fahre zu Position X/Y
    ESP->>MEC: Schrittimpulse
    MEC-->>ESP: Bewegung ausgeführt
    ESP-->>SW: Befehl bestätigt
    SW-->>N: Fortschritt anzeigen
    Note over SW,ESP: dieser Austausch läuft<br/>für jeden Punkt des Musters
    ESP-->>SW: Maschine steht / fertig
    SW-->>N: Muster fertig
```

## Checkliste für unser Team-Meeting

**Was muss die Elektronik liefern?**
- Pin-Belegung: Welcher ESP32-Pin steuert welchen Motor (Takt, Richtung, Freigabe)?
- Endschalter: Typ (normal offen oder geschlossen), Montageort und aktives Signal.
- LEDs: Anzahl, Typ und ob sie am ESP32, an einem eigenen Controller oder am Rechner hängen.
- Anbindung: USB-Kabel oder WLAN? Dazu Stromversorgung und Not-Aus.

**Was muss die Mechanik liefern?**
- Verfahrwege in mm: maximaler Weg für Drehung und Radialbewegung, inklusive Sicherheitsabstand.
- Homing: In welche Richtung fährt die Achse zum Nullpunkt – gegen einen Anschlag oder auf einen Sensor?
- Geschwindigkeit und Beschleunigung: Was sind Motoren, Riemen und Sand zumutbar?
- Übersetzung: Riemenscheiben, Getriebe oder Spindel – daraus entstehen die Schritte pro Millimeter.

**Was liefert die Software?**
- Web-Oberfläche: Musterbibliothek, Playlists, Vorschau, Start/Stopp.
- Muster-Umrechnung: Winkel und Abstand werden zu Millimeter-Bewegungen (Vorschlag: in der Software, wie bei Dune Weaver).
- Steuerung und Überwachung: Verbindung aufbauen, Status anzeigen, Fehler und Homing melden.
- Einstellwerte: Tischgröße, Geschwindigkeit und Übersetzung als konfigurierbare Werte.

## Die 3 Entscheidungen, die wir heute treffen müssen

1. **USB-Kabel oder WLAN** zwischen Software und ESP32?
2. **Homing per Sensor oder gegen einen Anschlag?**
3. **LED-Steuerung:** eigener ESP32/Controller oder am Haupt-ESP32 bzw. Rechner?
