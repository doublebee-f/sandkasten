// AnalogControls - liest zwei Potentiometer per ADC ein und steuert darueber
// die LED-Helligkeit sowie den Feedrate-Override.
//
// Quelle: original-source/dune-weaver-firmware/FluidNC/src/Machine/UserInputs.cpp
//         original-source/dune-weaver-firmware/FluidNC/src/Machine/UserInputs.h
//         original-source/dune-weaver-firmware/FluidNC/src/Config.h (FeedOverride-Grenzen)
//         original-source/dune-weaver-firmware/FluidNC/src/Leds.cpp (Helligkeits-Override)
// Uebernommen: Aufbau eines Machine-Moduls (Configurable, group()/init()),
//              Pin-Konfiguration ueber den Configuration-Handler sowie die
//              FeedOverride-Grenzen (FeedOverride::Min/Max).
// Neu:         Eigentliche ADC-Auswertung (ESP32 Arduino-Core), Mittelwertbildung,
//              Deadband und ein eigener FreeRTOS-Task.
//
// Diese Datei ist eine Eigenentwicklung fuer unseren Sandtisch. Sie steht
// wie der Rest der Firmware unter GPLv3 (siehe LICENSE im Firmware-Repo).

#pragma once

#include "../Configuration/Configurable.h"
#include "../Pin.h"

#include <cstdint>

namespace Machine {

    // Liest bis zu zwei analoge Eingaenge zyklisch in einem eigenen Task:
    //   * brightness_pin -> Leds::setPotBrightness() (0..255)
    //   * feed_pin       -> sys.f_override (FeedOverride::Min..Max)
    // Beide Zuordnungen sind optional; fehlt ein Pin, bleibt die jeweilige
    // Funktion unveraendert.
    class AnalogControls : public Configuration::Configurable {
    public:
        AnalogControls() = default;

        void group(Configuration::HandlerBase& handler) override;
        void init();

        // Wird vom FreeRTOS-Task aufgerufen und kehrt nicht zurueck.
        void taskLoop();

    private:
        // --- Konfiguration (YAML-Sektion `analog_controls:`) ---

        // Poti 1: LED-Helligkeit
        Pin     _brightness_pin;
        int32_t _brightness_min_mv = 0;     // ADC-Millivolt bei Poti-Stellung "min"
        int32_t _brightness_max_mv = 3300;  // ADC-Millivolt bei Poti-Stellung "max"
        bool    _brightness_invert = false; // Richtung umdrehen (Poti falsch herum)

        // Poti 2: Feedrate-Override
        Pin     _feed_pin;
        int32_t _feed_min_mv      = 0;
        int32_t _feed_max_mv      = 3300;
        bool    _feed_invert      = false;
        int32_t _feed_min_percent = 10;   // == FeedOverride::Min
        int32_t _feed_max_percent = 200;  // == FeedOverride::Max

        // Gemeinsame Abtastparameter
        int32_t _poll_ms          = 50;  // Pause zwischen zwei Messungen
        int32_t _samples          = 8;   // Messungen pro Mittelwert
        int32_t _deadband_percent = 1;   // Aenderungen darunter werden ignoriert

        bool _running = false;

        // Native GPIO-Nummern (aus Pin::getNative()), -1 = nicht konfiguriert.
        int _brightness_gpio = -1;
        int _feed_gpio       = -1;

        // Zuletzt angewendete Werte in Promille (0..1000), -1 = noch nie.
        int _last_brightness_permille = -1;
        int _last_feed_permille       = -1;

        // Gemittelter ADC-Wert eines GPIOs in Millivolt.
        int32_t readMillivolts(int gpio);

        // Millivolt -> 0..1000 Promille, inkl. Invertierung und Klemmen.
        int permille(int32_t mv, int32_t min_mv, int32_t max_mv, bool invert) const;

        static void taskEntry(void* arg);
    };

}  // namespace Machine
