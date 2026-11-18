// LED-Editor als Modal.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte
//         src/firmware/COMMANDS.md (Tabelle: Wirkung, Farbquelle, Speed- und
//         Intensity-Bedeutung je Effekt)
//         src/firmware/FluidNC/src/Leds.cpp (Effekt- und Paletten-IDs)
// Uebernommen: Ring-Vorschau, Effekt-/Palettenwahl, Helligkeit/Speed/
// Intensitaet als Schieber, Live-Vorgabe ohne Flash-Schreiben.
// Angepasst: React statt Svelte; direkter Aufruf von `/sand_led` ueber den
// TableClient statt eines Node-Backends. Die Firmware kennt keinen
// Power-Parameter - Ausschalten laeuft deshalb ueber den Effekt "off".
// Neu (Eigenentwicklung):
//  - Die Vorschau animiert den gewaehlten Effekt wirklich (siehe
//    `ledPreview.ts`), statt nur die Palette zu zeigen.
//  - Der Editor folgt der Firmware: Farbwaehler, Palette und der zweite
//    Regler erscheinen nur, wenn der Effekt sie auch benutzt.
//  - Effekte und Paletten stehen in scrollbaren Listen mit Vorschau.

import { useEffect, useMemo, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { LedParams, SandStatus } from '../api/types'
import { LedRing } from './LedRing'
import { LED_EFFECTS, LED_PALETTES, findEffect, findPalette, normalizeHex } from './ledOptions'

interface LedEditorProps {
  client: TableClient
  status: SandStatus | null
  onClose: () => void
  onChanged: () => void
}

const DEFAULT_COLOR = '#FFB060'
const DEFAULT_COLOR2 = '#0040FF'

/** Regler mit Symbolen an beiden Enden (z. B. Schildkröte und Hase). */
function SliderField({
  label,
  value,
  display,
  iconStart,
  iconEnd,
  onChange,
  onCommit,
}: {
  label: string
  value: number
  display: string
  iconStart: string
  iconEnd: string
  onChange: (value: number) => void
  onCommit: () => void
}) {
  return (
    <label className="field">
      <span className="field__row">
        <span>{label}</span>
        <strong>{display}</strong>
      </span>
      <span className="slider-row">
        <span className="slider-row__icon" aria-hidden="true">
          {iconStart}
        </span>
        <input
          className="range"
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          onPointerUp={onCommit}
          onKeyUp={onCommit}
        />
        <span className="slider-row__icon" aria-hidden="true">
          {iconEnd}
        </span>
      </span>
    </label>
  )
}

export function LedEditor({ client, status, onClose, onChanged }: LedEditorProps) {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const [effect, setEffect] = useState(status?.led.effect || 'rainbow')
  /** Letzter Effekt, der nicht "off" war - fuer den Schalter in der Ringmitte. */
  const [lastEffect, setLastEffect] = useState(status?.led.effect && status.led.effect !== 'off' ? status.led.effect : 'rainbow')
  const [palette, setPalette] = useState('rainbow')
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [color2, setColor2] = useState(DEFAULT_COLOR2)
  const [brightness, setBrightness] = useState(status?.led.brightness ?? 40)
  const [speed, setSpeed] = useState(50)
  const [intensity, setIntensity] = useState(128)

  // Beim Oeffnen die gespeicherten $LED/...-Werte laden. Waehrend der Laufzeit
  // arbeitet der Editor rein lokal und sendet nur die geaenderten Felder.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    client
      .settings()
      .then((settings) => {
        if (cancelled) return
        const loadedEffect = settings['LED/Effect'] ?? (status?.led.effect || 'rainbow')
        setEffect(loadedEffect)
        if (loadedEffect !== 'off') setLastEffect(loadedEffect)
        setPalette(settings['LED/Palette'] ?? 'rainbow')
        setColor(normalizeHex(settings['LED/Color'] ?? DEFAULT_COLOR))
        setColor2(normalizeHex(settings['LED/Color2'] ?? DEFAULT_COLOR2, DEFAULT_COLOR2))

        const nextBrightness = Number(settings['LED/Brightness'])
        const nextSpeed = Number(settings['LED/Speed'])
        const nextIntensity = Number(settings['LED/Intensity'])
        if (Number.isFinite(nextBrightness)) setBrightness(clampByte(nextBrightness))
        if (Number.isFinite(nextSpeed)) setSpeed(clampSpeed(nextSpeed))
        if (Number.isFinite(nextIntensity)) setIntensity(clampByte(nextIntensity))
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // Nur beim ersten Oeffnen laden; status ist zu diesem Zeitpunkt gesetzt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client])

  async function push(patch: LedParams, label: string) {
    setBusy(label)
    setError(null)
    setMessage(null)
    try {
      await client.setLed(patch)
      setMessage(`${label} übernommen`)
      onChanged()
    } catch (err) {
      setError(`${label}: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  /** Effekt waehlen und merken (fuer den Ein-/Ausschalter). */
  function chooseEffect(next: string, label = 'Effekt') {
    setEffect(next)
    if (next !== 'off') setLastEffect(next)
    void push({ effect: next }, label)
  }

  /**
   * LEDs ein- und ausschalten.
   *
   * Die Firmware kennt keinen `power`-Parameter - ausgeschaltet wird der
   * Effekt "off" (siehe `Leds.h`). Der Schalter merkt sich den letzten
   * Effekt und stellt ihn wieder her.
   */
  function togglePower() {
    chooseEffect(effect === 'off' ? lastEffect : 'off', effect === 'off' ? 'LEDs an' : 'LEDs aus')
  }

  const current = useMemo(() => findEffect(effect), [effect])
  const currentPalette = useMemo(() => findPalette(palette), [palette])

  // Was der Effekt ueberhaupt benutzt - danach richtet sich die Anzeige.
  const usesPalette = current.colorSource === 'palette'
  const usesColor = current.colorSource === 'color' || current.colorSource === 'both'
  const usesColor2 = current.colorSource === 'both'

  const brightnessPercent = Math.round((brightness / 255) * 100)
  const speedPercent = Math.round(((speed - 1) / 254) * 100)
  const intensityPercent = Math.round((intensity / 255) * 100)

  // Symbole fuer die Regler: links = wenig, rechts = viel.
  const intensityIcons = /anzahl/i.test(current.intensityLabel ?? '')
    ? { start: '◦', end: '● ● ●' }
    : { start: '▁', end: '▉' }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="led-title">
        <div className="modal__head">
          <div>
            <p className="eyebrow">Licht</p>
            <h2 id="led-title" className="modal__title">
              LED-Steuerung
            </h2>
            <p className="panel-subtitle">Effekt, Palette und Helligkeit wirken sofort – ohne Flash-Schreiben.</p>
          </div>
          <button type="button" className="icon-button" aria-label="LED-Steuerung schließen" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="modal__body">
          <div className="led-preview" aria-label="Animierte LED-Ring-Vorschau" role="img">
            <LedRing
              effect={effect}
              palette={palette}
              color={color}
              color2={color2}
              brightness={brightness}
              speed={speed}
              intensity={intensity}
            >
              <button
                type="button"
                className="led-preview__core led-preview__power"
                onClick={() => void togglePower()}
                disabled={busy !== null}
                aria-label={effect === 'off' ? 'LEDs einschalten' : 'LEDs ausschalten'}
                title={effect === 'off' ? 'Einschalten' : 'Ausschalten'}
              >
                {effect === 'off' ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M18.4 6.6a9 9 0 1 1-12.8 0" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M12 3v9" strokeLinecap="round" />
                  </svg>
                )}
                <span className="led-preview__label">{effect === 'off' ? 'Aus' : 'An'}</span>
              </button>
            </LedRing>
          </div>

          <p className="led-current">
            <strong>{current.label}</strong>
            <span>{current.description}</span>
          </p>

          <div className="led-section-head">
            <h3>Effekt</h3>
            <span>{LED_EFFECTS.length}</span>
          </div>

          <div className="led-effect-list" role="radiogroup" aria-label="Effekt wählen">
            {LED_EFFECTS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={option.id === effect}
                className={`led-effect${option.id === effect ? ' led-effect--on' : ''}`}
                onClick={() => chooseEffect(option.id)}
              >
                <span className="led-effect__preview" aria-hidden="true">
                  <LedRing
                    className="led-preview__ring--mini"
                    effect={option.id}
                    palette={palette}
                    color={color}
                    color2={color2}
                    brightness={255}
                    speed={speed}
                    intensity={intensity}
                    count={16}
                    snapshot
                  />
                </span>
                <span className="led-effect__text">
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </span>
                {option.id === effect && (
                  <span className="led-effect__check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>

          {usesPalette && (
            <>
              <div className="led-section-head">
                <h3>Palette</h3>
                <span>{currentPalette.label}</span>
              </div>

              <div className="led-palette-list" role="radiogroup" aria-label="Palette wählen">
                {LED_PALETTES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={option.id === palette}
                    className={`led-palette${option.id === palette ? ' led-palette--on' : ''}`}
                    onClick={() => {
                      setPalette(option.id)
                      void push({ palette: option.id }, 'Palette')
                    }}
                  >
                    <span className="led-palette__strip" aria-hidden="true">
                      {option.colors.map((value, index) => (
                        <i key={index} style={{ background: value }} />
                      ))}
                    </span>
                    <span className="led-palette__name">{option.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {(usesColor || usesColor2) && (
            <>
              <div className="led-section-head">
                <h3>Farbe</h3>
                <span>{usesColor2 ? 'zwei Farben' : 'eine Farbe'}</span>
              </div>

              <div className="led-grid">
                {usesColor && (
                  <label className="field">
                    <span>Farbe</span>
                    <span className="color-field">
                      <input
                        type="color"
                        value={color}
                        aria-label="LED-Farbe"
                        onChange={(event) => {
                          const next = normalizeHex(event.target.value, DEFAULT_COLOR)
                          setColor(next)
                          void push({ color: next.slice(1) }, 'Farbe')
                        }}
                      />
                      <code>{color.toUpperCase()}</code>
                    </span>
                    <small>Für „{current.label}" verwendet.</small>
                  </label>
                )}

                {usesColor2 && (
                  <label className="field">
                    <span>Zweitfarbe</span>
                    <span className="color-field">
                      <input
                        type="color"
                        value={color2}
                        aria-label="LED-Zweitfarbe"
                        onChange={(event) => {
                          const next = normalizeHex(event.target.value, DEFAULT_COLOR2)
                          setColor2(next)
                          void push({ color2: next.slice(1) }, 'Zweitfarbe')
                        }}
                      />
                      <code>{color2.toUpperCase()}</code>
                    </span>
                    <small>Zweite Farbe für Verlauf und Wechsel.</small>
                  </label>
                )}
              </div>
            </>
          )}

          <div className="led-section-head">
            <h3>Regler</h3>
            <span>{current.intensityLabel ? '2 Regler' : 'Tempo & Helligkeit'}</span>
          </div>

          <div className="led-sliders">
            <SliderField
              label="Helligkeit"
              value={brightnessPercent}
              display={`${brightnessPercent} %`}
              iconStart="🌙"
              iconEnd="☀️"
              onChange={(next) => setBrightness(Math.round(next * 2.55))}
              onCommit={() => void push({ brightness }, 'Helligkeit')}
            />

            <SliderField
              label={current.speedHint ? `Tempo (${current.speedHint})` : 'Tempo'}
              value={speedPercent}
              display={String(speed)}
              iconStart="🐢"
              iconEnd="🐇"
              onChange={(next) => setSpeed(clampSpeed(Math.round(1 + (next / 100) * 254)))}
              onCommit={() => void push({ speed }, 'Tempo')}
            />

            {current.intensityLabel && (
              <SliderField
                label={current.intensityLabel}
                value={intensityPercent}
                display={String(intensity)}
                iconStart={intensityIcons.start}
                iconEnd={intensityIcons.end}
                onChange={(next) => setIntensity(Math.round(next * 2.55))}
                onCommit={() => void push({ intensity }, current.intensityLabel ?? 'Intensität')}
              />
            )}
          </div>

          {loading && <p className="hint">Einstellungen werden geladen …</p>}
          {message && <p className="notice notice--ok">{message}</p>}
          {error && <p className="notice notice--error">{error}</p>}
          <p className="hint">
            Hinweis: Die Firmware hat keinen eigenen Ein-/Ausschalter für LEDs. „LEDs aus" setzt den Effekt auf
            <code> off</code>.
          </p>
        </div>
      </div>
    </div>
  )
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

function clampSpeed(value: number): number {
  return Math.max(1, Math.min(255, Math.round(value)))
}
