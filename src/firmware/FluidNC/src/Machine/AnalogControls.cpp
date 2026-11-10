// AnalogControls - ADC-Auswertung fuer die beiden Bedienpotis.
//
// Quelle: original-source/dune-weaver-firmware/FluidNC/src/Machine/UserInputs.cpp
//         original-source/dune-weaver-firmware/FluidNC/src/Config.h
//         original-source/dune-weaver-firmware/FluidNC/src/Leds.cpp
// Uebernommen: Modul-Aufbau (Configurable + group()/init()) und die
//              FeedOverride-Grenzen (FeedOverride::Min/Max).
// Neu:         ADC-Mittelwertbildung, Promille-Kennlinie, Deadband und der
//              FreeRTOS-Task. Der Code ist Eigenentwicklung fuer unseren Tisch.
//
// Wichtig: sys.f_override wird hier direkt gesetzt. update_velocities() darf
// NICHT aus einem fremden Task aufgerufen werden (nicht thread-sicher); der
// Planner liest f_override bei jedem neuen Block und wendet den Wert damit
// automatisch an (siehe original-source/.../FluidNC/src/Planner.cpp,
// plan_compute_profile_nominal_speed).

#include "AnalogControls.h"

#include "../Config.h"  // FeedOverride::*
#include "../Leds.h"    // Leds::instance(), setPotBrightness()
#include "../Logging.h" // log_*
#include "../System.h"  // sys.f_override

#include <esp32-hal-adc.h>  // analogSetPinAttenuation(), analogReadMilliVolts()
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>

#include <cstdlib>  // abs()

namespace Machine {

    void AnalogControls::group(Configuration::HandlerBase& handler) {
        // Poti 1: LED-Helligkeit
        handler.item("brightness_pin", _brightness_pin);
        handler.item("brightness_min_mv", _brightness_min_mv, 0, 3300);
        handler.item("brightness_max_mv", _brightness_max_mv, 0, 3300);
        handler.item("brightness_invert", _brightness_invert);

        // Poti 2: Feedrate-Override
        handler.item("feed_pin", _feed_pin);
        handler.item("feed_min_mv", _feed_min_mv, 0, 3300);
        handler.item("feed_max_mv", _feed_max_mv, 0, 3300);
        handler.item("feed_invert", _feed_invert);
        handler.item("feed_min_percent", _feed_min_percent, 1, 255);
        handler.item("feed_max_percent", _feed_max_percent, 1, 255);

        // Gemeinsame Abtastparameter
        handler.item("poll_ms", _poll_ms, 10, 1000);
        handler.item("samples", _samples, 1, 64);
        handler.item("deadband_percent", _deadband_percent, 0, 50);
    }

    void AnalogControls::init() {
        if (_running) {
            return;
        }

        // Poti 1 vorbereiten (ADC1, 11 dB = Messbereich bis ca. 3,1 V).
        if (_brightness_pin.defined()) {
            if (!_brightness_pin.capabilities().has(Pin::Capabilities::ADC)) {
                log_error("AnalogControls: " << _brightness_pin.name() << " hat keine ADC-Faehigkeit");
            } else {
                _brightness_pin.setAttr(Pin::Attr::Input);
                _brightness_gpio = static_cast<int>(_brightness_pin.getNative(Pin::Capabilities::ADC));
                analogSetPinAttenuation(static_cast<uint8_t>(_brightness_gpio), ADC_11db);
                log_info("AnalogControls: LED-Helligkeit an " << _brightness_pin.name());
            }
        }

        // Poti 2 vorbereiten.
        if (_feed_pin.defined()) {
            if (!_feed_pin.capabilities().has(Pin::Capabilities::ADC)) {
                log_error("AnalogControls: " << _feed_pin.name() << " hat keine ADC-Faehigkeit");
            } else {
                _feed_pin.setAttr(Pin::Attr::Input);
                _feed_gpio = static_cast<int>(_feed_pin.getNative(Pin::Capabilities::ADC));
                analogSetPinAttenuation(static_cast<uint8_t>(_feed_gpio), ADC_11db);
                log_info("AnalogControls: Feedrate-Override an " << _feed_pin.name());
            }
        }

        if (_brightness_gpio < 0 && _feed_gpio < 0) {
            log_info("AnalogControls: keine Poti-Pins konfiguriert");
            return;
        }

        // Konfiguration plausibilisieren, damit die Kennlinie nie durch 0 teilt.
        if (_brightness_max_mv <= _brightness_min_mv) {
            log_warn("AnalogControls: brightness_min_mv >= brightness_max_mv, nutze 0..3300");
            _brightness_min_mv = 0;
            _brightness_max_mv = 3300;
        }
        if (_feed_max_mv <= _feed_min_mv) {
            log_warn("AnalogControls: feed_min_mv >= feed_max_mv, nutze 0..3300");
            _feed_min_mv = 0;
            _feed_max_mv = 3300;
        }
        // Feedrate bleibt innerhalb der von FluidNC erlaubten Grenzen.
        if (_feed_min_percent < FeedOverride::Min) {
            _feed_min_percent = FeedOverride::Min;
        }
        if (_feed_max_percent > FeedOverride::Max) {
            _feed_max_percent = FeedOverride::Max;
        }
        if (_feed_max_percent <= _feed_min_percent) {
            _feed_min_percent = FeedOverride::Min;
            _feed_max_percent = FeedOverride::Max;
        }

        _running = true;
        BaseType_t ok =
            xTaskCreate(taskEntry, "analog_controls", 3072, this, 1 /* niedrige Prioritaet */, nullptr);
        if (ok != pdPASS) {
            _running = false;
            log_error("AnalogControls: Task konnte nicht erstellt werden");
        }
    }

    void AnalogControls::taskEntry(void* arg) {
        static_cast<AnalogControls*>(arg)->taskLoop();
        vTaskDelete(nullptr);
    }

    void AnalogControls::taskLoop() {
        const int deadband = _deadband_percent * 10;  // Promille; 0 = kein Deadband

        while (true) {
            // --- Poti 1: LED-Helligkeit ---
            if (_brightness_gpio >= 0) {
                int32_t mv       = readMillivolts(_brightness_gpio);
                int     permille = this->permille(mv, _brightness_min_mv, _brightness_max_mv, _brightness_invert);

                // Deadband nur auf den ADC-Wert anwenden; der Zielwert wird
                // danach jeden Durchlauf neu gesetzt (billiger 32-Bit-Write).
                if (_last_brightness_permille < 0 ||
                    std::abs(permille - _last_brightness_permille) >= deadband) {
                    _last_brightness_permille = permille;
                    // Debug-Ausgabe dient der Kalibrierung der mV-Grenzen.
                    log_debug("AnalogControls: Helligkeit " << mv << " mV -> " << permille << "/1000");
                }

                // 0..1000 Promille -> 0..255 (gerundet).
                int brightness = (_last_brightness_permille * 255 + 500) / 1000;

                // Leds kann nullptr sein, wenn kein `leds:`-Block konfiguriert ist.
                Leds* leds = Leds::instance();
                if (leds != nullptr) {
                    leds->setPotBrightness(brightness);
                }
            }

            // --- Poti 2: Feedrate-Override ---
            if (_feed_gpio >= 0) {
                int32_t mv       = readMillivolts(_feed_gpio);
                int     permille = this->permille(mv, _feed_min_mv, _feed_max_mv, _feed_invert);

                if (_last_feed_permille < 0 || std::abs(permille - _last_feed_permille) >= deadband) {
                    _last_feed_permille = permille;
                }

                // Promille auf den konfigurierten Prozentbereich abbilden.
                int percent =
                    _feed_min_percent + (_last_feed_permille * (_feed_max_percent - _feed_min_percent) + 500) / 1000;
                if (percent < FeedOverride::Min) {
                    percent = FeedOverride::Min;
                } else if (percent > FeedOverride::Max) {
                    percent = FeedOverride::Max;
                }

                // 8-Bit-Zugriff ist auf dem ESP32 atomar; der Planner liest
                // den Wert beim naechsten Block. Kein update_velocities()
                // aus diesem Task heraus. Der Vergleich mit sys.f_override
                // stellt sicher, dass ein Reset am Programmende (z. B. durch
                // RESTORE_OVERRIDES_AFTER_PROGRAM_END) wieder aufgeholt wird.
                if (sys.f_override != static_cast<Percent>(percent)) {
                    sys.f_override = static_cast<Percent>(percent);
                    log_debug("AnalogControls: Feedrate-Override " << mv << " mV -> " << percent << "%");
                }
            }

            vTaskDelay(pdMS_TO_TICKS(_poll_ms));
        }
    }

    int32_t AnalogControls::readMillivolts(int gpio) {
        uint32_t total = 0;
        for (int32_t i = 0; i < _samples; ++i) {
            total += analogReadMilliVolts(static_cast<uint8_t>(gpio));
        }
        return static_cast<int32_t>(total / static_cast<uint32_t>(_samples));
    }

    int AnalogControls::permille(int32_t mv, int32_t min_mv, int32_t max_mv, bool invert) const {
        int32_t span = max_mv - min_mv;
        if (span <= 0) {
            return invert ? 0 : 1000;
        }

        int32_t value = ((mv - min_mv) * 1000 + span / 2) / span;  // runden
        if (value < 0) {
            value = 0;
        } else if (value > 1000) {
            value = 1000;
        }
        if (invert) {
            value = 1000 - value;
        }
        return static_cast<int>(value);
    }

}  // namespace Machine
