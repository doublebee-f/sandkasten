// Musterstudio: layerbasierte Mustergenerierung, Vorschau und `.thr`-Export.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/app.js
//         original-source/myversion_generation/sandtable-studio/index.html
// Uebernommen: Layerliste mit Sichtbarkeit/Reihenfolge, Formauswahl mit
// dynamischen Parametern, Transformationsfelder (Position, Groesse, Drehung),
// Verbindungsart, Maschinen-/Exporteinstellungen, Statuszeile und der
// Export-/Vorschau-Ablauf.
//
// Angepasst: React statt imperative DOM-Erzeugung; die Generatoren, das
// Clipping und der Export liegen in `src/pattern/studio/`. Layer lassen sich
// direkt in der Vorschau per Zeiger/Finger verschieben, skalieren und drehen
// (zusaetzlich zu den Zahlenfeldern). Hochladen/Starten nutzt die bestehende
// Firmware-API der M1-App.

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import {
  buildThrExport,
  buildToolpath,
  thrFileName,
  updateLayerAspect,
} from '../pattern/studio/pipeline'
import { shapeModels, shapeTypeOrder } from '../pattern/studio/registry'
import type { ShapeControl } from '../pattern/studio/registry'
import { createLayer, createLayerId, loadStudioState, saveStudioState } from '../pattern/studio/state'
import type {
  ConnectionMethod,
  EndpointTarget,
  ExportSettings,
  MachineSettings,
  ShapeState,
  ShapeType,
  StudioLayer,
  StudioState,
} from '../pattern/studio/types'
import { StudioPreview } from './StudioPreview'
import type { LayerTransformPatch } from './StudioPreview'

interface PatternStudioProps {
  client: TableClient
  status: SandStatus | null
  onChanged: () => void
  onUploaded: () => void
}

type ClearMode = 'none' | 'adaptive' | 'in' | 'out' | 'sideway' | 'random'

const CLEAR_MODES: Array<{ value: ClearMode; label: string }> = [
  { value: 'none', label: 'kein Clear' },
  { value: 'adaptive', label: 'adaptiv' },
  { value: 'in', label: 'nach innen' },
  { value: 'out', label: 'nach außen' },
  { value: 'sideway', label: 'seitlich' },
  { value: 'random', label: 'zufällig' },
]

const CONNECTION_LABELS: Record<ConnectionMethod, string> = {
  line: 'direkt',
  perimeter: 'am Tischrand',
}

const ENDPOINT_LABELS: Record<EndpointTarget, string> = {
  none: 'kein',
  center: 'Mitte',
  perimeter: 'Rand',
}

/** Technische Auswahlwerte auf deutsche Anzeigetexte abbilden. */
const CHOICE_LABELS: Record<string, string> = {
  clockwise: 'im Uhrzeigersinn',
  counterclockwise: 'gegen den Uhrzeigersinn',
  Arc: 'Bogen',
  Segment: 'Segment',
  Diagonal: 'Diagonal',
  Random: 'Zufall',
  Perlin: 'Perlin',
  Simplex: 'Simplex',
  Rectangle: 'Rechteck',
  Circle: 'Kreis',
  Hexagon: 'Sechseck',
  Triangle: 'Dreieck',
  Lines: 'Linien',
  Spiral: 'Spirale',
}

function choiceLabel(value: string): string {
  return CHOICE_LABELS[value] ?? value
}

function formatValue(value: number, step: number): string {
  if (!Number.isFinite(value)) return '–'
  if (step < 1) return String(Number(value.toFixed(step < 0.1 ? 2 : 1)))
  return String(Math.round(value))
}

/** Parameterfeld einer Form (Checkbox, Auswahl oder Zahl/Schieberegler). */
function ControlField({
  control,
  shape,
  onChange,
}: {
  control: ShapeControl
  shape: ShapeState
  onChange: (key: string, value: unknown) => void
}) {
  if (control.visibleWhen && !control.visibleWhen(shape)) return null
  if (control.visibleFor) {
    const [key, value] = Object.entries(control.visibleFor)[0] ?? []
    if (key && shape[key] !== value && shape[key] !== control.visibleAlso) return null
  }

  const raw = shape[control.key]
  if (control.checkbox) {
    return (
      <label className="studio-check">
        <input
          type="checkbox"
          checked={Boolean(raw)}
          onChange={(event) => onChange(control.key, event.target.checked)}
        />
        <span>{control.label}</span>
      </label>
    )
  }

  if (control.choices || control.choicesFor) {
    const choices = control.choicesFor ? control.choicesFor(shape) : (control.choices ?? [])
    return (
      <label className="field">
        <span>{control.label}</span>
        <select value={String(raw)} onChange={(event) => onChange(control.key, event.target.value)}>
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {choiceLabel(choice)}
            </option>
          ))}
        </select>
      </label>
    )
  }

  const min = control.minimumFor ? control.minimumFor(shape) : control.min
  const max = control.maximumFor ? control.maximumFor(shape) : control.max
  const step = control.step ?? 1
  const value = Number(raw)
  const unit = control.unit ?? ''

  // Grosse Bereiche (z. B. Seeds) sind als Schieberegler unbrauchbar.
  if (min !== undefined && max !== undefined && max - min <= 200) {
    return (
      <label className="field">
        <span className="field__row">
          <span>{control.label}</span>
          <strong>
            {formatValue(value, step)}
            {unit}
          </strong>
        </span>
        <input
          className="range"
          type="range"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : min}
          onChange={(event) => onChange(control.key, Number(event.target.value))}
        />
      </label>
    )
  }

  return (
    <label className="field">
      <span>{control.label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isFinite(next)) onChange(control.key, next)
        }}
      />
    </label>
  )
}

/** Eine Zeile der Layerliste. */
function LayerRow({
  layer,
  active,
  first,
  last,
  onSelect,
  onToggle,
  onMove,
}: {
  layer: StudioLayer
  active: boolean
  first: boolean
  last: boolean
  onSelect: () => void
  onToggle: () => void
  onMove: (delta: number) => void
}) {
  return (
    <li className={`studio-layer${active ? ' is-active' : ''}${layer.visible ? '' : ' is-hidden-layer'}`}>
      <button
        type="button"
        className="icon-button studio-layer__eye"
        title={layer.visible ? 'Layer ausblenden' : 'Layer einblenden'}
        aria-label={layer.visible ? 'Layer ausblenden' : 'Layer einblenden'}
        onClick={onToggle}
      >
        {layer.visible ? '◉' : '○'}
      </button>
      <button type="button" className="studio-layer__select" onClick={onSelect}>
        <strong>{layer.name}</strong>
        <small>{shapeModels[layer.type].label}</small>
      </button>
      <button
        type="button"
        className="icon-button"
        title="Nach oben"
        aria-label="Layer nach oben"
        disabled={first}
        onClick={() => onMove(-1)}
      >
        ↑
      </button>
      <button
        type="button"
        className="icon-button"
        title="Nach unten"
        aria-label="Layer nach unten"
        disabled={last}
        onClick={() => onMove(1)}
      >
        ↓
      </button>
    </li>
  )
}

/** Punktliste des manuellen Linienzugs. */
// Quelle: original-source/myversion_generation/sandtable-studio/src/app.js,
//         `renderPoints`/`pointEditor`; index.html, `polylineControls`.
// Uebernommen: Punktliste mit X/Y-Feldern, Loeschen, "neuer Punkt" und
// Hinweistext. Angepasst: React-Komponente statt DOM-Aufbau; die Aenderung
// geht als kompletter Punktestand an den Layer zurueck.
function PolylineEditor({
  points,
  onChange,
}: {
  points: Array<{ x: number; y: number }>
  onChange: (points: Array<{ x: number; y: number }>) => void
}) {
  const [draft, setDraft] = useState({ x: 0, y: 0 })

  function updatePoint(index: number, key: 'x' | 'y', raw: string) {
    const value = Number(raw)
    if (!Number.isFinite(value)) return
    onChange(points.map((point, position) => (position === index ? { ...point, [key]: value } : point)))
  }

  return (
    <div className="studio-controls">
      <div className="studio-section-head studio-section-head--small">
        <h4>Formpunkte (lokal, mm)</h4>
        <span>{points.length}</span>
      </div>

      {points.length === 0 && (
        <p className="notice notice--info">Noch keine Punkte. Unten einen Punkt hinzufügen.</p>
      )}

      <ul className="studio-point-list">
        {points.map((point, index) => (
          <li key={index} className="studio-point">
            <span className="studio-point__number">{index + 1}</span>
            <label className="field">
              <span>X</span>
              <input
                type="number"
                step={0.1}
                value={point.x}
                onChange={(event) => updatePoint(index, 'x', event.target.value)}
              />
            </label>
            <label className="field">
              <span>Y</span>
              <input
                type="number"
                step={0.1}
                value={point.y}
                onChange={(event) => updatePoint(index, 'y', event.target.value)}
              />
            </label>
            <button
              type="button"
              className="icon-button"
              title={`Punkt ${index + 1} löschen`}
              aria-label={`Punkt ${index + 1} löschen`}
              onClick={() => onChange(points.filter((_, position) => position !== index))}
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <div className="studio-fields">
        <label className="field">
          <span>Neuer Punkt X</span>
          <input
            type="number"
            step={0.1}
            value={draft.x}
            onChange={(event) => setDraft({ ...draft, x: Number(event.target.value) || 0 })}
          />
        </label>
        <label className="field">
          <span>Neuer Punkt Y</span>
          <input
            type="number"
            step={0.1}
            value={draft.y}
            onChange={(event) => setDraft({ ...draft, y: Number(event.target.value) || 0 })}
          />
        </label>
      </div>

      <button type="button" className="touch-button" onClick={() => onChange([...points, { ...draft }])}>
        + Punkt
      </button>
      <p className="field small">
        Punkte werden nacheinander verbunden. Die Transformation wirkt auf den gesamten Linienzug.
      </p>
    </div>
  )
}

export function PatternStudio({ client, status, onChanged, onUploaded }: PatternStudioProps) {
  const [studio, setStudio] = useState<StudioState>(() => loadStudioState())
  const [clear, setClear] = useState<ClearMode>('none')
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  // Jede Aenderung sofort sichern - wie im Studio, damit ein Tab-Wechsel oder
  // versehentliches Neuladen die Arbeit nicht verliert.
  useEffect(() => {
    saveStudioState(studio)
  }, [studio])

  const active = studio.layers.find((layer) => layer.id === studio.activeId) ?? null
  const activeIndex = active ? studio.layers.findIndex((layer) => layer.id === active.id) : -1

  const toolpath = useMemo(() => buildToolpath(studio), [studio])
  const exported = useMemo(
    () => buildThrExport(studio, ['Erzeugt mit dem Sandtisch-Musterstudio'], toolpath),
    [studio, toolpath],
  )

  const fileName = thrFileName(studio.export.fileName)
  const patternPath = `/patterns/${fileName}`
  const sizeBytes = new TextEncoder().encode(exported.text).length
  const previewLines = exported.text.split('\n').slice(0, 8).join('\n')

  function patchLayer(id: string, updater: (layer: StudioLayer) => StudioLayer) {
    setStudio((current) => ({
      ...current,
      layers: current.layers.map((layer) => (layer.id === id ? updater(layer) : layer)),
    }))
  }

  // Gesten aus der Vorschau: Auswahl und direkte Transformation. Beide
  // Callbacks bleiben stabil, damit der Wheel-Listener nicht bei jedem
  // Tastendruck neu registriert wird.
  const selectLayer = useCallback((id: string | null) => {
    setStudio((current) => (current.activeId === id ? current : { ...current, activeId: id }))
  }, [])

  const transformLayer = useCallback((id: string, patch: LayerTransformPatch) => {
    setStudio((current) => ({
      ...current,
      layers: current.layers.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
    }))
  }, [])

  function addLayer() {
    setStudio((current) => {
      const layer = updateLayerAspect(
        createLayer('polygon', `Layer ${current.layers.length + 1}`),
        current.machine,
      )
      return { ...current, layers: [...current.layers, layer], activeId: layer.id }
    })
  }

  function duplicateLayer() {
    setStudio((current) => {
      const index = current.layers.findIndex((layer) => layer.id === current.activeId)
      if (index < 0) return current
      const source = current.layers[index]
      const copy: StudioLayer = {
        ...source,
        id: createLayerId(),
        name: `${source.name} Kopie`,
        shape: JSON.parse(JSON.stringify(source.shape)) as ShapeState,
      }
      const layers = [...current.layers]
      layers.splice(index + 1, 0, copy)
      return { ...current, layers, activeId: copy.id }
    })
  }

  function deleteLayer() {
    setStudio((current) => {
      const index = current.layers.findIndex((layer) => layer.id === current.activeId)
      if (index < 0) return current
      const layers = current.layers.filter((layer) => layer.id !== current.activeId)
      const activeId = layers[Math.min(index, layers.length - 1)]?.id ?? null
      return { ...current, layers, activeId }
    })
  }

  function moveLayer(index: number, delta: number) {
    setStudio((current) => {
      const target = index + delta
      if (target < 0 || target >= current.layers.length) return current
      const layers = [...current.layers]
      const [layer] = layers.splice(index, 1)
      layers.splice(target, 0, layer)
      return { ...current, layers }
    })
  }

  function changeType(type: ShapeType) {
    if (!active) return
    const model = shapeModels[type]
    let layer: StudioLayer = { ...active, type, shape: model.initialState() }
    if (!model.fixedSize) layer = updateLayerAspect(layer, studio.machine)
    patchLayer(active.id, () => layer)
  }

  function changeShape(key: string, value: unknown) {
    if (!active) return
    const model = shapeModels[active.type]
    const shape = model.normalizeState({ ...active.shape, [key]: value })
    let layer: StudioLayer = { ...active, shape }
    if (!model.fixedSize) layer = updateLayerAspect(layer, studio.machine)
    patchLayer(active.id, () => layer)
  }

  function changeTransform(key: 'x' | 'y' | 'width' | 'height' | 'rotation', value: number) {
    if (!active || !Number.isFinite(value)) return
    let layer: StudioLayer = { ...active, [key]: value }
    if ((key === 'width' || key === 'height') && active.maintainAspectRatio) {
      const ratio = active.aspectRatio || 1
      if (key === 'width') layer.height = value / ratio
      else layer.width = value * ratio
    }
    if (key === 'width' || key === 'height') layer.aspectRatio = layer.width / layer.height || 1
    patchLayer(active.id, () => layer)
  }

  function toggleAspect(maintain: boolean) {
    if (!active) return
    patchLayer(active.id, (layer) => ({
      ...layer,
      maintainAspectRatio: maintain,
      aspectRatio: maintain ? layer.width / layer.height || 1 : layer.aspectRatio,
    }))
  }

  function patchMachine(patch: Partial<MachineSettings>) {
    setStudio((current) => ({ ...current, machine: { ...current.machine, ...patch } }))
  }

  function patchExport(patch: Partial<ExportSettings>) {
    setStudio((current) => ({ ...current, export: { ...current.export, ...patch } }))
  }

  async function upload(thenRun: boolean) {
    setBusy(thenRun ? 'Hochladen & Starten' : 'Hochladen')
    setMessage(null)
    try {
      if (!exported.text) throw new Error('Keine sichtbaren Layer mit Punkten.')
      const response = await client.upload(patternPath, exported.text)
      const statusText = response?.status ? ` (${response.status})` : ''
      if (thenRun) await client.run(patternPath, clear === 'none' ? undefined : clear)
      setMessage(
        thenRun
          ? `${patternPath} hochgeladen und gestartet${statusText}`
          : `${patternPath} hochgeladen${statusText}`,
      )
      onUploaded()
      onChanged()
    } catch (err) {
      setMessage(`Fehler: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  function downloadLocally() {
    const blob = new Blob([exported.text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const controls: ShapeControl[] = active ? (shapeModels[active.type].controls ?? []) : []
  const selectedModel = active ? shapeModels[active.type] : null
  const fixedMachineGeometry = Boolean(selectedModel?.fixedMachineGeometry)
  const fixedSize = Boolean(selectedModel?.fixedSize)

  return (
    <div className="panel studio">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Musterstudio</p>
          <h2 id="pattern-title" className="panel-title">Layerbasierter Generator</h2>
          <p className="panel-subtitle">
            Formen kombinieren, verbinden, am Tischrand beschneiden und als <code>.thr</code> exportieren.
          </p>
        </div>
        <span className="chip">{exported.lineCount.toLocaleString('de-DE')} Punkte</span>
      </div>

      <div className="studio-layout">
        <div className="studio-preview-column">
          <StudioPreview
            segments={toolpath.segments}
            layers={studio.layers}
            activeId={studio.activeId}
            machine={studio.machine}
            status={status}
            onSelect={selectLayer}
            onTransform={transformLayer}
          />
          <p className="studio-gesture-hint">
            Layer antippen, dann ziehen zum Verschieben · Eckgriffe skalieren · Griff oben
            dreht in 45°-Schritten · Mausrad skaliert
          </p>
          <dl className="stat-grid studio-stats">
            <div>
              <dt>Layer</dt>
              <dd>{studio.layers.length}</dd>
            </div>
            <div>
              <dt>Umdrehungen</dt>
              <dd>{exported.revolutions.toFixed(2)}</dd>
            </div>
            <div>
              <dt>max. ρ</dt>
              <dd>{exported.maxRho.toFixed(3)}</dd>
            </div>
            <div>
              <dt>Datei</dt>
              <dd>
                <code>{fileName}</code>
              </dd>
            </div>
          </dl>
        </div>

        <div className="studio-side">
          <div className="studio-section-head">
            <h3>Layer</h3>
            <span>{studio.layers.filter((layer) => layer.visible).length} sichtbar</span>
          </div>

          <ul className="studio-layer-list">
            {studio.layers.map((layer, index) => (
              <LayerRow
                key={layer.id}
                layer={layer}
                active={layer.id === studio.activeId}
                first={index === 0}
                last={index === studio.layers.length - 1}
                onSelect={() => setStudio((current) => ({ ...current, activeId: layer.id }))}
                onToggle={() => patchLayer(layer.id, (item) => ({ ...item, visible: !item.visible }))}
                onMove={(delta) => moveLayer(index, delta)}
              />
            ))}
            {studio.layers.length === 0 && <li className="studio-layer-list__empty">Noch kein Layer.</li>}
          </ul>

          <div className="button-row studio-layer-actions">
            <button type="button" className="touch-button" onClick={addLayer}>
              + Layer
            </button>
            <button type="button" className="touch-button" onClick={duplicateLayer} disabled={!active}>
              Kopieren
            </button>
            <button type="button" className="touch-button touch-button--danger" onClick={deleteLayer} disabled={!active}>
              Löschen
            </button>
          </div>

          {active && activeIndex >= 0 && (
            <div className="studio-editor">
              <label className="field">
                <span>Name</span>
                <input
                  type="text"
                  value={active.name}
                  onChange={(event) =>
                    patchLayer(active.id, (layer) => ({ ...layer, name: event.target.value || 'Layer' }))
                  }
                />
              </label>

              <label className="field">
                <span>Form</span>
                <select value={active.type} onChange={(event) => changeType(event.target.value as ShapeType)}>
                  {shapeTypeOrder.map((type) => (
                    <option key={type} value={type}>
                      {shapeModels[type].label}
                    </option>
                  ))}
                </select>
              </label>

              {controls.length > 0 && (
                <div className="studio-controls">
                  {controls.map((control) => (
                    <ControlField key={control.key} control={control} shape={active.shape} onChange={changeShape} />
                  ))}
                </div>
              )}

              {active.type === 'polyline' && (
                <PolylineEditor
                  points={Array.isArray(active.shape.points) ? active.shape.points : []}
                  onChange={(points) => {
                    let layer: StudioLayer = {
                      ...active,
                      shape: shapeModels.polyline.normalizeState({ points }),
                    }
                    layer = updateLayerAspect(layer, studio.machine)
                    patchLayer(active.id, () => layer)
                  }}
                />
              )}

              <div className="studio-section-head studio-section-head--small">
                <h4>Transformation</h4>
              </div>

              {fixedMachineGeometry ? (
                <p className="notice notice--info">Diese Form nutzt den gesamten Tisch; Position und Größe sind fest.</p>
              ) : (
                <div className="studio-fields">
                  <label className="field">
                    <span>X (mm)</span>
                    <input
                      type="number"
                      step={1}
                      value={active.x}
                      onChange={(event) => changeTransform('x', Number(event.target.value))}
                    />
                  </label>
                  <label className="field">
                    <span>Y (mm)</span>
                    <input
                      type="number"
                      step={1}
                      value={active.y}
                      onChange={(event) => changeTransform('y', Number(event.target.value))}
                    />
                  </label>
                  {!fixedSize && (
                    <>
                      <label className="field">
                        <span>Breite (mm)</span>
                        <input
                          type="number"
                          min={5}
                          step={1}
                          value={active.width}
                          onChange={(event) => changeTransform('width', Number(event.target.value))}
                        />
                      </label>
                      <label className="field">
                        <span>Höhe (mm)</span>
                        <input
                          type="number"
                          min={5}
                          step={1}
                          value={active.height}
                          onChange={(event) => changeTransform('height', Number(event.target.value))}
                        />
                      </label>
                    </>
                  )}
                  <label className="field">
                    <span>Drehung (°)</span>
                    <input
                      type="number"
                      step={1}
                      value={active.rotation}
                      onChange={(event) => changeTransform('rotation', Number(event.target.value))}
                    />
                  </label>
                </div>
              )}

              {!fixedSize && (
                <label className="studio-check">
                  <input
                    type="checkbox"
                    checked={active.maintainAspectRatio}
                    onChange={(event) => toggleAspect(event.target.checked)}
                  />
                  <span>Seitenverhältnis beibehalten</span>
                </label>
              )}

              <label className="field">
                <span>Verbindung zur vorherigen Ebene</span>
                <select
                  value={active.connectionMethod}
                  onChange={(event) =>
                    patchLayer(active.id, (layer) => ({
                      ...layer,
                      connectionMethod: event.target.value as ConnectionMethod,
                    }))
                  }
                >
                  {Object.entries(CONNECTION_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
      </div>

      <div className="studio-export">
        <div className="studio-section-head">
          <h3>Maschine & Export</h3>
          <span>{studio.machine.maxRadius} mm Radius</span>
        </div>
        <div className="studio-fields">
          <label className="field">
            <span>Tischradius (mm)</span>
            <input
              type="number"
              min={1}
              max={100000}
              step={1}
              value={studio.machine.maxRadius}
              onChange={(event) => patchMachine({ maxRadius: Number(event.target.value) || 1 })}
            />
          </label>
          <label className="field">
            <span className="field__row">
              <span>rho-Maximum</span>
              <strong>{studio.machine.polarRhoMax.toFixed(2)}</strong>
            </span>
            <input
              className="range"
              type="range"
              min={0.01}
              max={1}
              step={0.01}
              value={studio.machine.polarRhoMax}
              onChange={(event) => patchMachine({ polarRhoMax: Number(event.target.value) })}
            />
          </label>
          <label className="field">
            <span>Startpunkt</span>
            <select
              value={studio.machine.startPoint}
              onChange={(event) => patchMachine({ startPoint: event.target.value as EndpointTarget })}
            >
              {Object.entries(ENDPOINT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Endpunkt</span>
            <select
              value={studio.machine.endPoint}
              onChange={(event) => patchMachine({ endPoint: event.target.value as EndpointTarget })}
            >
              {Object.entries(ENDPOINT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Dateiname</span>
            <input
              type="text"
              value={studio.export.fileName}
              onChange={(event) => patchExport({ fileName: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Vor dem Muster wischen (Clear)</span>
            <select value={clear} onChange={(event) => setClear(event.target.value as ClearMode)}>
              {CLEAR_MODES.map((mode) => (
                <option key={mode.value} value={mode.value}>
                  {mode.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="studio-check">
          <input
            type="checkbox"
            checked={studio.export.reverse}
            onChange={(event) => patchExport({ reverse: event.target.checked })}
          />
          <span>Werkzeugweg umdrehen (innen/außen tauschen)</span>
        </label>

        <p className="studio-file-info">
          Ziel: <code>{patternPath}</code> · {(sizeBytes / 1024).toFixed(1)} KB
        </p>

        <div className="button-stack">
          <button
            type="button"
            className="touch-button touch-button--primary"
            onClick={() => void upload(true)}
            disabled={busy !== null || !exported.text}
          >
            {busy === 'Hochladen & Starten' ? 'Läuft…' : 'Hochladen & starten'}
          </button>
          <div className="button-row">
            <button
              type="button"
              className="touch-button"
              onClick={() => void upload(false)}
              disabled={busy !== null || !exported.text}
            >
              {busy === 'Hochladen' ? 'Lädt…' : 'Nur hochladen'}
            </button>
            <button
              type="button"
              className="touch-button"
              onClick={downloadLocally}
              disabled={busy !== null || !exported.text}
            >
              .thr speichern
            </button>
          </div>
        </div>

        {message && (
          <p className={`notice ${message.startsWith('Fehler') ? 'notice--error' : 'notice--ok'}`}>{message}</p>
        )}
      </div>

      <details className="panel thr-panel studio-preview-panel">
        <summary>Dateianfang anzeigen</summary>
        <pre>{previewLines}</pre>
      </details>
    </div>
  )
}
