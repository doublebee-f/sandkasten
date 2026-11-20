# Softwarearchitektur

Zurück zum [Dokumentations-Einstieg](README.md).

```mermaid
flowchart LR
    %% --------------------------------------------------
    %% 1. MOBILES ENDGERÄT
    %% --------------------------------------------------
    subgraph Device ["<span style='font-size:19px;'><b><u>Mobiles Endgerät</u></b></span>"]
        direction TB
        subgraph WEBAPP ["<span style='font-size:15px;'><b><u>Web-App / Bedienoberfläche</u></b></span>"]
            direction TB
            UI_PATTERNS["<div style='text-align:left;'><b>Muster & Playlists</b><br/><br/>• Muster auswählen, erstellen & starten<br/><br/>• Playlists erstellen & verwalten</div>"]
            UI_CTRL["<div style='text-align:left;'><b>Steuerung</b><br/><br/>• Liveanzeige & Status sehen<br/><br/>• Tisch manuell steuern<br/><br/>• LEDs einstellen</div>"]
            UI_SETT["<div style='text-align:left;'><b>Einstellungen</b><br/><br/>• Aufräummuster / Sandglätten konfigurieren<br/><br/>• Grundlegende Optionen (z. B. WLAN)</div>"]
        end
    end

    %% --------------------------------------------------
    %% 2. NETZWERKSCHNITTSTELLE (WLAN)
    %% --------------------------------------------------
    subgraph WLAN_IF ["<span style='font-size:19px;'><b><u>Netzwerkschnittstelle (WLAN)</u></b></span>"]
        direction TB
        IF_CMD["<div style='text-align:left;'><b>Web-App ➔ ESP32</b><br/><br/>• Steuerbefehle & Musterdaten senden<br/><br/>• Einstellungen anpassen</div>"]
        IF_STAT["<div style='text-align:left;'><b>ESP32 ➔ Web-App</b><br/><br/>• Live-Status liefern<br/><br/>• Musterliste & Vorschau übertragen</div>"]
    end

    %% --------------------------------------------------
    %% 3. ESP32 CONTROLLER
    %% --------------------------------------------------
    subgraph ESP ["<span style='font-size:19px;'><b><u>ESP32 Controller (MKS-DLC32 V2.1)</u></b></span>"]
        direction TB
        subgraph WEBSERVER ["<span style='font-size:15px;'><b><u>Webserver</u></b></span>"]
            direction TB
            HTTP_IN["<div style='text-align:left;'><b>Anfragenverarbeitung</b><br/><br/>• Empfängt Befehle der Web-App<br/><br/>• Leitet Aktionen an die Firmware weiter</div>"]
            HTTP_OUT["<div style='text-align:left;'><b>Statusrückmeldung</b><br/><br/>• Stellt Tisch- & Systemzustand bereit<br/><br/>• Beantwortet Statusabfragen der Web-App</div>"]
        end

        subgraph FW ["<span style='font-size:15px;'><b><u>FluidNC Firmware</u></b></span>"]
            direction TB
            EXEC["<div style='text-align:left;'><b>Ablaufsteuerung</b><br/><br/>• Playlists verarbeiten<br/><br/>• Befehle verwalten</div>"]
            KIN["<div style='text-align:left;'><b>Polarkoordinaten-Umrechnung</b><br/><br/>• Liest zeilenweise Winkel θ & Radius ρ aus dem Speicher<br/><br/>• Rechnet Polarkoordinaten in Motorwege & Schrittimpulse um<br/><br/>• Berücksichtigt die Getriebeübersetzung</div>"]
            EXEC --> KIN
        end

        SD[("<b>microSD-Karte</b><br/><br/><div style='text-align:left;'>• Musterdateien (.thr = Theta/Rho Polarkoordinaten)<br/><br/>• Playlists<br/><br/>• Web-App-Dateien</div>")]

        WEBSERVER <--> FW
        FW <--> SD
    end

    %% --------------------------------------------------
    %% 4. HARDWARESCHNITTSTELLEN
    %% --------------------------------------------------
    subgraph HW_IF ["<span style='font-size:19px;'><b><u>Hardwareschnittstellen</u></b></span>"]
        direction TB
        IF_LED["<div style='text-align:left;'><b>ESP32 ➔ LED-Streifen</b><br/><br/>• Überträgt Farbwerte & Helligkeitssignale<br/><br/>• Steuert Lichteffekte</div>"]
        IF_MOT["<div style='text-align:left;'><b>ESP32 ➔ Motortreiber</b><br/><br/>• Sendet Schritt- & Richtungsimpulse<br/><br/>• Aktiviert und deaktiviert die Motoren</div>"]
    end

    %% --------------------------------------------------
    %% 5. ELEKTRONIK & MECHANIK
    %% --------------------------------------------------
    subgraph Hardware ["<span style='font-size:19px;'><b><u>Elektronik & Mechanik</u></b></span>"]
        direction TB
        subgraph HW_MODULES ["<span style='font-size:15px;'><b><u>Hardwarekomponenten</u></b></span>"]
            direction TB
            DRV["<div style='text-align:left;'><b>Motortreiber (TMC2209)</b><br/><br/>• Angesteuert über I2SO-Register</div>"]
            MOT["<div style='text-align:left;'><b>Schrittmotoren</b><br/><br/>• Motor 1: Drehachse (Winkel θ)<br/><br/>• Motor 2: Radialachse (Radius ρ)</div>"]
            MECH["<div style='text-align:left;'><b>Mechanische Umsetzung</b><br/><br/>• Riemen, Getriebe & Magnet</div>"]
            LED["<div style='text-align:left;'><b>LED-Beleuchtung</b><br/><br/>• WS2812B Streifen an Pin 18</div>"]
            
            DRV --> MOT
            MOT --> MECH
        end
    end

    %% --------------------------------------------------
    %% SCHNITTSTELLEN (VERBINDUNGEN ZWISCHEN KNOTEN)
    %% --------------------------------------------------
    UI_PATTERNS --> IF_CMD --> HTTP_IN
    HTTP_OUT --> IF_STAT --> UI_CTRL

    EXEC --> IF_LED --> LED
    KIN --> IF_MOT --> DRV

    %% --------------------------------------------------
    %% FARBCODIERUNG & SIZING (STYLES)
    %% --------------------------------------------------
    style Device fill:#edf2f7,stroke:#1e3a8a,stroke-width:2px;
    style WLAN_IF fill:#f1f5f9,stroke:#475569,stroke-width:2px;
    style ESP fill:#edf2f7,stroke:#1e3a8a,stroke-width:2px;
    style HW_IF fill:#f1f5f9,stroke:#475569,stroke-width:2px;
    style Hardware fill:#edf2f7,stroke:#1e3a8a,stroke-width:2px;

    style WEBAPP fill:#fff3e6,stroke:#d97706,stroke-width:2px;
    style WEBSERVER fill:#fff3e6,stroke:#d97706,stroke-width:2px;
    style FW fill:#fff3e6,stroke:#d97706,stroke-width:2px;
    style HW_MODULES fill:#fff3e6,stroke:#d97706,stroke-width:2px;

    classDef nodeBox fill:#ffffff,stroke:#cbd5e1,stroke-width:1.5px,white-space:nowrap;
    class UI_PATTERNS,UI_CTRL,UI_SETT,IF_CMD,IF_STAT,HTTP_IN,HTTP_OUT,EXEC,KIN,SD,IF_MOT,IF_LED,DRV,MOT,MECH,LED nodeBox;
```


## 6. Der Ablauf in der Praxis

### 6.1 Vom Fingertipp zum Sand

```mermaid
sequenceDiagram
    actor N as Nutzer
    participant APP as Web-App im Browser
    participant FW as Firmware auf dem ESP32
    participant SD as SD-Karte
    participant MOT as Motoren & Mechanik

    N->>APP: Muster auswählen und starten
    APP->>FW: Startbefehl über WLAN
    FW->>SD: Musterdatei öffnen und lesen

    loop für jeden Punkt im Muster
        SD-->>FW: Winkel und Radius
        FW->>FW: in Motorweg umrechnen
        FW->>MOT: Bewegung ausführen
    end

    APP->>FW: Status abfragen (etwa einmal pro Sekunde)
    FW-->>APP: Zustand · Fortschritt · Position
    FW-->>APP: fertig
    APP-->>N: Fortschrittsbalken und Meldung
```

### 6.2 Die fünf Schritte in Worten

| Schritt | Wer | Was passiert |
|---|---|---|
| 1 | Nutzer | wählt ein Muster in der Web-App |
| 2 | Web-App | schickt einen Startbefehl an den ESP32 |
| 3 | Firmware | liest das Muster von der SD-Karte |
| 4 | Firmware | rechnet jeden Punkt in Motorweg um und bewegt die Achsen |
| 5 | Web-App | fragt den Status ab und zeigt den Fortschritt |

> **Sprechnotiz:** „Das ist der ganze Kreislauf. Wichtig ist: Die Web-App schickt nur einen Startbefehl. Danach arbeitet der ESP32 selbstständig. Die App schaut nur zu und zeigt den Fortschritt. Deshalb ist der Tisch nicht von der Verbindung abhängig.“

---

## 8. Was wir vom Team brauchen

| Thema | Von wem | Warum die Software das braucht | Status |
|---|---|---|---|
| **Geometriewerte** (Weg pro Umdrehung, Radialhub, Übersetzung) | Mechanik | Ohne sie kann kein Muster in Bewegung übersetzt werden | offen |
| **Schritte pro Millimeter** (gemessen) | Mechanik + Elektronik | Bestimmt die Genauigkeit jeder Bewegung | offen |
| **Verfahrwege und Endanschläge** | Mechanik | Sicherheitsgrenzen für die Software | offen |
| **Referenzfahrt / Nullpunkt** | Mechanik + Elektronik | Startpunkt nach jedem Einschalten | offen |
| **Not-Aus-Konzept** | Elektronik | Sicherheit darf nicht von der Software abhängen | offen |
| **Signalfestlegung** (Schaltplan ↔ Firmware-Konfiguration) | Elektronik | Widerspruchsfreie Schnittstelle | offen |
| **Lizenz- und Weitergabefrage** | Team | Wir bauen auf Open-Source-Projekten auf | offen |

> **Sprechnotiz:** „Das ist keine lange Wunschliste, sondern der kleinste gemeinsame Nenner. Wenn wir diese sieben Punkte klären, kann die Software parallel zu euch weiterarbeiten.“

---


