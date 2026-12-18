import { describe, expect, it } from 'vitest'
import { createDocumentation, type DocumentationFormat } from '@/features/documentation'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import {
  checkDocumentationBalance,
  closureCounts,
  documentationBalance,
  documentCounts,
  externalReferences,
} from './documentation-balance'
import { formatDocumentationBalance } from './format'

const load = (...names: string[]): Stand =>
  names.reduce((stand, name) => {
    const result = addExport(stand, fixture(name))
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    return result.stand
  }, emptyStand())

const doc = (stand: Stand, name: string, format: DocumentationFormat) =>
  createDocumentation(stand, { start: { kind: 'schema', name }, format }).content

const FORMATS: DocumentationFormat[] = ['markdown', 'html']

// documentation.fixed.txt, Startobjekt ZDO0: Schemen ZDO0 (12 Zeilen), ZDO1 (3), ZDN1 (2), ZDO2 (1, nur über den
// deaktivierten COPY); PCRs ZDN1, ZDPA, ZDPB, ZDPC mit je einem Fall; fehlt ZDO9; Diagnosen: fehlendes ZDO9 und das
// offene LPBEG.
const DOCUMENTATION = {
  schemen: 4,
  schemazeilen: 18,
  pcrs: 4,
  faelle: 4,
  nurDeaktiviert: 1,
  nichtEnthalten: 0,
  fehlend: 1,
  diagnosen: 2,
}

describe('documentCounts: what the Dokumentation contains, read from the file', () => {
  it.each(FORMATS)('counts Schemen, Schemazeilen, PCRs, Fälle and Hinweise in %s', (format) => {
    expect(documentCounts(doc(load('documentation.fixed.txt'), 'ZDO0', format), format)).toEqual(DOCUMENTATION)
  })
})

describe('closureCounts: Aufrufhülle counted independently of the Dokumentation', () => {
  it('follows all calls, deactivated ones too, and counts every object once', () => {
    expect(closureCounts(load('documentation.fixed.txt'), { kind: 'schema', name: 'ZDO0' })).toEqual({
      schemen: 4,
      schemazeilen: 18,
      pcrs: 4,
      faelle: 4,
      nichtEnthalten: 0,
      fehlend: 1,
      diagnosen: 2,
    })
  })

  it('counts „nicht enthalten“ for a Hauptschema only', () => {
    const stand = load('two-main-schemas.fixed.txt')
    // ZT30 → ZT31 (3 + 2 Zeilen); ZT40 lies outside.
    expect(closureCounts(stand, { kind: 'schema', name: 'ZT30' })).toMatchObject({ schemen: 2, schemazeilen: 5, nichtEnthalten: 1 })
    expect(closureCounts(stand, { kind: 'schema', name: 'ZT31' })).toMatchObject({ schemen: 1, schemazeilen: 2, nichtEnthalten: 0 })
  })
})

describe('documentationBalance: Dokumentation against the Aufrufhülle', () => {
  it.each(['documentation.fixed.txt', 'pcr-tree.fixed.txt', 'realistic.fixed.txt', 'xref-search.fixed.txt', 'two-main-schemas.fixed.txt'])(
    'finds no Abweichung for every Hauptschema of %s',
    (name) => {
      const stand = load(name)
      for (const main of stand.mainSchemas) {
        const balance = documentationBalance(stand, { kind: 'schema', name: main })
        expect(balance.formats.map((f) => f.format)).toEqual(['markdown', 'html'])
        expect(checkDocumentationBalance(balance, name)).toEqual([])
      }
    },
  )

  it('counts the Fälle of the PCR-Fallbäume, not their ESG and Lohnart groups', () => {
    const stand = load('pcr-tree.fixed.txt')
    const balance = documentationBalance(stand, { kind: 'schema', name: stand.mainSchemas[0] })
    for (const { counts } of balance.formats) expect(counts.faelle).toBe(balance.closure.faelle)
    expect(balance.closure.faelle).toBeGreaterThan(20)
  })

  const balanceOf = () => documentationBalance(load('documentation.fixed.txt'), { kind: 'schema', name: 'ZDO0' })

  it('names export, Startobjekt, format, key, Dokument and Aufrufhülle for a count that differs', () => {
    const balance = balanceOf()
    const [markdown, html] = balance.formats
    const tampered = { ...markdown, counts: { ...markdown.counts, schemazeilen: 17, faelle: 5 } }
    expect(checkDocumentationBalance({ ...balance, formats: [tampered, html] }, 'X.txt')).toEqual([
      'X.txt, Startobjekt ZDO0, Markdown: schemazeilen Dokument 17, Aufrufhülle 18',
      'X.txt, Startobjekt ZDO0, Markdown: faelle Dokument 5, Aufrufhülle 4',
      'X.txt, Startobjekt ZDO0: schemazeilen Markdown 17, HTML 18',
      'X.txt, Startobjekt ZDO0: faelle Markdown 5, HTML 4',
    ])
  })

  it('fails for a slow generation, differing bytes, external references and formats that disagree', () => {
    const balance = balanceOf()
    const [markdown, html] = balance.formats
    const failures = checkDocumentationBalance(
      {
        ...balance,
        formats: [
          { ...markdown, ms: 1_200, identical: false, counts: { ...markdown.counts, nurDeaktiviert: 0 } },
          { ...html, external: ['href="https://example.com"'] },
        ],
      },
      'X.txt',
    )
    expect(failures).toEqual([
      'X.txt, Startobjekt ZDO0, Markdown: Erzeugung 1200 ms (über 1 s)',
      'X.txt, Startobjekt ZDO0, Markdown: zweimal erzeugt, nicht byte-gleich',
      'X.txt, Startobjekt ZDO0: nurDeaktiviert Markdown 0, HTML 1',
      'X.txt, Startobjekt ZDO0, HTML: externer Verweis href="https://example.com"',
    ])
  })

  it('reports both formats as byte-identical, without external references and fast', () => {
    const balance = balanceOf()
    for (const f of balance.formats) {
      expect(f.identical).toBe(true)
      expect(f.external).toEqual([])
      expect(f.ms).toBeLessThan(1_000)
    }
  })
})

describe('externalReferences: Verweise out of the HTML file', () => {
  const page = (head: string, body: string) => `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`

  it('accepts Sprungmarken and embedded data, and ignores addresses in the text', () => {
    const html = page(
      `<style>@font-face { src: url(data:font/woff2;base64,AAAA) format('woff2'); }</style>`,
      `<a href="#pcr-ZB01">ZB01</a><p>Siehe https://example.com und url(https://example.com) &lt;img src="x.png"&gt;</p>`,
    )
    expect(externalReferences(html)).toEqual([])
  })

  it('finds references in attributes and in CSS', () => {
    const html = page(
      `<link rel="stylesheet" href="https://cdn.example.com/a.css"><style>body { background: url('bg.png'); } @import "x.css";</style>`,
      `<img src="bild.png"><a href='http://example.com'>x</a><div style="background-image: url(https://e.com/x.png)"></div><form action=/senden></form>`,
    )
    expect(externalReferences(html)).toEqual([
      'href="https://cdn.example.com/a.css"',
      'url(\'bg.png\')',
      '@import "x.css"',
      'src="bild.png"',
      'href="http://example.com"',
      'url(https://e.com/x.png)',
      'action="/senden"',
    ])
  })

  it('finds the elements that load something or run a script', () => {
    expect(externalReferences(page('<script>alert(1)</script>', '<iframe></iframe>'))).toEqual(['<script>', '<iframe>'])
  })
})

describe('formatDocumentationBalance', () => {
  it('shows the Aufrufhülle and per format time, size, Byte-Gleichheit and the counts of the Dokument', () => {
    const balance = documentationBalance(load('documentation.fixed.txt'), { kind: 'schema', name: 'ZDO0' })
    const lines = formatDocumentationBalance({
      ...balance,
      formats: [
        { ...balance.formats[0], ms: 12, bytes: 4_096 },
        { ...balance.formats[1], ms: 1_234, bytes: 2_048_000, identical: false },
      ],
    })
    expect(lines).toEqual([
      '  Aufrufhülle: 4 Schemen, 18 Schemazeilen, 4 PCRs, 4 Fälle; nicht enthalten 0, fehlend 1, Diagnosen 2',
      '  Markdown: 12 ms, 4 KB, byte-gleich; Dokument 4 / 18 / 4 / 4; nur deaktiviert 1, nicht enthalten 0, fehlend 1, Diagnosen 2',
      '  HTML: 1.234 ms, 2.000 KB, NICHT byte-gleich; Dokument 4 / 18 / 4 / 4; nur deaktiviert 1, nicht enthalten 0, fehlend 1, Diagnosen 2',
    ])
  })
})
