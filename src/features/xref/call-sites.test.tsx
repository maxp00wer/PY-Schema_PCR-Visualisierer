import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { CallSitesSection } from './call-sites'
import { callSites } from './xref'

function stand() {
  const result = addExport(emptyStand(), fixture('xref-search.fixed.txt'))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

/** Visible text of the rendered section (tags stripped). */
const text = (html: string) => html.replace(/<[^>]*>/g, ' ')

describe('CallSitesSection: Abschnitt „Aufgerufen aus“', () => {
  // Through the UI, only PCR-line calls get marked and those are never deactivated; the section must still say both.
  it('names both meanings as text when a marked Aufrufstelle is deactivated', () => {
    const object = { kind: 'schema', name: 'ZX30' } as const
    const [site] = callSites(stand(), object).sites
    expect(site.deactivated).toBe(true)
    const html = renderToStaticMarkup(<CallSitesSection stand={stand()} object={object} marked={[site.source]} />)
    expect(text(html)).toContain('deaktiviert')
    expect(text(html)).toContain('im Diagramm')
  })
})
