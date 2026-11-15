// Vorschau des Musterstudios: Sandbett, alle Layer und Verbindungen.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/app.js
//         (`makePath`, `worldToCanvas`, Layer-Farben, Einzelpunkt-Marker und
//          `renderTransformControls`)
//         original-source/sandify/src/features/preview/ShapePreview.js
//         (Ziehen, Eckgriffe, Drehgriff und Mausrad-Skalierung)
// Uebernommen: Tischrand-Kreis, 1:1-Umrechnung Millimeter -> SVG, getrennte
// Pfade fuer Layer und Verbindungen, Markierung einzelner Punkte sowie die
// Transformations-Gesten (Verschieben, Groesse aendern, Drehen, Mausrad).
//
// Angepasst: React/SVG statt imperative DOM-Erzeugung; statt vier
// Layer-Farben bleibt es bei der einen Akzentfarbe - die aktive Ebene ist
// kraeftig, die uebrigen dezenter. Verbindungen sind gestrichelt. Die
// Gestenrechnung liegt testbar in `pattern/studio/transform.ts`.

import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { SandStatus } from '../api/types'
import { transformedPoints } from '../pattern/studio/pipeline'
import { shapeModels } from '../pattern/studio/registry'
import {
  layerLocalFromWorld,
  moveFromPointer,
  resizeFromPointer,
  rotationFromPointer,
  scaleLayerByWheel,
} from '../pattern/studio/transform'
import type { MachineSettings, StudioLayer, StudioPoint, ToolpathSegment } from '../pattern/studio/types'

/** Aenderungen, die eine Geste am aktiven Layer ausloest. */
export type LayerTransformPatch = Partial<
  Pick<StudioLayer, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'aspectRatio'>
>

interface StudioPreviewProps {
  segments: ToolpathSegment[]
  layers: StudioLayer[]
  activeId: string | null
  machine: MachineSettings
  status?: SandStatus | null
  onSelect: (id: string | null) => void
  onTransform: (id: string, patch: LayerTransformPatch) => void
}

/** Tischrand im 100x100-viewBox. */
const VIEW_RADIUS = 44

/** Laufende Geste; haelt die Startwerte fest, damit Zwischenstaende nicht springen. */
type Gesture = { pointerId: number } & (
  | {
      kind: 'move'
      layerId: string
      startPoint: StudioPoint
      startX: number
      startY: number
    }
  | {
      kind: 'rotate'
      layerId: string
      center: StudioPoint
      startAngle: number
      startRotation: number
    }
  | {
      kind: 'resize'
      layerId: string
      sx: 1 | -1
      sy: 1 | -1
      startLocal: StudioPoint
      startWidth: number
      startHeight: number
      startX: number
      startY: number
      startRotation: number
      maintainAspectRatio: boolean
    }
)

function toScreen(point: StudioPoint, maxRadius: number): { x: number; y: number } {
  const scale = maxRadius > 0 ? VIEW_RADIUS / maxRadius : 0
  return { x: 50 + point.x * scale, y: 50 - point.y * scale }
}

/** Pfad in SVG-Koordinaten; y wird gespiegelt (Tisch-Y waechst nach oben). */
function toPath(points: StudioPoint[], maxRadius: number): string {
  return points
    .map((point, index) => {
      const screen = toScreen(point, maxRadius)
      return `${index === 0 ? 'M' : 'L'}${screen.x.toFixed(2)} ${screen.y.toFixed(2)}`
    })
    .join(' ')
}

/** Aktuelle Kugelposition aus theta/rho (Firmware-Konvention). */
function ballPosition(status?: SandStatus | null): { x: number; y: number } | null {
  if (!status || typeof status.theta !== 'number' || typeof status.rho !== 'number') return null
  if (!Number.isFinite(status.theta) || !Number.isFinite(status.rho)) return null
  const rho = Math.max(0, Math.min(1, status.rho))
  return {
    x: 50 + rho * VIEW_RADIUS * Math.sin(status.theta),
    y: 50 - rho * VIEW_RADIUS * Math.cos(status.theta),
  }
}

interface ScreenBox {
  left: number
  right: number
  top: number
  bottom: number
}

/** Kann der Layer in der Vorschau verschoben werden? */
function canMoveLayer(layer: StudioLayer): boolean {
  const model = shapeModels[layer.type]
  return Boolean(model) && !model.fixedMachineGeometry
}

/** Hat der Layer einen Transformationsrahmen (Groesse/Drehung)? */
function canResizeLayer(layer: StudioLayer): boolean {
  const model = shapeModels[layer.type]
  return Boolean(model) && !model.fixedSize && !model.fixedMachineGeometry
}

/** Bildschirm-Rechteck um den aktiven Layer (fuer Rahmen und Eckgriffe). */
function layerScreenBox(layer: StudioLayer, machine: MachineSettings): ScreenBox | null {
  const points = transformedPoints(layer, machine)
  if (points.length < 2) return null
  const screen = points.map((point) => toScreen(point, machine.maxRadius))
  return {
    left: Math.min(...screen.map((point) => point.x)),
    right: Math.max(...screen.map((point) => point.x)),
    top: Math.min(...screen.map((point) => point.y)),
    bottom: Math.max(...screen.map((point) => point.y)),
  }
}

export function StudioPreview({
  segments,
  layers,
  activeId,
  machine,
  status,
  onSelect,
  onTransform,
}: StudioPreviewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const gestureRef = useRef<Gesture | null>(null)
  const maxRadius = machine.maxRadius

  const activeLayer = layers.find((layer) => layer.id === activeId) ?? null
  // Fuer den Wheel-Listener: immer den aktuellen Layer sehen, ohne den
  // Listener bei jeder Zustandsaenderung neu zu registrieren.
  const activeLayerRef = useRef<StudioLayer | null>(activeLayer)

  useEffect(() => {
    activeLayerRef.current = activeLayer
  }, [activeLayer])

  /** Zeigerposition in Tischkoordinaten (Millimeter, Ursprung = Mitte). */
  function clientToWorld(event: { clientX: number; clientY: number }): StudioPoint {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const rect = svg.getBoundingClientRect()
    const screenX = rect.width > 0 ? ((event.clientX - rect.left) / rect.width) * 100 : 50
    const screenY = rect.height > 0 ? ((event.clientY - rect.top) / rect.height) * 100 : 50
    const scale = maxRadius > 0 ? maxRadius / VIEW_RADIUS : 0
    return { x: (screenX - 50) * scale, y: (50 - screenY) * scale }
  }

  function startGesture(event: ReactPointerEvent<SVGElement>, gesture: Gesture) {
    event.preventDefault()
    event.stopPropagation()
    gestureRef.current = gesture
    svgRef.current?.setPointerCapture(event.pointerId)
  }

  function startMove(event: ReactPointerEvent<SVGElement>, layer: StudioLayer) {
    if (!canMoveLayer(layer)) return
    if (layer.id !== activeId) onSelect(layer.id)
    startGesture(event, {
      kind: 'move',
      pointerId: event.pointerId,
      layerId: layer.id,
      startPoint: clientToWorld(event),
      startX: layer.x,
      startY: layer.y,
    })
  }

  function startRotate(event: ReactPointerEvent<SVGElement>, layer: StudioLayer) {
    const center = { x: layer.x, y: layer.y }
    const point = clientToWorld(event)
    startGesture(event, {
      kind: 'rotate',
      pointerId: event.pointerId,
      layerId: layer.id,
      center,
      startAngle: Math.atan2(point.y - center.y, point.x - center.x),
      startRotation: layer.rotation,
    })
  }

  function startResize(
    event: ReactPointerEvent<SVGElement>,
    layer: StudioLayer,
    sx: 1 | -1,
    sy: 1 | -1,
  ) {
    const point = clientToWorld(event)
    startGesture(event, {
      kind: 'resize',
      pointerId: event.pointerId,
      layerId: layer.id,
      sx,
      sy,
      startLocal: layerLocalFromWorld(point, layer),
      startWidth: layer.width,
      startHeight: layer.height,
      startX: layer.x,
      startY: layer.y,
      startRotation: layer.rotation,
      maintainAspectRatio: layer.maintainAspectRatio,
    })
  }

  function handlePointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    const point = clientToWorld(event)

    if (gesture.kind === 'move') {
      onTransform(
        gesture.layerId,
        moveFromPointer(gesture.startPoint, gesture.startX, gesture.startY, point),
      )
      return
    }

    if (gesture.kind === 'rotate') {
      onTransform(gesture.layerId, {
        rotation: rotationFromPointer(
          gesture.center,
          gesture.startAngle,
          gesture.startRotation,
          point,
        ),
      })
      return
    }

    const size = resizeFromPointer(
      {
        sx: gesture.sx,
        sy: gesture.sy,
        startLocal: gesture.startLocal,
        startWidth: gesture.startWidth,
        startHeight: gesture.startHeight,
        maintainAspectRatio: gesture.maintainAspectRatio,
      },
      { x: gesture.startX, y: gesture.startY, rotation: gesture.startRotation },
      point,
    )
    onTransform(gesture.layerId, {
      width: size.width,
      height: size.height,
      aspectRatio: size.width / size.height || 1,
    })
  }

  function handlePointerEnd(event: ReactPointerEvent<SVGSVGElement>) {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    gestureRef.current = null
    if (svgRef.current?.hasPointerCapture(event.pointerId)) {
      svgRef.current.releasePointerCapture(event.pointerId)
    }
  }

  // Mausrad-Skalierung wie in Sandify. Der Listener muss nativ registriert
  // werden, weil React `preventDefault` bei Wheel-Ereignissen sonst ignoriert.
  // Quelle: original-source/sandify/src/features/preview/ShapePreview.js,
  //         `handleWheel`; `scaleByWheel` aus `src/common/util.js`.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const handleWheel = (event: WheelEvent) => {
      const layer = activeLayerRef.current
      if (!layer || !canResizeLayer(layer)) return
      if (!event.deltaX && !event.deltaY) return
      event.preventDefault()
      onTransform(layer.id, scaleLayerByWheel(layer, event.deltaX, event.deltaY))
    }
    svg.addEventListener('wheel', handleWheel, { passive: false })
    return () => svg.removeEventListener('wheel', handleWheel)
  }, [onTransform])

  const ball = ballPosition(status)
  const running = Boolean(status?.running)
  const box =
    activeLayer && canResizeLayer(activeLayer) ? layerScreenBox(activeLayer, machine) : null
  const center = activeLayer ? toScreen({ x: activeLayer.x, y: activeLayer.y }, maxRadius) : null
  const rotateY = box ? Math.max(4, box.top - 12) : 0
  const corners = box
    ? ([
        { key: 'nw', x: box.left, y: box.top, sx: -1, sy: 1 },
        { key: 'ne', x: box.right, y: box.top, sx: 1, sy: 1 },
        { key: 'sw', x: box.left, y: box.bottom, sx: -1, sy: -1 },
        { key: 'se', x: box.right, y: box.bottom, sx: 1, sy: -1 },
      ] as const)
    : []

  return (
    <div className="studio-preview">
      <div className="sand-bed__ring sand-bed__ring--outer" />
      <div className="sand-bed__ring sand-bed__ring--inner" />
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        role="img"
        aria-label="Vorschau des Musters auf dem Sandbett"
        onPointerDown={(event) => {
          // Tippen auf freie Sandflaeche hebt die Auswahl auf. Pfade, Griffe
          // und der Transformationsrahmen stoppen die Weitergabe selbst.
          if (event.target === event.currentTarget) onSelect(null)
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {segments.map((segment, index) => {
          // Einzelpunkte (z. B. "Punkt"-Layer) als Marker zeichnen, nicht als Pfad.
          if (segment.points.length === 1) {
            const screen = toScreen(segment.points[0], maxRadius)
            const active = segment.layerId === activeId
            return (
              <circle
                key={`${segment.layerId}-${index}`}
                cx={screen.x}
                cy={screen.y}
                r={active ? 1.8 : 1.2}
                className={`studio-preview__marker${active ? ' is-active' : ''}`}
              />
            )
          }
          const active = segment.kind === 'layer' && segment.layerId === activeId
          return (
            <path
              key={`${segment.layerId}-${index}`}
              d={toPath(segment.points, maxRadius)}
              className={[
                'studio-preview__path',
                segment.kind === 'connector' ? 'studio-preview__path--connector' : '',
                active ? 'is-active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
          )
        })}

        {/* Unsichtbare, breite Trefferflaechen: mit dem Finger leichter zu treffen. */}
        {segments.map((segment, index) => {
          if (segment.kind !== 'layer') return null
          const layer = layers.find((item) => item.id === segment.layerId)
          if (!layer || !layer.visible || !canMoveLayer(layer)) return null
          if (segment.points.length === 1) {
            const screen = toScreen(segment.points[0], maxRadius)
            return (
              <circle
                key={`hit-${segment.layerId}-${index}`}
                cx={screen.x}
                cy={screen.y}
                r={4.5}
                className="studio-preview__hit studio-preview__hit--point"
                onPointerDown={(event) => startMove(event, layer)}
              />
            )
          }
          return (
            <path
              key={`hit-${segment.layerId}-${index}`}
              d={toPath(segment.points, maxRadius)}
              className="studio-preview__hit"
              onPointerDown={(event) => startMove(event, layer)}
            />
          )
        })}

        {/* Transformationsrahmen des aktiven Layers (nur bei skalierbaren Formen). */}
        {activeLayer && box && center && (
          <g className="studio-preview__transform">
            <rect
              x={box.left}
              y={box.top}
              width={Math.max(1, box.right - box.left)}
              height={Math.max(1, box.bottom - box.top)}
              className="studio-preview__transform-box"
              onPointerDown={(event) => startMove(event, activeLayer)}
            >
              <title>Ziehen: Layer verschieben</title>
            </rect>

            {corners.map((corner) => (
              <g key={corner.key}>
                <circle
                  cx={corner.x}
                  cy={corner.y}
                  r={6.5}
                  className="studio-preview__handle-hit"
                  onPointerDown={(event) =>
                    startResize(event, activeLayer, corner.sx, corner.sy)
                  }
                />
                <circle
                  cx={corner.x}
                  cy={corner.y}
                  r={3.2}
                  className="studio-preview__handle"
                  onPointerDown={(event) =>
                    startResize(event, activeLayer, corner.sx, corner.sy)
                  }
                >
                  <title>Ziehen: Groesse aendern</title>
                </circle>
              </g>
            ))}

            <line
              x1={center.x}
              y1={box.top}
              x2={center.x}
              y2={rotateY}
              className="studio-preview__rotate-stem"
            />
            <circle
              cx={center.x}
              cy={rotateY}
              r={7.5}
              className="studio-preview__handle-hit studio-preview__handle-hit--rotate"
              onPointerDown={(event) => startRotate(event, activeLayer)}
            />
            <circle
              cx={center.x}
              cy={rotateY}
              r={4}
              className="studio-preview__rotate-handle"
              onPointerDown={(event) => startRotate(event, activeLayer)}
            >
              <title>Ziehen: Layer drehen (rastet in 45°-Schritten)</title>
            </circle>
          </g>
        )}

        {ball && <circle cx={ball.x} cy={ball.y} r={3.2} className={`sand-bed__ball${running ? ' sand-bed__ball--running' : ''}`} />}
      </svg>
      <div className="studio-preview__legend">
        {layers.map((layer) => (
          <span key={layer.id} className={layer.id === activeId ? 'is-active' : undefined}>
            {layer.name}
          </span>
        ))}
        {layers.length === 0 && <span>Noch kein Layer</span>}
      </div>
    </div>
  )
}
