// Rauchtest fuer das Musterstudio: Die Oberflaeche muss ohne Browser-DOM
// rendern (Server-Render), damit ein Fehler in der Vorschau oder in den
// abgeleiteten Werten sofort auffaellt und nicht erst im Browser.

import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { TableClient } from '../../api/TableClient'
import { DEFAULT_MACHINE } from '../../pattern/studio/pipeline'
import { createLayer } from '../../pattern/studio/state'
import type { StudioLayer } from '../../pattern/studio/types'
import { PatternStudio } from '../PatternStudio'
import { StudioPreview } from '../StudioPreview'

describe('PatternStudio', () => {
  it('rendert mit dem Standardzustand', () => {
    const client = new TableClient('http://127.0.0.1:1')
    const html = renderToString(
      <PatternStudio client={client} onChanged={() => {}} onUploaded={() => {}} />,
    )

    // Drei-Schritt-Wizard: zuerst nur der Dateiname. Layer und Formen kommen
    // im zweiten Schritt, die Laufentscheidungen im dritten.
    // React setzt beim Server-Rendering Kommentare zwischen Text und Zahl;
    // die werden fuer den Textvergleich entfernt.
    const text = html.replace(/<!--\s*-->/g, '')
    expect(text).toContain('Schritt 1 von 3')
    expect(html).toContain('Dateiname')
    expect(html).toContain('Weiter')
    expect(html).not.toContain('studio-layer-list')
    expect(html).not.toContain('.thr speichern')
    expect(html).not.toContain('Hochladen &amp; starten')
  })
})

describe('StudioPreview', () => {
  const render = (layer: StudioLayer) =>
    renderToString(
      <StudioPreview
        segments={[]}
        layers={[layer]}
        activeId={layer.id}
        machine={DEFAULT_MACHINE}
        onSelect={() => {}}
        onTransform={() => {}}
      />,
    )

  it('zeigt fuer skalierbare Layer den Transformationsrahmen mit Griffen', () => {
    const layer = createLayer('polygon', 'Fünfeck')
    const html = render(layer)

    expect(html).toContain('studio-preview__transform-box')
    expect(html).toContain('studio-preview__handle')
    expect(html).toContain('studio-preview__rotate-handle')
    expect(html).toContain('Layer verschieben')
    expect(html).toContain('Layer drehen')
  })

  it('dreht den Transformationsrahmen mit dem Layer', () => {
    const base = createLayer('polygon', 'Viereck')
    const rotated: StudioLayer = { ...base, rotation: 45 }
    const points = (html: string) => html.match(/<polygon[^>]*points="([^"]+)"/)?.[1] ?? ''

    expect(points(render(base))).not.toBe(points(render(rotated)))
    expect(points(render(rotated))).toContain(',')
  })

  it('zeigt fuer Formen mit fester Tischgeometrie keinen Rahmen', () => {
    const layer = createLayer('wiper', 'Spirale')
    layer.shape = { wiperType: 'Spiral', wiperSize: 12.5, wiperAngleDeg: 15 }
    const html = render(layer)

    expect(html).not.toContain('studio-preview__transform-box')
  })

  it('blendet im Zeichenmodus die Bewegungsgriffe aus', () => {
    // Ein verschiebbarer Layer zeigt normalerweise Trefferflaechen und Rahmen.
    // Im Zeichenmodus muessen beide verschwinden, sonst fangen sie den Start
    // einer Freihandlinie ab.
    const layer = createLayer('polygon', 'Viereck')
    const segments = [
      {
        kind: 'layer' as const,
        layerId: layer.id,
        points: [{ x: -10, y: 5 }, { x: 20, y: 30 }],
      },
    ]
    const props = {
      segments,
      layers: [layer],
      activeId: layer.id,
      machine: DEFAULT_MACHINE,
      onSelect: () => {},
      onTransform: () => {},
    }
    const normal = renderToString(<StudioPreview {...props} />)
    const drawing = renderToString(<StudioPreview {...props} drawMode onDraw={() => {}} />)

    expect(normal).toContain('studio-preview__hit')
    expect(normal).toContain('studio-preview__transform-box')
    expect(drawing).toContain('Vorschau des Musters auf dem Sandbett')
    // Im Zeichenmodus darf keine Trefferflaeche den Startpunkt abfangen.
    expect(drawing).not.toContain('studio-preview__hit')
    expect(drawing).not.toContain('studio-preview__transform-box')
  })

  it('rendert die Text-Form ohne Fehler', () => {
    const layer = createLayer('text', 'Test')
    layer.shape = { text: 'Test', textSize: 60, textSpacing: 5 }
    expect(render(layer)).toContain('studio-preview')
  })

  it('rendert die neuen generativen Formen ohne Fehler', () => {
    const voronoi = createLayer('voronoi', 'Voronoi')
    voronoi.shape = { ...voronoi.shape, voronoiNumPoints: 20, seed: 3 }
    expect(render(voronoi)).toContain('studio-preview')

    const chladni = createLayer('chladni', 'Chladni')
    chladni.shape = { ...chladni.shape, chladniM: 2, chladniN: 3, chladniContours: 1 }
    expect(render(chladni)).toContain('studio-preview')

    const waves = createLayer('noiseWave', 'Rauschwellen')
    waves.shape = { ...waves.shape, numParticles: 2 }
    expect(render(waves)).toContain('studio-preview')
  })
})
