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
      <PatternStudio client={client} status={null} onChanged={() => {}} onUploaded={() => {}} />,
    )

    // Kein Wizard mehr: Layerliste, Form-Editor, Export und Maschine stehen
    // gleichzeitig im HTML - kein „Weiter“ und keine Schrittanzeige.
    // React setzt beim Server-Rendering Kommentare zwischen Text und Zahl;
    // die werden fuer den Textvergleich entfernt.
    const text = html.replace(/<!--\s*-->/g, '')
    expect(text).not.toContain('Schritt 1 von 3')
    expect(html).toContain('studio-layer-list')
    expect(html).toContain('studio-workspace__column--export')
    expect(html).toContain('Wischer')
    expect(html).toContain('Griffe skalieren')
    expect(html).not.toContain('Weiter')
    expect(html).toContain('Hochladen &amp; starten')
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

  it('zeigt fuer Formen mit fester Tischgeometrie keinen Rahmen', () => {
    const layer = createLayer('wiper', 'Spirale')
    layer.shape = { wiperType: 'Spiral', wiperSize: 12.5, wiperAngleDeg: 15 }
    const html = render(layer)

    expect(html).not.toContain('studio-preview__transform-box')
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
