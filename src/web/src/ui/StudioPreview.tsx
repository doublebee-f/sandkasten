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

import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { appendDrawPoint } from '../pattern/studio/freehand'
import { transformedPoints } from '../pattern/studio/pipeline'
import { shapeModels } from '../pattern/studio/registry'
import {
  layerLocalFromWorld,
  moveFromPointer,
  resizeFromPointer,
  rotatedBoxCorners,
  rotationFromPointer,
  scaleLayerByWheel,
} from '../pattern/studio/transform'
import type { RotatedBoxCorner, WorldBox } from '../pattern/studio/transform'
import type { MachineSettings, StudioLayer, StudioPoint, ToolpathSegment } from '../pattern/studio/types'
import { SandPreview } from './SandPreview'

/** Aenderungen, die eine Geste am aktiven Layer ausloest. */
export type LayerTransformPatch = Partial<
  Pick<StudioLayer, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'aspectRatio'>
>

interface StudioPreviewProps {
  segments: ToolpathSegment[]
  layers: StudioLayer[]
  activeId: string | null
  machine: MachineSettings
  onSelect: (id: string | null) => void
  onTransform: (id: string, patch: LayerTransformPatch) => void
  /** Freihandmodus: Ziehen schreibt Punkte statt den Layer zu verschieben. */
  drawMode?: boolean
  /** Neuer Punktzug aus der Vorschau (Tischkoordinaten in mm). */
  onDraw?: (points: StudioPoint[]) => void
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
      kind: 'draw'
      points: StudioPoint[]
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

/** Unrotiertes Rechteck um den Layer in Tischkoordinaten. */
function localWorldBox(layer: StudioLayer, machine: MachineSettings): WorldBox | null {
  // Die Form ohne Drehung vermessen. Der resultierende Rahmen wird danach
  // genau wie das Muster um den Layer-Mittelpunkt gedreht.
  const points = transformedPoints({ ...layer, rotation: 0 }, machine)
  if (points.length < 2) return null
  return {
    left: Math.min(...points.map((point) => point.x)),
    right: Math.max(...points.map((point) => point.x)),
    bottom: Math.min(...points.map((point) => point.y)),
    top: Math.max(...points.map((point) => point.y)),
  }
}

interface TransformFrame {
  /** Ecken in SVG-Koordinaten, inklusive Ziehrichtung im lokalen Layer-System. */
  corners: RotatedBoxCorner[]
  center: { x: number; y: number }
  stemFrom: { x: number; y: number }
  stemTo: { x: number; y: number }
  rotateHandle: { x: number; y: number }
}

/**
 * Transformationsrahmer des aktiven Layers.
 *
 * Quelle: original-source/myversion_generation/sandtable-studio/src/app.js
 *         (`renderTransformControls`) und
 *         original-source/sandify/src/features/preview/ShapePreview.js
 *         (Eckgriffe und Drehgriff). Angepasst: Der Rahmen ist jetzt ein
 *         gedrehtes Viereck statt eines immer groesser werdenden,
 *         achsenparallelen Rechtecks.
 */
function transformFrame(layer: StudioLayer, machine: MachineSettings): TransformFrame | null {
  const box = localWorldBox(layer, machine)
  if (!box) return null
  const maxRadius = machine.maxRadius
  const scale = maxRadius > 0 ? VIEW_RADIUS / maxRadius : 0
  const centerWorld = { x: Number(layer.x || 0), y: Number(layer.y || 0) }
  const corners = rotatedBoxCorners(box, centerWorld, layer.rotation).map((corner) => ({
    ...corner,
    ...toScreen(corner, maxRadius),
  }))
  const center = toScreen(centerWorld, maxRadius)

  // Der Drehgriff steht senkrecht ueber der lokalen Oberkante und wandert
  // mit dieser mit. Die y-Achse des Bildschirms zeigt nach unten.
  const halfHeight = ((box.top - box.bottom) / 2) * scale
  const radians = (Number(layer.rotation || 0) * Math.PI) / 180
  const north = { x: Math.sin(radians), y: -Math.cos(radians) }
  const stemFrom = { x: center.x + north.x * halfHeight, y: center.y + north.y * halfHeight }
  const rotateHandle = {
    x: center.x + north.x * (halfHeight + 10),
    y: center.y + north.y * (halfHeight + 10),
  }
  return { corners, center, stemFrom, stemTo: rotateHandle, rotateHandle }
}

export function StudioPreview({
  segments,
  layers,
  activeId,
  machine,
  onSelect,
  onTransform,
  drawMode = false,
  onDraw,
}: StudioPreviewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const gestureRef = useRef<Gesture | null>(null)
  // Live-Punkte der laufenden Zeichengeste; das Ergebnis geht erst bei
  // Pointer-Up an den Layer, ein Abbruch lässt den alten Zustand stehen.
  const [draft, setDraft] = useState<StudioPoint[]>([])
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

  /** Freihandzug beginnen - auch auf freiem Sand oder einem bestehenden Pfad. */
  function startDraw(event: ReactPointerEvent<SVGSVGElement>) {
    event.preventDefault()
    const point = clientToWorld(event)
    gestureRef.current = { kind: 'draw', pointerId: event.pointerId, points: [point] }
    setDraft([point])
    svgRef.current?.setPointerCapture(event.pointerId)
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

    if (gesture.kind === 'draw') {
      const next = appendDrawPoint(gesture.points, point)
      if (next !== gesture.points) {
        gesture.points = next
        setDraft(next)
      }
      return
    }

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
    if (gesture.kind === 'draw') {
      onDraw?.(gesture.points)
      setDraft([])
    }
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

  const frame =
    activeLayer && canResizeLayer(activeLayer) ? transformFrame(activeLayer, machine) : null

  return (
    <div className="studio-preview">
      {/* Derselbe Sand wie im grossen Bett; die SVG-Ebene liegt nur fuer die
          Bearbeitung darueber. */}
      <SandPreview />
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        role="img"
        aria-label="Vorschau des Musters auf dem Sandbett"
        onPointerDown={(event) => {
          // Im Zeichenmodus gilt jede Stelle der Vorschau als Startpunkt.
          if (drawMode) {
            startDraw(event)
            return
          }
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

        {/* Live-Linie der laufenden Zeichengeste. */}
        {drawMode && draft.length > 0 && (
          <path d={toPath(draft, maxRadius)} className="studio-preview__draw" />
        )}

        {/* Unsichtbare, breite Trefferflaechen: mit dem Finger leichter zu treffen.
            Im Zeichenmodus duerfen sie den Startpunkt nicht abfangen. */}
        {!drawMode && segments.map((segment, index) => {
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

        {/* Transformationsrahmen des aktiven Layers (nur bei skalierbaren
            Formen). Das Viereck dreht sich mit dem Muster; die Griffe bleiben
            an denselben Kanten. */}
        {!drawMode && activeLayer && frame && (
          <g className="studio-preview__transform">
            <polygon
              points={frame.corners.map((corner) => `${corner.x.toFixed(2)},${corner.y.toFixed(2)}`).join(' ')}
              className="studio-preview__transform-box"
              onPointerDown={(event) => startMove(event, activeLayer)}
            >
              <title>Ziehen: Layer verschieben</title>
            </polygon>

            {frame.corners.map((corner) => (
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
              x1={frame.stemFrom.x}
              y1={frame.stemFrom.y}
              x2={frame.stemTo.x}
              y2={frame.stemTo.y}
              className="studio-preview__rotate-stem"
            />
            <circle
              cx={frame.rotateHandle.x}
              cy={frame.rotateHandle.y}
              r={7.5}
              className="studio-preview__handle-hit studio-preview__handle-hit--rotate"
              onPointerDown={(event) => startRotate(event, activeLayer)}
            />
            <circle
              cx={frame.rotateHandle.x}
              cy={frame.rotateHandle.y}
              r={4}
              className="studio-preview__rotate-handle"
              onPointerDown={(event) => startRotate(event, activeLayer)}
            >
              <title>Ziehen: Layer drehen (rastet in 45°-Schritten)</title>
            </circle>
          </g>
        )}

      </svg>
    </div>
  )
}
