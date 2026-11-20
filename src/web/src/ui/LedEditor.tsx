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
//  - Die Startansicht zeigt nur die aktuelle Auswahl; alle Effekte und
//    Paletten stehen in einem eigenen Browse-Modal mit einer animierten
//    Vorschau (die Liste selbst nutzt Standbilder, damit 39 Ringe nicht
//    gleichzeitig animieren).
//  - "While playing" / "while idle" sind als Aktionskarten sichtbar und im
//    "i"-Bereich einstellbar; zusaetzlich stehen dort die Kugel-Details.
//  - Die Vorschau animiert den gewaehlten Effekt wirklich (siehe
//    `ledPreview.ts`), und der Editor zeigt nur die Regler und Farben, die
//    der gewaehlte Effekt ueberhaupt auswertet.

import { useEffect, useMemo, useRef, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { LedParams, SandStatus } from '../api/types'
import { LedRing } from './LedRing'
import {
  LED_EFFECTS,
  LED_HOOK_OPTIONS,
  LED_PALETTES,
  effectLabel,
  findEffect,
  findPalette,
  hookEffectLabel,
  normalizeHex,
} from './ledOptions'

interface LedEditorProps {
  client: TableClient
  status: SandStatus | null
  onClose: () => void
  onChanged: () => void
}

type BrowseTab = 'effects' | 'palettes'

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

/** Kleine SVG-Icons, damit die Modal-Koepfe ohne Icon-Bibliothek auskommen. */
function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" strokeLinecap="round" />
      <path d="M12 7.5v.5" strokeLinecap="round" />
    </svg>
  )
}

function BrowseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="4" width="7" height="7" rx="2" />
      <rect x="14" y="4" width="7" height="7" rx="2" />
      <rect x="3" y="15" width="7" height="5" rx="2" />
      <rect x="14" y="15" width="7" height="5" rx="2" />
    </svg>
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

  // Zustands-Hooks und Kugel-Details (siehe COMMANDS.md / API.md).
  const [runEffect, setRunEffect] = useState('none')
  const [idleEffect, setIdleEffect] = useState('none')
  const [direction, setDirection] = useState('cw')
  const [align, setAlign] = useState(0)
  const [ballSize, setBallSize] = useState(8)
  const [ballBg, setBallBg] = useState('off')
  const [fgBright, setFgBright] = useState(200)
  const [bgBright, setBgBright] = useState(40)

  const [browseOpen, setBrowseOpen] = useState(false)
  const [browseTab, setBrowseTab] = useState<BrowseTab>('effects')
  const [browseEffect, setBrowseEffect] = useState(effect)
  const [browsePalette, setBrowsePalette] = useState(palette)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const detailsRef = useRef<HTMLElement | null>(null)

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

  // Escape schliesst nur das Browse-Modal, nicht den ganzen Editor.
  useEffect(() => {
    if (!browseOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBrowseOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [browseOpen])

  useEffect(() => {
    if (detailsOpen) detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [detailsOpen])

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

  function openBrowse(tab: BrowseTab = 'effects') {
    setBrowseEffect(effect)
    setBrowsePalette(palette)
    setBrowseTab(tab)
    setBrowseOpen(true)
  }

  /** Vorschau im Browse-Modal uebernehmen und das Modal schliessen. */
  function applyBrowse() {
    if (browseTab === 'effects') {
      chooseEffect(browseEffect, 'Effekt')
    } else {
      setPalette(browsePalette)
      void push({ palette: browsePalette }, 'Palette')
    }
    setBrowseOpen(false)
  }

  /** Hook fuer den jeweiligen Maschinenzustand setzen (Live, ohne Flash). */
  function chooseHook(kind: 'run' | 'idle', value: string) {
    const label = kind === 'run' ? 'Während des Spiels' : 'Im Leerlauf'
    if (kind === 'run') setRunEffect(value)
    else setIdleEffect(value)
    void push(kind === 'run' ? { runeffect: value } : { idleeffect: value }, label)
  }

  const current = useMemo(() => findEffect(effect), [effect])
  const currentPalette = useMemo(() => findPalette(palette), [palette])
  const previewEffect = useMemo(() => findEffect(browseEffect), [browseEffect])
  const palettePreviewEffect = previewEffect.colorSource === 'palette' ? browseEffect : 'rainbow'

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

  const machineState = status?.state ?? ''
  const runStateActive = /^(Run|Jog|Home)/.test(machineState)
  const idleStateActive = /^(Idle|Hold)/.test(machineState)
  const activeEffect = status?.led.active || effect
  const overrideLabel =
    status?.led.override === 'run'
      ? 'Spiel-Hook aktiv'
      : status?.led.override === 'idle'
        ? 'Leerlauf-Hook aktiv'
        : status?.led.override === 'quiet'
          ? 'Still Sands: LEDs aus'
          : null

  return (
    <>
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
              <p className="panel-subtitle">Effekt, Palette und Hooks wirken sofort – ohne Flash-Schreiben.</p>
            </div>
            <div className="led-head-actions">
              <button
                type="button"
                className="icon-button"
                aria-label="Feineinstellungen anzeigen"
                title="Feineinstellungen"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((open) => !open)}
              >
                <InfoIcon />
              </button>
              <button type="button" className="icon-button" aria-label="LED-Steuerung schließen" onClick={onClose}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </div>

          <div className="modal__body">
            {/* Kompakte Startansicht: nur die aktuelle Auswahl statt 39 Zeilen. */}
            <section className="led-current-card" aria-label="Aktueller LED-Effekt">
              <div className="led-current-card__ring">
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

              <div className="led-current-card__info">
                <span className="eyebrow">Aktuell</span>
                <strong>{current.label}</strong>
                <p>{current.description}</p>
                <div className="led-current-card__chips">
                  {usesPalette && (
                    <button
                      type="button"
                      className="led-chip led-chip--button"
                      onClick={() => openBrowse('palettes')}
                      title="Palette wechseln"
                    >
                      <span className="led-chip__dots" aria-hidden="true">
                        {currentPalette.colors.slice(0, 5).map((value, index) => (
                          <i key={index} style={{ background: value }} />
                        ))}
                      </span>
                      {currentPalette.label}
                    </button>
                  )}
                  {overrideLabel && <span className="led-chip led-chip--warn">{overrideLabel}</span>}
                  {activeEffect !== effect && <span className="led-chip">Sichtbar: {effectLabel(activeEffect)}</span>}
                </div>
                <button type="button" className="touch-button led-browse-button" onClick={() => openBrowse('effects')}>
                  <BrowseIcon />
                  Effekte & Paletten durchsuchen
                </button>
              </div>
            </section>

            {/* "While playing" / "while idle" - anklickbar, aber im "i" einstellbar. */}
            <div className="led-hook-grid" aria-label="LED-Modus je Zustand">
              <button
                type="button"
                className={`led-hook-card${runStateActive ? ' led-hook-card--active' : ''}`}
                onClick={() => setDetailsOpen(true)}
              >
                <span className="led-hook-card__state">
                  <i aria-hidden="true" />
                  Während des Spiels
                </span>
                <strong>{hookEffectLabel(runEffect)}</strong>
                <small>Beim Start des Musters</small>
              </button>
              <button
                type="button"
                className={`led-hook-card${idleStateActive ? ' led-hook-card--active' : ''}`}
                onClick={() => setDetailsOpen(true)}
              >
                <span className="led-hook-card__state">
                  <i aria-hidden="true" />
                  Im Leerlauf
                </span>
                <strong>{hookEffectLabel(idleEffect)}</strong>
                <small>Nach Ende oder Stopp</small>
              </button>
            </div>

            {detailsOpen && (
              <section className="led-details" ref={detailsRef} aria-label="LED-Feineinstellungen">
                <div className="led-details__head">
                  <div>
                    <p className="eyebrow">Feineinstellungen</p>
                    <h3>Zustände & Kugel</h3>
                  </div>
                  <button type="button" className="icon-button" aria-label="Feineinstellungen schließen" onClick={() => setDetailsOpen(false)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>

                <div className="led-details__group">
                  <p className="led-details__label">Während des Spiels (Run/Jog/Home)</p>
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
                  <p className="led-details__hint">Effekt, der beim Start eines Musters übernimmt. „Kein Wechsel“ lässt die manuelle Wahl stehen.</p>
                </div>

                <div className="led-details__group">
                  <p className="led-details__label">Im Leerlauf (Idle/Hold)</p>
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
                  <p className="led-details__hint">„Aus“ dimmt die LEDs im Leerlauf komplett; „Kein Wechsel“ behält den aktuellen Effekt.</p>
                </div>

                <div className="led-section-head">
                  <h3>Kugel-Effekt</h3>
                  <span>nur bei „Kugel“ sichtbar</span>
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
                    iconStart="🌙"
                    iconEnd="☀️"
                    onChange={(next) => setFgBright(Math.round(next * 2.55))}
                    onCommit={() => void push({ fgbright: fgBright }, 'Kugel-Helligkeit')}
                  />
                  <SliderField
                    label="Hintergrund-Helligkeit"
                    value={Math.round((bgBright / 255) * 100)}
                    display={String(bgBright)}
                    iconStart="🌙"
                    iconEnd="☀️"
                    onChange={(next) => setBgBright(Math.round(next * 2.55))}
                    onCommit={() => void push({ bgbright: bgBright }, 'Hintergrund-Helligkeit')}
                  />
                </div>
              </section>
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

            {loading && <p className="hint">Einstellungen werden geladen …</p>}
            {message && <p className="notice notice--ok">{message}</p>}
            {error && <p className="notice notice--error">{error}</p>}
            <p className="hint">
              Hinweis: Die Firmware hat keinen eigenen Ein-/Ausschalter für LEDs. „LEDs aus" setzt den Effekt auf
              <code> off</code>. Die Hooks wechseln erst beim nächsten Start oder Stopp.
            </p>
          </div>
        </div>
      </div>

      {/* Eigenes Browse-Modal: Liste mit Standbildern, eine animierte Vorschau. */}
      {browseOpen && (
        <div
          className="modal-backdrop modal-backdrop--nested"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setBrowseOpen(false)
          }}
        >
          <div className="modal modal--wide led-browse" role="dialog" aria-modal="true" aria-labelledby="led-browse-title">
            <div className="modal__head">
              <div>
                <p className="eyebrow">Bibliothek</p>
                <h2 id="led-browse-title" className="modal__title">
                  Effekte & Paletten
                </h2>
                <p className="panel-subtitle">Antippen zum Ansehen, dann übernehmen.</p>
              </div>
              <button type="button" className="icon-button" aria-label="Auswahl schließen" onClick={() => setBrowseOpen(false)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="led-browse__tabs" role="tablist" aria-label="Kategorie wählen">
              <button
                type="button"
                role="tab"
                aria-selected={browseTab === 'effects'}
                className={`led-browse__tab${browseTab === 'effects' ? ' is-active' : ''}`}
                onClick={() => setBrowseTab('effects')}
              >
                Effekte
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={browseTab === 'palettes'}
                className={`led-browse__tab${browseTab === 'palettes' ? ' is-active' : ''}`}
                onClick={() => setBrowseTab('palettes')}
              >
                Paletten
              </button>
            </div>

            <div className="led-browse__body">
              {browseTab === 'effects' ? (
                <div className="led-browse__list" role="radiogroup" aria-label="Effekt wählen">
                  {LED_EFFECTS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={option.id === browseEffect}
                      className={`led-effect${option.id === browseEffect ? ' led-effect--on' : ''}`}
                      onClick={() => setBrowseEffect(option.id)}
                    >
                      <span className="led-effect__preview" aria-hidden="true">
                        <LedRing
                          className="led-preview__ring--mini"
                          effect={option.id}
                          palette={browsePalette}
                          color={color}
                          color2={color2}
                          brightness={255}
                          speed={speed}
                          intensity={intensity}
                          count={12}
                          snapshot
                        />
                      </span>
                      <span className="led-effect__text">
                        <strong>{option.label}</strong>
                        <small>{option.description}</small>
                      </span>
                      {option.id === browseEffect && <span className="led-effect__check" aria-hidden="true">✓</span>}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="led-browse__list" role="radiogroup" aria-label="Palette wählen">
                  {LED_PALETTES.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={option.id === browsePalette}
                      className={`led-palette${option.id === browsePalette ? ' led-palette--on' : ''}`}
                      onClick={() => setBrowsePalette(option.id)}
                    >
                      <span className="led-palette__strip" aria-hidden="true">
                        {option.colors.map((value, index) => (
                          <i key={index} style={{ background: value }} />
                        ))}
                      </span>
                      <span className="led-palette__name">{option.label}</span>
                      {option.id === browsePalette && <span className="led-effect__check" aria-hidden="true">✓</span>}
                    </button>
                  ))}
                </div>
              )}

              <div className="led-browse__preview" aria-label="Animierte LED-Vorschau" role="img">
                <LedRing
                  effect={browseTab === 'effects' ? browseEffect : palettePreviewEffect}
                  palette={browsePalette}
                  color={color}
                  color2={color2}
                  brightness={brightness}
                  speed={speed}
                  intensity={intensity}
                  count={24}
                />
                <strong>{browseTab === 'effects' ? previewEffect.label : findPalette(browsePalette).label}</strong>
                <small>{browseTab === 'effects' ? previewEffect.description : 'Farben der Palette im gewählten Effekt'}</small>
              </div>
            </div>

            <div className="led-browse__footer">
              <button type="button" className="touch-button" onClick={() => setBrowseOpen(false)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="touch-button touch-button--primary"
                disabled={busy !== null}
                onClick={applyBrowse}
              >
                {browseTab === 'effects' ? 'Effekt übernehmen' : 'Palette übernehmen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)))
}
