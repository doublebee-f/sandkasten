// LED-Editor als Modal.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/ControlTab.svelte
//         original-source/dune-weaver/frontend/src/pages/LEDPage.tsx
//         ("While Playing" / "When Idle" als Zustands-Hooks)
//         original-source/dune-weaver/frontend/src/pages/BrowsePage.tsx
//         (eigenes Browse-Modal mit animierter Vorschau)
//         docs/firmware/COMMANDS.md (Wirkung, Farbquelle, Speed- und
//         Intensity-Bedeutung je Effekt)
//         src/firmware/FluidNC/src/Leds.cpp / Leds.h (Effekt-, Paletten- und
//         Hook-IDs)
// Uebernommen: Ring-Vorschau, Effekt-/Palettenwahl, Helligkeit/Speed/
// Intensitaet als Schieber, Live-Vorgabe ohne Flash-Schreiben.
// Angepasst: React statt Svelte; direkter Aufruf von `/sand_led` ueber den
// TableClient statt eines Node-Backends. Die Firmware kennt keinen
// Power-Parameter - Ausschalten laeuft deshalb ueber den Effekt "off".
// Neu (Eigenentwicklung):
//  - Effekte, Paletten und Regler stehen als drei Tabs direkt im Editor. Ein
//    Tippen uebernimmt die Auswahl sofort; der gewaehlte Wert steht oben.
//  - Alle Listeneintraege animieren ihre Vorschau (gedrosselt auf ~12 fps).
//  - Die Feineinstellungen (Zustaende, Kugel) oeffnen ein eigenes Modal.
//  - Thumbnails rechnen weiter mit 100 % Helligkeit, damit Effekte erkennbar
//    bleiben. Der grosse Ring zeigt jetzt aber die eingestellte Helligkeit,
//    damit der Regler sichtbar wirkt.
//  - Effekte ohne Palette blenden den Paletten-Tab aus; die Farben werden in
//    einem eigenen Modal gewaehlt (25.11.2026).

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { TableClient } from '../api/TableClient'
import type { LedParams, SandStatus } from '../api/types'
import { CloseIcon } from './CloseIcon'
import { LedRing } from './LedRing'
import {
  LED_EFFECTS,
  LED_HOOK_OPTIONS,
  LED_PALETTES,
  findEffect,
  normalizeHex,
} from './ledOptions'

interface LedEditorProps {
  client: TableClient
  status: SandStatus | null
  onClose: () => void
  onChanged: () => void
}

type LibraryTab = 'effects' | 'palettes' | 'controls'

const DEFAULT_COLOR = '#FFB060'
const DEFAULT_COLOR2 = '#0040FF'

/** Häufig gebrauchte Farben als schneller Start im Farb-Modal. */
const COLOR_PRESETS = ['#FFB060', '#FFD749', '#FF5B42', '#FF4D8D', '#7C5CFF', '#35C2FF', '#33D6A6', '#FFFFFF']

/** Vorschau immer hell, unabhaengig von der eingestellten LED-Helligkeit. */
const PREVIEW_BRIGHTNESS = 255

/** Listenvorschau: langsam genug, damit 39 Ringe das Handy nicht belasten. */
const THUMB_REFRESH_MS = 80

/** Gewaehlten Wert nach oben holen, ohne die Reihenfolge der Firmware zu aendern. */
function moveToFront<T extends { id: string }>(items: T[], id: string): T[] {
  const selected = items.find((item) => item.id === id)
  return selected ? [selected, ...items.filter((item) => item.id !== id)] : items
}

/** Regler mit Symbolen an beiden Enden (z. B. Mond und Sonne). */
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
  iconStart: ReactNode
  iconEnd: ReactNode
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

/* Kleine SVGs statt Emojis - die Regler wirken dadurch gleichmaessiger. */
function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" strokeLinejoin="round" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
    </svg>
  )
}

/** Tempo langsam: Nadel links im Bogen. */
function GaugeLowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 17a8 8 0 1 1 16 0" strokeLinecap="round" />
      <path d="m12 17 4-6" strokeLinecap="round" />
      <circle cx="12" cy="17" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Tempo schnell: Nadel rechts im Bogen. */
function GaugeHighIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 17a8 8 0 1 1 16 0" strokeLinecap="round" />
      <path d="m12 17 6-3" strokeLinecap="round" />
      <circle cx="12" cy="17" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  )
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" strokeLinecap="round" />
      <path d="M12 7.5v.5" strokeLinecap="round" />
    </svg>
  )
}

export function LedEditor({ client, status, onClose, onChanged }: LedEditorProps) {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  /** Effekt beim Oeffnen; bestimmt auch den sinnvollen Start-Tab. */
  const initialEffect = status?.led.effect || 'rainbow'
  const [effect, setEffect] = useState(initialEffect)
  /** Letzter Effekt, der nicht "off" war - fuer den Schalter in der Ringmitte. */
  const [lastEffect, setLastEffect] = useState(status?.led.effect && status.led.effect !== 'off' ? status.led.effect : 'rainbow')
  const [palette, setPalette] = useState('rainbow')
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [color2, setColor2] = useState(DEFAULT_COLOR2)
  const [brightness, setBrightness] = useState(status?.led.brightness ?? 40)
  const [speed, setSpeed] = useState(50)
  const [intensity, setIntensity] = useState(128)

  // Zustands-Hooks und Kugel-Details (siehe COMMANDS.md / API.md).
  const [runEffect, setRunEffect] = useState('none')
  const [idleEffect, setIdleEffect] = useState('none')
  const [direction, setDirection] = useState('cw')
  const [align, setAlign] = useState(0)
  const [ballSize, setBallSize] = useState(8)
  const [ballBg, setBallBg] = useState('off')
  const [fgBright, setFgBright] = useState(200)
  const [bgBright, setBgBright] = useState(40)

  // Ein einfarbiger Effekt braucht sofort die Farbe - dort liegt dann der
  // Auslöser für das eigene Farb-Modal. Paletteneffekte starten bei den Effekten.
  const [libraryTab, setLibraryTab] = useState<LibraryTab>(() => {
    const source = findEffect(initialEffect).colorSource
    return source === 'color' || source === 'color2' || source === 'both' ? 'controls' : 'effects'
  })
  const [detailsOpen, setDetailsOpen] = useState(false)
  /** Eigenes Farb-Modal, getrennt von den Feineinstellungen. */
  const [colorModal, setColorModal] = useState<'color' | 'color2' | null>(null)

  // Beim Oeffnen die gespeicherten $LED/...-Werte laden. Waehrend der Laufzeit
  // arbeitet der Editor rein lokal und sendet nur die geaenderten Felder.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    client
      .settings()
      .then((settings) => {
        if (cancelled) return
        // /sand_status kennt auch eine Live-Vorgabe; die reine NVS-Map nicht.
        const loadedEffect = status?.led.effect || settings['LED/Effect'] || 'rainbow'
        setEffect(loadedEffect)
        if (loadedEffect !== 'off') setLastEffect(loadedEffect)
        setPalette(settings['LED/Palette'] ?? 'rainbow')
        setColor(normalizeHex(settings['LED/Color'] ?? DEFAULT_COLOR))
        setColor2(normalizeHex(settings['LED/Color2'] ?? DEFAULT_COLOR2, DEFAULT_COLOR2))

        const loadedRun = settings['LED/RunEffect'] ?? 'none'
        const loadedIdle = settings['LED/IdleEffect'] ?? 'none'
        setRunEffect(LED_HOOK_OPTIONS.some((option) => option.id === loadedRun) ? loadedRun : 'none')
        setIdleEffect(LED_HOOK_OPTIONS.some((option) => option.id === loadedIdle) ? loadedIdle : 'none')

        const loadedDirection = settings['LED/Direction'] ?? 'cw'
        setDirection(loadedDirection === 'cw' || loadedDirection === 'ccw' ? loadedDirection : 'cw')
        const loadedBg = settings['LED/BallBg'] ?? 'off'
        setBallBg(findEffect(loadedBg).id === loadedBg ? loadedBg : 'off')

        const numbers: Array<[string, number, number, (value: number) => void]> = [
          [settings['LED/Brightness'] ?? '', 0, 255, (v) => setBrightness(v)],
          [settings['LED/Speed'] ?? '', 1, 255, (v) => setSpeed(v)],
          [settings['LED/Intensity'] ?? '', 0, 255, (v) => setIntensity(v)],
          [settings['LED/Align'] ?? '', 0, 359, (v) => setAlign(v)],
          [settings['LED/BallSize'] ?? '', 1, 200, (v) => setBallSize(v)],
          [settings['LED/BallBright'] ?? '', 0, 255, (v) => setFgBright(v)],
          [settings['LED/BallBgBright'] ?? '', 0, 255, (v) => setBgBright(v)],
        ]
        for (const [raw, min, max, apply] of numbers) {
          const parsed = Number(raw)
          if (raw !== '' && Number.isFinite(parsed)) apply(clampNumber(parsed, min, max))
        }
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

  // Escape schliesst nur das oberste Teil-Modal, nicht das ganze LED-Modal.
  useEffect(() => {
    if (!detailsOpen && !colorModal) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (colorModal) setColorModal(null)
      else setDetailsOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [detailsOpen, colorModal])

  async function push(patch: LedParams, label: string) {
    setBusy(label)
    setError(null)
    try {
      await client.setLed(patch)
      onChanged()
    } catch (err) {
      setError(`${label}: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  /** Effekt waehlen und merken (fuer den Ein-/Ausschalter). */
  function chooseEffect(next: string) {
    setEffect(next)
    if (next !== 'off') setLastEffect(next)
    // Ein einfarbiger Effekt darf keine Palette auswaehlen. Wir springen direkt
    // zu den Reglern, damit der Farb-Button sofort sichtbar ist.
    const source = findEffect(next).colorSource
    if (source === 'color' || source === 'color2' || source === 'both') setLibraryTab('controls')
    else if (source !== 'palette' && libraryTab === 'palettes') setLibraryTab('effects')
    void push({ effect: next }, 'Effekt')
  }

  function choosePalette(next: string) {
    setPalette(next)
    void push({ palette: next }, 'Palette')
  }

  /** Farbe aus dem eigenen Modal uebernehmen und direkt an die Firmware senden. */
  function commitColor(kind: 'color' | 'color2', next: string) {
    const normalized = normalizeHex(next, kind === 'color' ? DEFAULT_COLOR : DEFAULT_COLOR2)
    if (kind === 'color') setColor(normalized)
    else setColor2(normalized)
    void push({ [kind]: normalized.slice(1) }, kind === 'color' ? 'Farbe' : 'Zweitfarbe')
  }

  /**
   * LEDs ein- und ausschalten.
   *
   * Die Firmware kennt keinen `power`-Parameter - ausgeschaltet wird der
   * Effekt "off" (siehe `Leds.h`). Der Schalter merkt sich den letzten
   * Effekt und stellt ihn wieder her.
   */
  function togglePower() {
    chooseEffect(effect === 'off' ? lastEffect : 'off')
  }

  /** Hook fuer den jeweiligen Maschinenzustand setzen (Live, ohne Flash). */
  function chooseHook(kind: 'run' | 'idle', value: string) {
    const label = kind === 'run' ? 'Spiel-Hook' : 'Leerlauf-Hook'
    if (kind === 'run') setRunEffect(value)
    else setIdleEffect(value)
    void push(kind === 'run' ? { runeffect: value } : { idleeffect: value }, label)
  }

  const current = useMemo(() => findEffect(effect), [effect])
  const sortedEffects = useMemo(() => moveToFront(LED_EFFECTS, effect), [effect])
  const sortedPalettes = useMemo(() => moveToFront(LED_PALETTES, palette), [palette])

  // Was der Effekt ueberhaupt benutzt - danach richtet sich die Anzeige.
  const usesColor = current.colorSource === 'color' || current.colorSource === 'both'
  const usesColor2 = current.colorSource === 'both'
  /** Paletten gibt es nur fuer Effekte, die wirklich eine Palette auswerten. */
  const usesPalette = current.colorSource === 'palette'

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
      <div className="modal modal--wide" role="dialog" aria-modal="true" aria-label="LED-Steuerung">
        <div className="modal__head modal__head--actions">
          <div className="led-head-actions">
            <button
              type="button"
              className="icon-button"
              aria-label="Feineinstellungen öffnen"
              title="Feineinstellungen"
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen(true)}
            >
              <InfoIcon />
            </button>
            <button type="button" className="icon-button" aria-label="LED-Steuerung schließen" onClick={onClose}>
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="modal__body">
          {/* Ring ist gleichzeitig Live-Vorschau fuer Effekt + Palette. */}
          <section className="led-current-card" aria-label="LED-Vorschau">
            <LedRing
              effect={effect}
              palette={palette}
              color={color}
              color2={color2}
              brightness={brightness}
              speed={speed}
              intensity={intensity}
              count={24}
            >
              <button
                type="button"
                className="led-preview__core led-preview__power"
                onClick={() => togglePower()}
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
          </section>

          {/* Effekte, Paletten und Regler als drei Tabs direkt im Editor. */}
          <section className="led-library" aria-label="Effekte, Paletten und Regler">
            <div className="led-library__tabs" role="tablist" aria-label="Bereich wählen">
              <button
                type="button"
                role="tab"
                aria-selected={libraryTab === 'effects'}
                className={`led-library__tab${libraryTab === 'effects' ? ' is-active' : ''}`}
                onClick={() => setLibraryTab('effects')}
              >
                Effekte
              </button>
              {usesPalette && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={libraryTab === 'palettes'}
                  className={`led-library__tab${libraryTab === 'palettes' ? ' is-active' : ''}`}
                  onClick={() => setLibraryTab('palettes')}
                >
                  Paletten
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={libraryTab === 'controls'}
                className={`led-library__tab${libraryTab === 'controls' ? ' is-active' : ''}`}
                onClick={() => setLibraryTab('controls')}
              >
                Regler
              </button>
            </div>

            {libraryTab === 'controls' ? (
              <div className="led-controls">
                <div className="led-section-head">
                  <h3>Regler</h3>
                </div>

                <div className="led-sliders">
                  <SliderField
                    label="Helligkeit"
                    value={brightnessPercent}
                    display={`${brightnessPercent} %`}
                    iconStart={<MoonIcon />}
                    iconEnd={<SunIcon />}
                    onChange={(next) => setBrightness(Math.round(next * 2.55))}
                    onCommit={() => void push({ brightness }, 'Helligkeit')}
                  />

                  <SliderField
                    label={current.speedHint ? `Tempo (${current.speedHint})` : 'Tempo'}
                    value={speedPercent}
                    display={String(speed)}
                    iconStart={<GaugeLowIcon />}
                    iconEnd={<GaugeHighIcon />}
                    onChange={(next) => setSpeed(clampNumber(Math.round(1 + (next / 100) * 254), 1, 255))}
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

                {(usesColor || usesColor2) && (
                  <>
                    <div className="led-section-head">
                      <h3>Farbe</h3>
                    </div>

                    <div className="led-grid">
                      {usesColor && (
                        <button
                          type="button"
                          className="led-color-button"
                          aria-label="Farbe wählen"
                          disabled={busy !== null}
                          onClick={() => setColorModal('color')}
                        >
                          <span className="led-color-button__swatch" style={{ backgroundColor: color }} aria-hidden="true" />
                          <span className="led-color-button__text">
                            <strong>Farbe</strong>
                            <code>{color.toUpperCase()}</code>
                          </span>
                          <span aria-hidden="true">›</span>
                        </button>
                      )}

                      {usesColor2 && (
                        <button
                          type="button"
                          className="led-color-button"
                          aria-label="Zweitfarbe wählen"
                          disabled={busy !== null}
                          onClick={() => setColorModal('color2')}
                        >
                          <span className="led-color-button__swatch" style={{ backgroundColor: color2 }} aria-hidden="true" />
                          <span className="led-color-button__text">
                            <strong>Zweitfarbe</strong>
                            <code>{color2.toUpperCase()}</code>
                          </span>
                          <span aria-hidden="true">›</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div
                className="led-library__list"
                role="radiogroup"
                aria-label={libraryTab === 'effects' ? 'Effekt wählen' : 'Palette wählen'}
              >
                {libraryTab === 'effects'
                  ? sortedEffects.map((option) => (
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
                            brightness={PREVIEW_BRIGHTNESS}
                            speed={speed}
                            intensity={intensity}
                            count={12}
                            refreshMs={THUMB_REFRESH_MS}
                          />
                        </span>
                        <span className="led-effect__text">
                          <strong>{option.label}</strong>
                        </span>
                        {option.id === effect && <span className="led-effect__check" aria-hidden="true">✓</span>}
                      </button>
                    ))
                  : sortedPalettes.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={option.id === palette}
                        className={`led-palette${option.id === palette ? ' led-palette--on' : ''}`}
                        onClick={() => choosePalette(option.id)}
                      >
                        <span className="led-palette__strip" aria-hidden="true">
                          {option.colors.map((value, index) => (
                            <i key={index} style={{ background: value }} />
                          ))}
                        </span>
                        <span className="led-palette__name">{option.label}</span>
                        {option.id === palette && <span className="led-effect__check" aria-hidden="true">✓</span>}
                      </button>
                    ))}
              </div>
            )}
          </section>

          {loading && <p className="hint">Einstellungen werden geladen …</p>}
          {error && <p className="notice notice--error">{error}</p>}
        </div>
      </div>

      {/* Feineinstellungen als eigenes Modal ueber dem LED-Editor. */}
      {detailsOpen && (
        <div
          className="modal-backdrop modal-backdrop--nested"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setDetailsOpen(false)
          }}
        >
          <div className="modal modal--wide" role="dialog" aria-modal="true" aria-label="LED-Feineinstellungen">
            <div className="modal__head">
              <h2 className="modal__title">Feineinstellungen</h2>
              <button type="button" className="icon-button" aria-label="Feineinstellungen schließen" onClick={() => setDetailsOpen(false)}>
                <CloseIcon />
              </button>
            </div>

            <div className="modal__body">
              <div className="led-details">
                <div className="led-details__group">
                  <p className="led-details__label">Während des Spiels</p>
                  <select
                    className="select-field"
                    value={runEffect}
                    disabled={busy !== null}
                    onChange={(event) => chooseHook('run', event.target.value)}
                  >
                    {LED_HOOK_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="led-details__group">
                  <p className="led-details__label">Im Leerlauf</p>
                  <select
                    className="select-field"
                    value={idleEffect}
                    disabled={busy !== null}
                    onChange={(event) => chooseHook('idle', event.target.value)}
                  >
                    {LED_HOOK_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="led-section-head">
                  <h3>Kugel-Effekt</h3>
                </div>

                <div className="led-grid">
                  <label className="field">
                    <span>Laufrichtung</span>
                    <select
                      className="select-field"
                      value={direction}
                      disabled={busy !== null}
                      onChange={(event) => {
                        setDirection(event.target.value)
                        void push({ direction: event.target.value }, 'Laufrichtung')
                      }}
                    >
                      <option value="cw">Im Uhrzeigersinn</option>
                      <option value="ccw">Gegen den Uhrzeigersinn</option>
                    </select>
                  </label>

                  <label className="field">
                    <span>Hintergrund</span>
                    <select
                      className="select-field"
                      value={ballBg}
                      disabled={busy !== null}
                      onChange={(event) => {
                        setBallBg(event.target.value)
                        void push({ bg: event.target.value }, 'Hintergrund')
                      }}
                    >
                      {LED_EFFECTS.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="led-sliders">
                  <SliderField
                    label="Winkelversatz"
                    value={Math.round((align / 359) * 100)}
                    display={`${align}°`}
                    iconStart="0°"
                    iconEnd="359°"
                    onChange={(next) => setAlign(Math.round((next / 100) * 359))}
                    onCommit={() => void push({ align: String(align) }, 'Winkelversatz')}
                  />
                  <SliderField
                    label="Kugelgröße"
                    value={Math.round(((ballSize - 1) / 199) * 100)}
                    display={`${ballSize} LEDs`}
                    iconStart="•"
                    iconEnd="●●●"
                    onChange={(next) => setBallSize(clampNumber(Math.round(1 + (next / 100) * 199), 1, 200))}
                    onCommit={() => void push({ size: ballSize }, 'Kugelgröße')}
                  />
                  <SliderField
                    label="Kugel-Helligkeit"
                    value={Math.round((fgBright / 255) * 100)}
                    display={String(fgBright)}
                    iconStart={<MoonIcon />}
                    iconEnd={<SunIcon />}
                    onChange={(next) => setFgBright(Math.round(next * 2.55))}
                    onCommit={() => void push({ fgbright: fgBright }, 'Kugel-Helligkeit')}
                  />
                  <SliderField
                    label="Hintergrund-Helligkeit"
                    value={Math.round((bgBright / 255) * 100)}
                    display={String(bgBright)}
                    iconStart={<MoonIcon />}
                    iconEnd={<SunIcon />}
                    onChange={(next) => setBgBright(Math.round(next * 2.55))}
                    onCommit={() => void push({ bgbright: bgBright }, 'Hintergrund-Helligkeit')}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Eigenes Farb-Modal für einfarbige Effekte. Es liegt über dem Editor,
          aber unter den Feineinstellungen. */}
      {colorModal && (
        <div
          className="modal-backdrop modal-backdrop--nested"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setColorModal(null)
          }}
        >
          <div className="modal led-color-modal" role="dialog" aria-modal="true" aria-labelledby="led-color-title">
            <div className="modal__head">
              <h2 className="modal__title" id="led-color-title">
                {colorModal === 'color' ? 'Farbe wählen' : 'Zweitfarbe wählen'}
              </h2>
              <button type="button" className="icon-button" aria-label="Farbauswahl schließen" onClick={() => setColorModal(null)}>
                <CloseIcon />
              </button>
            </div>

            <div className="modal__body">
              <div className="led-current-card led-color-modal__preview">
                <LedRing
                  effect={effect}
                  palette={palette}
                  color={color}
                  color2={color2}
                  brightness={brightness}
                  speed={speed}
                  intensity={intensity}
                  count={18}
                  refreshMs={120}
                />
              </div>

              <label className="field">
                <span>{colorModal === 'color' ? 'Farbe' : 'Zweitfarbe'}</span>
                <span className="color-field color-field--large">
                  <input
                    type="color"
                    value={colorModal === 'color' ? color : color2}
                    aria-label={colorModal === 'color' ? 'LED-Farbe' : 'LED-Zweitfarbe'}
                    onChange={(event) => commitColor(colorModal, event.target.value)}
                  />
                  <code>{(colorModal === 'color' ? color : color2).toUpperCase()}</code>
                </span>
              </label>

              <div className="led-color-presets" aria-label="Vorgeschlagene Farben">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="led-color-presets__item"
                    style={{ backgroundColor: preset }}
                    aria-label={`Farbe ${preset} übernehmen`}
                    title={preset}
                    onClick={() => commitColor(colorModal, preset)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)))
}
