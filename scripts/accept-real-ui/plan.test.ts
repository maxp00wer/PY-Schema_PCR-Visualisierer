import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { Stand } from '@/model'
import { emptyStand } from '@/model/stand'
import { addExport } from '@/parser'
import { documentationHtmlFile, planViews, screenshotFile, screenshotsViewport, themesOf, type ViewId } from './plan'

const standOf = (name: string, bytes: Uint8Array) => {
  const result = addExport(emptyStand(), { name, bytes })
  if (result.status === 'rejected') throw new Error(result.reason)
  return result.stand
}

const fixture = (name: string) =>
  standOf(name, new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'fixtures', 'rpdasc00', name))))

/** A small export in the RPDASC00 print layout, from its schema and PCR lines. */
const exportOf = (...lines: string[]) =>
  standOf(
    'synthetic.txt',
    new TextEncoder().encode(
      ['05.12.2026   Schemen und Rechenregeln drucken                                   1', '-'.repeat(80), '', ...lines, ''].join(
        '\n',
      ),
    ),
  )

/** The planned view `id` of the Stand. */
const viewOf = (stand: Stand, id: ViewId) => planViews(stand).find((p) => p.view === id)

describe('planViews', () => {
  test('names the objects of the views for a Stand that has them all', () => {
    expect(planViews(fixture('diagram.fixed.txt'))).toEqual([
      { view: 'start' },
      { view: 'main-schema-expanded', schema: 'ZD00' },
      { view: 'schema-details', schema: 'ZD00' },
      { view: 'pcr-details', pcr: 'ZDP2' },
      { view: 'pcr-call-tree', pcr: 'ZDP2' },
      { view: 'diagnoses' },
      { view: 'pcr-esg-branches', pcr: 'ZDP2' },
      // diagram has no Lohnart in the index; its pick is tested with xref-search below.
      { view: 'wage-type-hits', skipped: 'keine Lohnart im Export' },
      { view: 'operation-pcrs', operation: 'ADDWT' },
      { view: 'called-from', kind: 'pcr', name: 'ZDP5', missing: false },
      { view: 'documentation-dialog', schema: 'ZD00' },
      { view: 'documentation-html', schema: 'ZD00' },
      { view: 'documentation-html-schema', schema: 'ZD00', kind: 'schema', object: 'ZD00' },
      { view: 'documentation-html-pcr', schema: 'ZD00', kind: 'pcr', object: 'ZDP2' },
      { view: 'search-hits', text: 'ADDWT' },
    ])
  })

  test('on a tie the PCR that comes first in the Stand wins', () => {
    const stand = fixture('pcr-calls.fixed.txt')
    expect(viewOf(stand, 'pcr-details')).toEqual({ view: 'pcr-details', pcr: 'ZP60' })
    expect(viewOf(stand, 'pcr-call-tree')).toEqual({ view: 'pcr-call-tree', pcr: 'ZP60' })
  })

  test('views the export does not have are skipped with a reason', () => {
    expect(planViews(fixture('single-schema.fixed.txt'))).toEqual([
      { view: 'start' },
      { view: 'main-schema-expanded', schema: 'ZT00' },
      { view: 'schema-details', schema: 'ZT00' },
      { view: 'pcr-details', skipped: 'keine PCR im Export' },
      { view: 'pcr-call-tree', skipped: 'keine PCR ruft eine PCR auf' },
      { view: 'diagnoses', skipped: 'keine Diagnosen' },
      { view: 'pcr-esg-branches', skipped: 'keine PCR mit mehreren ESG-Zweigen' },
      { view: 'wage-type-hits', skipped: 'keine Lohnart im Export' },
      { view: 'operation-pcrs', skipped: 'keine Operation im Export' },
      { view: 'called-from', skipped: 'kein Aufruf im Export' },
      { view: 'documentation-dialog', schema: 'ZT00' },
      { view: 'documentation-html', schema: 'ZT00' },
      { view: 'documentation-html-schema', schema: 'ZT00', kind: 'schema', object: 'ZT00' },
      { view: 'documentation-html-pcr', skipped: 'keine PCR in der Dokumentation des Hauptschemas' },
      { view: 'search-hits', skipped: 'keine Operation zum Suchen' },
    ])
  })

  test('the PCR with the most ESG branches gets its own view, even if it has fewer lines', () => {
    // pcr-tree: ZB01 has three ESG branches, ZB05 and ZB06 have more lines but only ESG `*`.
    const stand = fixture('pcr-tree.fixed.txt')
    expect(viewOf(stand, 'pcr-esg-branches')).toEqual({ view: 'pcr-esg-branches', pcr: 'ZB01' })
    expect(viewOf(stand, 'pcr-details')).toEqual({ view: 'pcr-details', pcr: 'ZB05' })
  })

  test('PCRs with a single ESG branch do not count', () => {
    const stand = exportOf(
      'ZTT0 001 PIT   ZT01 GEN                Nur ESG *',
      'ZT01*****          ADDWT *',
      'ZT01*****          ELIMI *',
    )
    expect(viewOf(stand, 'pcr-esg-branches')).toEqual({ view: 'pcr-esg-branches', skipped: 'keine PCR mit mehreren ESG-Zweigen' })
  })

  test('on equal ESG branches the PCR with the most lines wins, then the order of the Stand', () => {
    const stand = exportOf(
      'ZTT0 001 PIT   ZT01 GEN                Zwei Zweige, zwei Zeilen',
      'ZT011****          ADDWT *',
      '-'.repeat(80),
      'ZT012****          ADDWT *',
      'ZTT0 002 PIT   ZT02 GEN                Zwei Zweige, drei Zeilen',
      'ZT021****          ADDWT *',
      'ZT021****          ELIMI *',
      '-'.repeat(80),
      'ZT022****          ADDWT *',
      'ZTT0 003 PIT   ZT03 GEN                Zwei Zweige, drei Zeilen',
      'ZT031****          ADDWT *',
      '-'.repeat(80),
      'ZT032****          ADDWT *',
      'ZT032****          ELIMI *',
    )
    expect(viewOf(stand, 'pcr-esg-branches')).toEqual({ view: 'pcr-esg-branches', pcr: 'ZT02' })
  })


  test('the Lohnart with the most Fundstellen gets its own view', () => {
    // xref-search: 9051 has 51 Fundstellen, 9050 has 50, /101 only 7.
    expect(viewOf(fixture('xref-search.fixed.txt'), 'wage-type-hits')).toEqual({ view: 'wage-type-hits', wageType: '9051' })
  })

  test('on equal Fundstellen the Lohnart that comes first in the index wins', () => {
    const stand = exportOf(
      'ZTT0 001 PIT   ZT01 GEN                Gleichstand',
      'ZT01*****          ADDWT 7002',
      'ZT01*****          ADDWT 7001',
    )
    expect(viewOf(stand, 'wage-type-hits')).toEqual({ view: 'wage-type-hits', wageType: '7002' })
  })


  test('the Operation in the most PCRs gets its own view, even if another one has more lines', () => {
    // xref-search: ADDWT in 7 PCRs (17 lines), ADDCU in 2 PCRs with 51 lines.
    expect(viewOf(fixture('xref-search.fixed.txt'), 'operation-pcrs')).toEqual({ view: 'operation-pcrs', operation: 'ADDWT' })
    const stand = exportOf(
      'ZTT0 001 PIT   ZT01 GEN                ELIMI in drei Zeilen',
      'ZT01*****          ELIMI *',
      'ZT01*****          ELIMI *',
      'ZT01*****          ELIMI *',
      'ZTT0 002 PIT   ZT02 GEN                ADDWT in zwei PCRs',
      'ZT02*****          ADDWT *',
      'ZTT0 003 PIT   ZT03 GEN                ADDWT in zwei PCRs',
      'ZT03*****          ADDWT *',
    )
    expect(viewOf(stand, 'operation-pcrs')).toEqual({ view: 'operation-pcrs', operation: 'ADDWT' })
  })

  test('on equal PCRs the Operation with the most lines wins, then the order of the index', () => {
    const lines = exportOf(
      'ZTT0 001 PIT   ZT01 GEN                ELIMI eine Zeile, ADDWT zwei',
      'ZT01*****          ELIMI *   ADDWT *',
      'ZT01*****          ADDWT *',
    )
    expect(viewOf(lines, 'operation-pcrs')).toEqual({ view: 'operation-pcrs', operation: 'ADDWT' })
    const order = exportOf('ZTT0 001 PIT   ZT01 GEN                Gleichstand', 'ZT01*****          ELIMI *   ADDWT *')
    expect(viewOf(order, 'operation-pcrs')).toEqual({ view: 'operation-pcrs', operation: 'ELIMI' })
  })


  test('the object with the most direct call sites gets „Aufgerufen aus“, also a Fehlendes Objekt', () => {
    // xref-search: only ZX20 (a schema) is called twice.
    expect(viewOf(fixture('xref-search.fixed.txt'), 'called-from')).toEqual({ view: 'called-from', kind: 'schema', name: 'ZX20', missing: false })
    // pcr-calls: ZP69 is called twice and is in no export.
    expect(viewOf(fixture('pcr-calls.fixed.txt'), 'called-from')).toEqual({ view: 'called-from', kind: 'pcr', name: 'ZP69', missing: true })
  })

  test('on equal call sites the object that comes first in the index wins', () => {
    const stand = exportOf(
      'ZTT0 001 PIT   ZT02 GEN                ZT02 einmal',
      'ZTT0 002 PIT   ZT01 GEN                ZT01 zweimal',
      'ZTT0 003 PIT   ZT01 GEN                ZT01 zweimal',
      'ZTT0 004 PIT   ZT02 GEN                ZT02 zweimal',
    )
    expect(viewOf(stand, 'called-from')).toEqual({ view: 'called-from', kind: 'pcr', name: 'ZT02', missing: true })
  })

  test('on equal call sites of a schema and a PCR with the same name, the one called first wins', () => {
    const pcrCall = (seq: string) => `ZTT0 ${seq} PIT   ZT01 GEN                PCR ZT01`
    const schemaCall = (seq: string) => `ZTT0 ${seq} COPY  ZT01                    Schema ZT01`
    const pcrFirst = exportOf(pcrCall('001'), schemaCall('002'))
    expect(viewOf(pcrFirst, 'called-from')).toEqual({ view: 'called-from', kind: 'pcr', name: 'ZT01', missing: true })
    const schemaFirst = exportOf(schemaCall('001'), pcrCall('002'))
    expect(viewOf(schemaFirst, 'called-from')).toEqual({ view: 'called-from', kind: 'schema', name: 'ZT01', missing: true })
  })

  test('the HTML Dokumentation is shown at the schema and the PCR with the most lines among its own objects', () => {
    // xref-search: ZX00 (7 lines) and ZXM2 (27 lines) are the largest in the Dokumentation of ZX00.
    const stand = fixture('xref-search.fixed.txt')
    expect(viewOf(stand, 'documentation-html-schema')).toEqual({ view: 'documentation-html-schema', schema: 'ZX00', kind: 'schema', object: 'ZX00' })
    expect(viewOf(stand, 'documentation-html-pcr')).toEqual({ view: 'documentation-html-pcr', schema: 'ZX00', kind: 'pcr', object: 'ZXM2' })
    // ZTT9 is a second Hauptschema: its larger schema and PCR are not in the Dokumentation of ZTT0.
    const outside = exportOf(
      'ZTT0 001 PIT   ZT01 GEN                Erstes Hauptschema',
      'ZT01*****          ADDWT *',
      'ZTT9 001 PIT   ZT09 GEN                Zweites Hauptschema',
      'ZTT9 002 PIT   ZT09 GEN                Zweites Hauptschema',
      'ZT09*****          ADDWT *',
      'ZT09*****          ELIMI *',
    )
    expect(viewOf(outside, 'documentation-html-schema')).toEqual({ view: 'documentation-html-schema', schema: 'ZTT0', kind: 'schema', object: 'ZTT0' })
    expect(viewOf(outside, 'documentation-html-pcr')).toEqual({ view: 'documentation-html-pcr', schema: 'ZTT0', kind: 'pcr', object: 'ZT01' })
  })

  test('on equal lines in the HTML Dokumentation the object that comes first in the document wins', () => {
    // The Dokumentation lists the PCRs by name, the Stand in order of the export.
    const stand = exportOf(
      'ZTT0 001 PIT   ZT02 GEN                ZT02 zuerst im Export',
      'ZT02*****          ADDWT *',
      'ZTT0 002 PIT   ZT01 GEN                ZT01 zuerst im Dokument',
      'ZT01*****          ADDWT *',
    )
    expect(viewOf(stand, 'documentation-html-pcr')).toEqual({ view: 'documentation-html-pcr', schema: 'ZTT0', kind: 'pcr', object: 'ZT01' })
  })

  test('on equal lines of schemas in the HTML Dokumentation the one called first wins', () => {
    // The Dokumentation lists the schemas in order of their first call, the Stand in order of the export.
    const line = (schema: string, seq: string) => `${schema} ${seq} PIT   ZT01 GEN                Zeile`
    const stand = exportOf(
      ...['001', '002', '003'].map((seq) => line('ZT0A', seq)),
      'ZTT0 001 COPY  ZT0B                    ZT0B zuerst aufgerufen',
      'ZTT0 002 COPY  ZT0A                    ZT0A zuerst im Export',
      ...['001', '002', '003'].map((seq) => line('ZT0B', seq)),
    )
    expect(viewOf(stand, 'documentation-html-schema')).toEqual({
      view: 'documentation-html-schema',
      schema: 'ZTT0',
      kind: 'schema',
      object: 'ZT0B',
    })
  })

  test('without a Hauptschema the views of the Dokumentation are skipped with a reason', () => {
    // Two schemas calling each other: neither is a Hauptschema.
    const stand = exportOf('ZTT0 001 COPY  ZTT1                    Kreis', 'ZTT1 001 COPY  ZTT0                    Kreis')
    for (const view of ['documentation-html', 'documentation-html-schema', 'documentation-html-pcr'] as const)
      expect(viewOf(stand, view)).toEqual({ view, skipped: 'kein Hauptschema' })
  })

  test('the hit list is searched for the name the Operation view chose, as the last view', () => {
    const plan = planViews(fixture('xref-search.fixed.txt'))
    expect(plan.at(-1)).toEqual({ view: 'search-hits', text: 'ADDWT' })
    const order = exportOf('ZTT0 001 PIT   ZT01 GEN                Gleichstand', 'ZT01*****          ELIMI *   ADDWT *')
    expect(planViews(order).at(-1)).toEqual({ view: 'search-hits', text: 'ELIMI' })
  })
})

describe('screenshotFile', () => {
  test('names export, view, theme and width, safe for the file system', () => {
    expect(screenshotFile('Kunde D000 (Prod).txt', 'pcr-details', 'dark', 375)).toBe(
      'Kunde-D000-Prod__pcr-details__dunkel__375px.png',
    )
  })

  test('keeps the German view names in the file name', () => {
    expect(screenshotFile('D000.txt', 'main-schema-expanded', 'light', 1440)).toBe('D000__hauptschema-aufgeklappt__hell__1440px.png')
    expect(screenshotFile('D000.txt', 'pcr-call-tree', 'light', 1440)).toBe('D000__pcr-aufrufbaum__hell__1440px.png')
    expect(screenshotFile('D000.txt', 'pcr-esg-branches', 'dark', 375)).toBe('D000__pcr-esg-zweige__dunkel__375px.png')
    expect(screenshotFile('D000.txt', 'wage-type-hits', 'dark', 1440)).toBe('D000__lohnart-fundstellen__dunkel__1440px.png')
    expect(screenshotFile('D000.txt', 'operation-pcrs', 'light', 375)).toBe('D000__operation-pcrs__hell__375px.png')
    expect(screenshotFile('D000.txt', 'called-from', 'dark', 1440)).toBe('D000__aufgerufen-aus__dunkel__1440px.png')
    expect(screenshotFile('D000.txt', 'search-hits', 'dark', 375)).toBe('D000__suchtreffer__dunkel__375px.png')
    expect(screenshotFile('D000.txt', 'documentation-dialog', 'dark', 375)).toBe('D000__dokumentation-dialog__dunkel__375px.png')
    expect(screenshotFile('D000.txt', 'documentation-html', 'light', 1440)).toBe('D000__dokumentation-html__hell__1440px.png')
    expect(screenshotFile('D000.txt', 'documentation-html-schema', 'light', 375)).toBe(
      'D000__dokumentation-html-schema-meiste-zeilen__hell__375px.png',
    )
    expect(screenshotFile('D000.txt', 'documentation-html-pcr', 'light', 1440)).toBe(
      'D000__dokumentation-html-pcr-meiste-zeilen__hell__1440px.png',
    )
  })
})

describe('screenshotsViewport', () => {
  test('wide: every view as the viewport shows it', () => {
    for (const view of ['start', 'pcr-details', 'search-hits'] as const) expect(screenshotsViewport(view, 1440)).toBe(true)
  })

  test('narrow: the part the view is about, except start and the search, whose field over the header and hit list belong together', () => {
    expect(screenshotsViewport('start', 375)).toBe(true)
    expect(screenshotsViewport('search-hits', 375)).toBe(true)
    for (const view of ['pcr-details', 'operation-pcrs', 'called-from', 'wage-type-hits'] as const)
      expect(screenshotsViewport(view, 375)).toBe(false)
  })

  test('the Dokumentation as a person sees it: the dialog over the page, the HTML file at its start or scrolled to the section', () => {
    for (const width of [1440, 375])
      for (const view of ['documentation-dialog', 'documentation-html', 'documentation-html-schema', 'documentation-html-pcr'] as const)
        expect(screenshotsViewport(view, width)).toBe(true)
  })
})

describe('themesOf', () => {
  test('the HTML file of the Dokumentation is light only, every other view light and dark', () => {
    expect(themesOf('documentation-html')).toEqual(['light'])
    expect(themesOf('documentation-html-schema')).toEqual(['light'])
    expect(themesOf('documentation-html-pcr')).toEqual(['light'])
    expect(themesOf('documentation-dialog')).toEqual(['light', 'dark'])
    expect(themesOf('start')).toEqual(['light', 'dark'])
  })
})

describe('documentationHtmlFile', () => {
  test('names the HTML file of the Dokumentation after the export, one per export', () => {
    expect(documentationHtmlFile('D000.txt')).toBe('D000__dokumentation.html')
    expect(documentationHtmlFile('Kunde D000 (Prod).txt')).toBe('Kunde-D000-Prod__dokumentation.html')
  })
})
