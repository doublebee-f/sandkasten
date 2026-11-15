// LED-Editor als Modal.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte
// Uebernommen: Ring-Vorschau, Effekt-/Palettenwahl, Helligkeit/Speed/
// Intensitaet als Schieber, Live-Vorgabe ohne Flash-Schreiben.
// Angepasst: React statt Svelte; direkter Aufruf von `/sand_led` ueber den
// TableClient statt eines Node-Backends. Die Firmware kennt keinen
// Power-Parameter - Ausschalten laeuft deshalb ueber den Effekt "off".
// Neu: Farbwahl (primaer/zweit) als eigener Bereich.

import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { TableClient } from '../api/TableClient'
import type { LedParams, SandStatus } from '../api/types'
import { LED_EFFECTS, LED_PALETTES, normalizeHex, paletteColors } from './ledOptions'

interface LedEditorProps {
  client: TableClient
  status: SandStatus | null
  onClose: () => void
  onChanged: () => void
}

const DEFAULT_COLOR = '#FFB060'
const DEFAULT_COLOR2 = '#0040FF'

/** Farbe einer einzelnen LED in der Ringvorschau. */
function previewColor(colors: string[], effect: string, index: number): string {
  if (effect === 'off') return '#27272a'
  if (effect === 'static' || effect === 'candle') return colors[0]
  return colors[index % colors.length]
}

export function LedEditor({ client, status, onClose, onChanged }: LedEditorProps) {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const [effect, setEffect] = useState(status?.led.effect || 'rainbow')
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
        setEffect(settings['LED/Effect'] ?? (status?.led.effect || 'rainbow'))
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

  // Kopie, damit die Vorschau-Paletten im Modul nicht veraendert werden.
  const colors =
    effect === 'static' || effect === 'candle' ? [color] : [...paletteColors(palette)]
  if (effect === 'off') colors.splice(0, colors.length, '#3f3f46')
  const opacity = Math.max(0.08, Math.min(1, brightness / 255))
  const brightnessPercent = Math.round((brightness / 255) * 100)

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
            <p className="panel-subtitle">Farbe, Effekt und Helligkeit wirken sofort – ohne Flash-Schreiben.</p>
          </div>
          <button type="button" className="icon-button" aria-label="LED-Steuerung schließen" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="modal__body">
          <div className="led-preview" aria-label="Animierte LED-Ring-Vorschau" role="img">
            <div className="led-preview__ring">
              {Array.from({ length: 30 }, (_value, index) => (
                <span
                  key={index}
                  className="led-preview__dot"
                  style={
                    {
                      '--led-angle': `${index * 12}deg`,
                      '--led-color': previewColor(colors, effect, index),
                      opacity: busy ? 0.55 : opacity,
                    } as CSSProperties
                  }
                />
              ))}
              <div className="led-preview__core">
                <span className="led-preview__swatch" style={{ background: effect === 'off' ? '#3f3f46' : color }} />
                <span className="led-preview__label">{LED_EFFECTS.find((option) => option.id === effect)?.label ?? effect}</span>
              </div>
            </div>
          </div>

          <div className="led-grid">
            <label className="field">
              <span>Primärfarbe</span>
              <span className="color-field">
                <input
                  type="color"
                  value={color}
                  aria-label="LED-Primärfarbe"
                  onChange={(event) => {
                    const next = normalizeHex(event.target.value, DEFAULT_COLOR)
                    setColor(next)
                    void push({ color: next.slice(1) }, 'Primärfarbe')
                  }}
                />
                <code>{color.toUpperCase()}</code>
              </span>
              <small>Grundfarbe für Statisch, Kerze und Effekte mit einer Farbe.</small>
            </label>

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
              <small>Partnerfarbe für Verläufe und Zwei-Farben-Effekte.</small>
            </label>

            <label className="field">
              <span>Effekt</span>
              <select
                value={effect}
                onChange={(event) => {
                  const next = event.target.value
                  setEffect(next)
                  void push({ effect: next }, 'Effekt')
                }}
              >
                {LED_EFFECTS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Palette</span>
              <select
                value={palette}
                onChange={(event) => {
                  const next = event.target.value
                  setPalette(next)
                  void push({ palette: next }, 'Palette')
                }}
              >
                {LED_PALETTES.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="led-sliders">
            <label className="field">
              <span className="field__row">
                <span>Helligkeit</span>
                <strong>{brightnessPercent} %</strong>
              </span>
              <input
                className="range"
                type="range"
                min={0}
                max={100}
                step={1}
                value={brightnessPercent}
                onChange={(event) => setBrightness(Math.round(Number(event.target.value) * 2.55))}
                onPointerUp={() => void push({ brightness }, 'Helligkeit')}
                onKeyUp={() => void push({ brightness }, 'Helligkeit')}
              />
            </label>

            <label className="field">
              <span className="field__row">
                <span>Tempo</span>
                <strong>{speed}</strong>
              </span>
              <input
                className="range"
                type="range"
                min={1}
                max={255}
                step={1}
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
                onPointerUp={() => void push({ speed }, 'Tempo')}
                onKeyUp={() => void push({ speed }, 'Tempo')}
              />
            </label>

            <label className="field">
              <span className="field__row">
                <span>Intensität</span>
                <strong>{intensity}</strong>
              </span>
              <input
                className="range"
                type="range"
                min={0}
                max={255}
                step={1}
                value={intensity}
                onChange={(event) => setIntensity(Number(event.target.value))}
                onPointerUp={() => void push({ intensity }, 'Intensität')}
                onKeyUp={() => void push({ intensity }, 'Intensität')}
              />
            </label>
          </div>

          <div className="button-row">
            <button
              type="button"
              className="touch-button"
              disabled={busy !== null}
              onClick={() => {
                setEffect('off')
                void push({ effect: 'off' }, 'LED aus')
              }}
            >
              LEDs aus
            </button>
            <button type="button" className="touch-button" onClick={onClose}>
              Schließen
            </button>
          </div>

          {loading && <p className="hint">Einstellungen werden geladen …</p>}
          {message && <p className="notice notice--ok">{message}</p>}
          {error && <p className="notice notice--error">{error}</p>}
          <p className="hint">
            Hinweis: Die Firmware hat keinen eigenen Ein-/Ausschalter für LEDs. „LEDs aus“ setzt den Effekt auf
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
