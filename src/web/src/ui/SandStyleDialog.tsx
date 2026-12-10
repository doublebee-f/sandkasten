// Modal für die einstellbare Sand-Optik.
//
// Eigenentwicklung (keine neue Portierung): Die Regler kamen aus dem früheren
// Inline-Panel in `src/web/src/ui/ControlTab.tsx`; sie bleiben bewusst im
// gemeinsamen Store `sandStyle.ts`. Neu ist nur die Aufbereitung als Dialog in
// den Einstellungen mit einem festen Beispielmuster, damit jede Änderung
// sofort sichtbar ist, ohne dass gerade ein Muster läuft.
//
// Quelle der Relief-Optik (Vorschau): `original-source/sand.html`, Klasse
// `SisyphusBallLoader` (Abschnitt „5. MAGNETKUGEL-FURCHE“), wie sie bereits in
// `src/web/src/ui/SandPreview.tsx` und `src/web/src/ui/sandRender.ts` genutzt
// wird. Das Beispielmuster ist eine eigene Pseudospirale im `.thr`-Format.

import { useEffect } from 'react'
import type { ThrPolarPoint } from '../pattern/thrPreview'
import { useSandStyle } from '../hooks/useSandStyle'
import { CloseIcon } from './CloseIcon'
import { SandPreview } from './SandPreview'
import { Toggle } from './Toggle'
import {
  activeSandPreset,
  applySandPreset,
  resetSandStyle,
  SAND_PRESETS,
  SAND_STYLE_RANGES,
  setSandStyle,
} from './sandStyle'
import type { EnumSandStyleKey, NumericSandStyleKey, SandStyle } from './sandStyle'

interface SandStyleDialogProps {
  onClose: () => void
}

/** Beschriftung und Erklärung aller Regler der Sand-Optik (nur Anzeige). */
const SAND_CONTROL_LABELS: Record<NumericSandStyleKey, { label: string; hint: string }> = {
  grooveDepth: { label: 'Rillentiefe', hint: 'Wie tief die Kugel den Sand eindrückt.' },
  grooveStrength: { label: 'Rillenstärke', hint: 'Wie schnell eine Stelle ihre Endtiefe erreicht.' },
  grooveEdge: { label: 'Furchenrand', hint: 'Weicher oder schärferer Übergang in die Ebene.' },
  rimHeight: { label: 'Wallhöhe', hint: 'Wie hoch der Sand neben der Furche liegt.' },
  rimWidth: { label: 'Wallbreite', hint: 'Wie weit der Wall nach aussen reicht.' },
  rimStrength: { label: 'Wall-Stärke', hint: 'Eigene Geschwindigkeit des Walls, unabhängig von der Furche.' },
  ballRadius: { label: 'Kugelgröße', hint: 'Breite von Furche und Wall zusammen.' },
  ballShadow: { label: 'Kugelschatten', hint: 'Stärke des Kontaktschattens unter der Kugel.' },
  liveLineFactor: { label: 'Live-Linienbreite', hint: 'Dickere oder feinere Spur im laufenden Sandbett.' },
  followTau: { label: 'Kugel-Nachlauf', hint: 'Wie weich die Kugel dem gemeldeten Fortschritt folgt.' },
  relaxation: { label: 'Rückfederung', hint: 'Opt-in: alte Furchen verblassen langsam statt zu bleiben.' },
  previewLineFactor: { label: 'Vorschau-Linienbreite', hint: 'Feinere oder kräftigere Linien in Bildern und Kacheln.' },
  previewSupersample: { label: 'Vorschau-Überabtastung', hint: 'Mehr Zellen für feine Linien – kostet Zeit und Speicher.' },
  previewFieldMax: { label: 'Vorschau-Feldmaximum', hint: 'Obergrenze der Feldkante statischer Bilder.' },
  contrast: { label: 'Relief-Kontrast', hint: 'Stärke der Schattierung im Sand.' },
  colorGain: { label: 'Farbsättigung', hint: 'Kräftigere oder blassere Sandtöne.' },
  toneGamma: { label: 'Tonwert-Gamma', hint: 'Tiefen oder helle Flächen betonen.' },
  grainStrength: { label: 'Kornstärke', hint: 'Feine Sandtextur; 0 ergibt eine glatte Fläche.' },
  lightAngle: { label: 'Lichtrichtung', hint: 'Wandert das Licht, ändert sich der Relief-Eindruck.' },
  vignetteStrength: { label: 'Randabdunklung', hint: 'Tiefe am Rand; 0 ergibt eine flache Fläche.' },
}

/** Gruppen halten die vielen Regler übersichtlich; die ersten zwei sind offen. */
const SAND_GROUPS: Array<{ title: string; hint: string; keys: NumericSandStyleKey[] }> = [
  {
    title: 'Furche & Wall',
    hint: 'Form der Spur. Diese Werte bestimmen, wie plastisch eine Furche wirkt.',
    keys: ['grooveDepth', 'grooveStrength', 'grooveEdge', 'rimHeight', 'rimWidth', 'rimStrength'],
  },
  {
    title: 'Farbe & Relief',
    hint: 'Farbrampe, Korn und Beleuchtung – der schnellste Weg zu einem neuen Stil.',
    keys: ['contrast', 'colorGain', 'toneGamma', 'grainStrength', 'lightAngle', 'vignetteStrength'],
  },
  {
    title: 'Kugel & Bewegung',
    hint: 'Marker und Feintuning des laufenden Sandbetts.',
    keys: ['ballRadius', 'ballShadow', 'liveLineFactor', 'followTau', 'relaxation'],
  },
  {
    title: 'Statische Vorschau',
    hint: 'Nur für Kacheln, Studio-Vorschau und das PNG auf der SD-Karte.',
    keys: ['previewLineFactor', 'previewSupersample', 'previewFieldMax'],
  },
]

/** Auswahlfelder für Werte mit festen Möglichkeiten. */
const SAND_SELECTS: Array<{
  key: EnumSandStyleKey
  label: string
  hint: string
  options: Array<{ value: string; label: string }>
}> = [
  {
    key: 'palette',
    label: 'Sandfarbe',
    hint: 'Warm, neutral, hell oder dunkel.',
    options: [
      { value: 'warm', label: 'Warm (Original)' },
      { value: 'neutral', label: 'Neutral' },
      { value: 'hell', label: 'Hell' },
      { value: 'dunkel', label: 'Dunkel' },
    ],
  },
  {
    key: 'rimProfile',
    label: 'Wall-Profil',
    hint: 'Sinusförmig, flaches Plateau oder spitze Kante.',
    options: [
      { value: 'sinus', label: 'Sinus' },
      { value: 'flach', label: 'Flach' },
      { value: 'spitz', label: 'Spitz' },
    ],
  },
  {
    key: 'ballStyle',
    label: 'Kugel-Darstellung',
    hint: 'Metallisch, flach oder ganz ohne Marker.',
    options: [
      { value: 'metall', label: 'Metall' },
      { value: 'flach', label: 'Flach' },
      { value: 'aus', label: 'Aus' },
    ],
  },
  {
    key: 'smoothingQuality',
    label: 'Skalierungsqualität',
    hint: 'Weiche oder kantigere Verkleinerung der Vorschau.',
    options: [
      { value: 'low', label: 'Schnell' },
      { value: 'medium', label: 'Mittel' },
      { value: 'high', label: 'Weich' },
    ],
  },
]

/**
 * Feste Beispielspirale für den Dialog: mehrere enge Windungen zeigen Furche,
 * Wall und Kugel gleichzeitig. Die Werte liegen normiert vor wie in einer
 * `.thr`-Datei; die Vorschau benutzt damit exakt denselben Renderer wie die
 * Musterliste und das SD-PNG.
 */
const EXAMPLE_POINTS: ThrPolarPoint[] = Array.from({ length: 720 }, (_, index) => {
  const t = index / 719
  return {
    theta: t * Math.PI * 14,
    rho: 0.16 + t * 0.72 + Math.sin(t * Math.PI * 12) * 0.025,
  }
})

const EXAMPLE_BALL = EXAMPLE_POINTS[EXAMPLE_POINTS.length - 1]

function formatSandValue(key: NumericSandStyleKey, value: number): string {
  if (key === 'grooveDepth' || key === 'vignetteStrength') return `${Math.round(value * 100)} %`
  if (key === 'lightAngle') return `${Math.round(value)}°`
  if (key === 'previewSupersample') return `${value}×`
  if (key === 'previewFieldMax') return `${value} px`
  if (key === 'contrast') return value.toFixed(1)
  if (key === 'rimHeight' || key === 'relaxation') return value.toFixed(3)
  if (key === 'followTau') return `${value.toFixed(2)} s`
  return value.toFixed(2)
}

export function SandStyleDialog({ onClose }: SandStyleDialogProps) {
  const sandStyle = useSandStyle()

  // Escape schliesst nur diesen Dialog, nicht die ganze App.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  function changeSandValue<K extends keyof SandStyle>(key: K, value: SandStyle[K]) {
    setSandStyle({ [key]: value } as Pick<SandStyle, K>)
  }

  /** Enum-Auswahl: der Wert kommt aus <select> und ist dort immer eine Zeichenkette. */
  function changeSandEnum(key: EnumSandStyleKey, value: string) {
    setSandStyle({ [key]: value } as Partial<SandStyle>)
  }

  return (
    <div
      className="page-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="page-modal sand-style-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sand-style-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="page-modal__head">
          <div>
            <h2 id="sand-style-dialog-title">Sand-Optik</h2>
            <p className="page-modal__sub">
              Nur für die Anzeige – der Tisch zeichnet unverändert weiter. Das Beispielmuster aktualisiert sich sofort.
            </p>
          </div>
          <div className="page-modal__actions">
            <button type="button" className="icon-button" aria-label="Sand-Optik schließen" onClick={onClose}>
              <CloseIcon />
            </button>
          </div>
        </header>

        <div className="page-modal__body">
          <div className="sand-style-dialog__layout">
            <div className="sand-style-dialog__preview">
              <div className="sand-style-preview">
                <SandPreview
                  points={EXAMPLE_POINTS}
                  ball={EXAMPLE_BALL}
                  label="Beispielmuster für die Sand-Optik"
                />
              </div>
              <p className="hint">
                Dieses Beispiel bleibt immer gleich – so siehst du nur die Wirkung deiner Einstellungen.
              </p>
            </div>

            <div className="sandbed-controls sand-style-dialog__controls">
              <div className="sand-presets" role="group" aria-label="Sand-Stil-Presets">
                {SAND_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`sand-preset${activeSandPreset() === preset.id ? ' sand-preset--on' : ''}`}
                    aria-pressed={activeSandPreset() === preset.id}
                    title={preset.hint}
                    onClick={() => applySandPreset(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <p className="hint">
                Presets setzen die Stilwerte auf einmal. Danach lassen sich einzelne Regler weiter anpassen.
              </p>

              <div className="sand-selects">
                {SAND_SELECTS.map((select) => (
                  <label className="field" key={select.key}>
                    <span>{select.label}</span>
                    <select
                      value={String(sandStyle[select.key])}
                      onChange={(event) => changeSandEnum(select.key, event.target.value)}
                    >
                      {select.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <small>{select.hint}</small>
                  </label>
                ))}
              </div>

              {SAND_GROUPS.map((group, index) => (
                <details className="sand-group" key={group.title} open={index < 2}>
                  <summary>{group.title}</summary>
                  <p className="hint">{group.hint}</p>
                  {group.keys.map((key) => {
                    const range = SAND_STYLE_RANGES[key]
                    const { label, hint } = SAND_CONTROL_LABELS[key]
                    return (
                      <div className="sand-setting" key={key}>
                        <div className="sand-setting__row">
                          <span>
                            <strong>{label}</strong>
                            <small>{hint}</small>
                          </span>
                          <span className="sand-setting__value">{formatSandValue(key, sandStyle[key])}</span>
                        </div>
                        <input
                          className="range"
                          type="range"
                          min={range.min}
                          max={range.max}
                          step={range.step}
                          value={sandStyle[key]}
                          aria-label={label}
                          onChange={(event) => changeSandValue(key, Number(event.target.value))}
                        />
                      </div>
                    )
                  })}
                </details>
              ))}

              <div className="sand-switches">
                <Toggle
                  checked={sandStyle.showPosition}
                  onChange={(checked) => changeSandValue('showPosition', checked)}
                  label="Position anzeigen"
                  description="Gemeldete Position blau, Dateiposition gelb – Abweichung zeigt Kalibrierungsbedarf."
                />
                <Toggle
                  checked={sandStyle.highResolution}
                  onChange={(checked) => changeSandValue('highResolution', checked)}
                  label="Hohe Auflösung"
                  description="Live-Bett mit Vorschau-Auflösung zeichnen; kostet deutlich mehr Rechenzeit."
                />
              </div>
              <button type="button" className="touch-button" onClick={resetSandStyle}>
                Werkseinstellung
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
