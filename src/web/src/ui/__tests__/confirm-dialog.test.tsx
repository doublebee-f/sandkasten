// Löschen läuft über einen eigenen Bestätigungsdialog statt window.confirm.

import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConfirmDialog } from '../ConfirmDialog'

describe('ConfirmDialog', () => {
  it('zeigt Titel, Text und beide Aktionen als Dialog', () => {
    const html = renderToString(
      <ConfirmDialog
        title="Muster löschen"
        description="Wirklich löschen?"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )

    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('Muster löschen')
    expect(html).toContain('Wirklich löschen?')
    expect(html).toContain('Abbrechen')
    expect(html).toContain('Löschen')
  })
})
