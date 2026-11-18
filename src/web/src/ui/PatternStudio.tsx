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
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import type { TableClient } from '../api/TableClient'
import type { SandStatus } from '../api/types'
import { cartesianToPolarPoints } from '../pattern/thrPreview'
import {
  invalidatePattern,
  previewImagePath,
  setPatternPoints,
  setPreviewImage,
  thumbnailKey,
} from '../pattern/thumbnails'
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
import { createPreviewImage } from './previewImage'
import { useDragReorder } from './useDragReorder'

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

/** Eine Zeile der Layerliste (Reihenfolge per Ziehen am Griff). */
function LayerRow({
  layer,
  index,
  active,
  dragging,
  style,
  onSelect,
  onToggle,
  onCopy,
  onDelete,
  onDragStart,
}: {
  layer: StudioLayer
  index: number
  active: boolean
  dragging: boolean
  style: CSSProperties
  onSelect: () => void
  onToggle: () => void
  onCopy: () => void
  onDelete: () => void
  onDragStart: (event: React.PointerEvent<HTMLElement>) => void
}) {
  return (
    <li
      data-drag-row
      style={style}
      className={`studio-layer${active ? ' is-active' : ''}${layer.visible ? '' : ' is-hidden-layer'}${
        dragging ? ' studio-layer--drag' : ''
      }`}
    >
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
        <strong>{shapeModels[layer.type].label}</strong>
        <small>Ebene {index + 1}</small>
      </button>
      {active && (
        <>
          <button
            type="button"
            className="icon-button studio-layer__action"
            title="Layer kopieren"
            aria-label="Layer kopieren"
            onClick={onCopy}
          >
            ⧉
          </button>
          <button
            type="button"
            className="icon-button icon-button--danger studio-layer__action"
            title="Layer löschen"
            aria-label="Layer löschen"
            onClick={onDelete}
          >
            ✕
          </button>
        </>
      )}
      <button
        type="button"
        className="icon-button studio-layer__grip"
        title="Ziehen zum Sortieren"
        aria-label={`${shapeModels[layer.type].label} verschieben`}
        onPointerDown={onDragStart}
      >
        ⠿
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
  /** Blatt "Maschine & Export" offen? */
  const [settingsOpen, setSettingsOpen] = useState(false)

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

  /** Layer per Ziehen am Griff umsortieren. */
  const reorderLayers = useCallback((from: number, to: number) => {
    setStudio((current) => {
      if (from === to || from < 0 || to < 0 || from >= current.layers.length || to >= current.layers.length) {
        return current
      }
      const layers = [...current.layers]
      const [layer] = layers.splice(from, 1)
      layers.splice(to, 0, layer)
      return { ...current, layers }
    })
  }, [])

  const { listRef, drag, beginDrag, offsetFor } = useDragReorder(studio.layers.length, reorderLayers)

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

      // Gleicher Dateiname, neue Fassung: alte Punkte und altes Vorschaubild
      // duerfen nicht weiterverwendet werden.
      invalidatePattern(patternPath)
      // Punkte sofort merken: das Muster ist damit in der Playlist-Liste zu
      // sehen, ohne die Datei noch einmal vom Tisch zu holen.
      setPatternPoints(
        thumbnailKey(patternPath),
        cartesianToPolarPoints(toolpath.points, studio.machine.maxRadius),
      )

      // Vorschaubild neben das Muster auf die SD-Karte legen. Schlaegt nur
      // dieser Schritt fehl, bleibt das Muster trotzdem gueltig; die Liste
      // faellt dann auf das lokal gezeichnete Relief zurueck.
      let previewSaved = false
      try {
        const preview = await createPreviewImage({
          vertices: toolpath.points,
          maxRadius: studio.machine.maxRadius,
        })
        await client.uploadBlob(previewImagePath(patternPath), preview)
        setPreviewImage(patternPath, preview)
        previewSaved = true
      } catch {
        previewSaved = false
      }

      const statusText = response?.status ? ` (${response.status})` : ''
      const previewText = previewSaved ? ' · Vorschau auf SD' : ' · ohne Vorschaubild'
      if (thenRun) await client.run(patternPath, clear === 'none' ? undefined : clear)
      setMessage(
        thenRun
          ? `${patternPath} hochgeladen und gestartet${statusText}${previewText}`
          : `${patternPath} hochgeladen${statusText}${previewText}`,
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

  return (
    <div className="panel studio">
      <div className="panel-heading">
        <div>
          <h2 id="pattern-title" className="panel-title">
            Layerbasierter Generator
          </h2>
          <p className="panel-subtitle">Formen kombinieren und als <code>.thr</code> exportieren.</p>
        </div>
        <div className="studio-heading-actions">
          <span className="chip">{exported.lineCount.toLocaleString('de-DE')} Punkte</span>
          <button
            type="button"
            className="icon-button"
            aria-label="Maschine und Export öffnen"
            title="Maschine & Export"
            onClick={() => setSettingsOpen(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8" strokeLinecap="round" />
              <circle cx="16" cy="7" r="2.2" />
              <circle cx="10" cy="17" r="2.2" />
            </svg>
          </button>
        </div>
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
            Tippen wählt aus · Ziehen verschiebt · Griffe skalieren und drehen
          </p>
        </div>

        <div className="studio-side">
          <div className="studio-section-head">
            <h3>Layer</h3>
            <button
              type="button"
              className="icon-button icon-button--add"
              aria-label="Layer hinzufügen"
              title="Layer hinzufügen"
              onClick={addLayer}
            >
              +
            </button>
          </div>

          <ul className="studio-layer-list" ref={listRef}>
            {studio.layers.map((layer, index) => (
              <LayerRow
                key={layer.id}
                layer={layer}
                index={index}
                active={layer.id === studio.activeId}
                dragging={drag?.index === index}
                style={{ transform: `translateY(${drag?.index === index ? drag.dy : offsetFor(index)}px)` }}
                onSelect={() => setStudio((current) => ({ ...current, activeId: layer.id }))}
                onToggle={() => patchLayer(layer.id, (item) => ({ ...item, visible: !item.visible }))}
                onCopy={() => duplicateLayer()}
                onDelete={() => deleteLayer()}
                onDragStart={(event) => beginDrag(index, event)}
              />
            ))}
            {studio.layers.length === 0 && <li className="studio-layer-list__empty">Noch kein Layer.</li>}
          </ul>

          {active && activeIndex >= 0 && (
            <div className="studio-editor">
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

              {fixedMachineGeometry && (
                <p className="notice notice--info">
                  Diese Form nutzt den gesamten Tisch; Position und Größe sind fest.
                </p>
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
          <h3>Export</h3>
          <span>{(sizeBytes / 1024).toFixed(1)} KB</span>
        </div>

        <label className="field">
          <span>Dateiname</span>
          <input
            type="text"
            value={studio.export.fileName}
            onChange={(event) => patchExport({ fileName: event.target.value })}
          />
          <small>
            Liegt danach als <code>{patternPath}</code> auf der SD-Karte.
          </small>
        </label>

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

      {settingsOpen &&
        createPortal(
          <div className="sheet-backdrop" role="presentation" onClick={() => setSettingsOpen(false)}>
            <div
              className="sheet sheet--settings"
              role="dialog"
              aria-modal="true"
              aria-label="Maschine und Export"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="sheet__grip" aria-hidden="true" />
              <div className="sheet__head">
                <h3>Maschine & Export</h3>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Schließen"
                  onClick={() => setSettingsOpen(false)}
                >
                  ✕
                </button>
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

              <details className="thr-panel studio-preview-panel">
                <summary>Dateianfang anzeigen</summary>
                <pre>{previewLines}</pre>
              </details>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
