import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, onlyViaDeactivated, type ExportFile } from '@/parser'
import { EXAMPLE_EXPORTS } from '@/features/example/example'
import { fixture } from '@/test/fixture'
import { createDocumentation, documentationCounts, type EmbeddedFont, type StartObject } from './documentation'
import { renderMarkdown } from './markdown'
import { anchorOf, type DocumentStructure } from './structure'

function standOf(...files: ExportFile[]): Stand {
  let stand = emptyStand()
  for (const file of files) {
    const result = addExport(stand, file)
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    stand = result.stand
  }
  return stand
}

const markdown = (stand: Stand, start: StartObject) => createDocumentation(stand, { start, format: 'markdown' })
const zdo0 = () => markdown(standOf(fixture('documentation.fixed.txt')), { kind: 'schema', name: 'ZDO0' })

/** Explicit Sprungmarken (targets) in document order. */
const targets = (content: string) => [...content.matchAll(/<a id="([^"]+)"><\/a>/g)].map((m) => m[1])

describe('Aufrufhülle', () => {
  it('has a section for every called object once, also via a deactivated call, and none for a missing object', () => {
    const anchors = targets(zdo0().content)
    expect(anchors).toEqual([
      'schema-ZDO0',
      'schema-ZDO1',
      'schema-ZDN1',
      'schema-ZDO2',
      'pcr-ZDN1',
      'pcr-ZDPA',
      'pcr-ZDPB',
      'pcr-ZDPC',
      'hinweise',
    ])
  })
})

/** A small export in the RPDASC00 print layout, from its schema and PCR lines. */
const exportOf = (...lines: string[]): ExportFile => ({
  name: 'synthetic.txt',
  bytes: new TextEncoder().encode(
    ['05.12.2026   Schemen und Rechenregeln drucken                                   1', '-'.repeat(80), '', ...lines, ''].join('\n'),
  ),
})

/** Link targets (`](#…)`) in document order. */
const links = (content: string) => [...content.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1])

/** Markdown lines of the section with the anchor `anchor` (up to the next section). */
const section = (content: string, anchor: string) => {
  const start = content.indexOf(`<a id="${anchor}"></a>`)
  if (start < 0) throw new Error(`no section ${anchor}`)
  const end = content.indexOf('<a id="', start + 1)
  return content.slice(start, end < 0 ? undefined : end).split('\n')
}

/** Table rows of a section, keyed by Zeilennummer. */
const rows = (content: string, anchor: string) =>
  section(content, anchor)
    .filter((line) => /^\| \d{3} \|/.test(line))
    .map((line) => line.slice(2, -2).split(' | '))

const INDENT = ' '.repeat(4)

describe('Reihenfolge und Inhaltsverzeichnis', () => {
  it('lists the sections in order in the Inhaltsverzeichnis, and every Sprungmarke has exactly one target', () => {
    const { content } = zdo0()
    const toc = content.slice(content.indexOf('## Inhalt'), content.indexOf('<a id='))
    expect(links(toc)).toEqual(targets(content))
    const anchors = targets(content)
    expect(new Set(anchors).size).toBe(anchors.length)
    for (const target of links(content)) expect(anchors.filter((a) => a === target)).toHaveLength(1)
  })

  it('sorts the PCRs by name, not in call order', () => {
    // ZDPB is called before ZDPA, and the PCR ZDN1 before both.
    const anchors = targets(zdo0().content).filter((a) => a.startsWith('pcr-'))
    expect(anchors).toEqual(['pcr-ZDN1', 'pcr-ZDPA', 'pcr-ZDPB', 'pcr-ZDPC'])
  })

  it('starts with the Startobjekt also for a sub-schema, and leaves out what only its callers call', () => {
    const doc = markdown(standOf(fixture('documentation.fixed.txt')), { kind: 'schema', name: 'ZDO1' })
    expect(targets(doc.content)).toEqual(['schema-ZDO1', 'schema-ZDN1', 'pcr-ZDN1', 'pcr-ZDPA', 'pcr-ZDPB', 'hinweise'])
  })

  it('keeps Sprungmarken of names with special characters unique and valid', () => {
    const stand = standOf(
      exportOf(
        'ZSC1 001 PIT   >ABH GEN                Sonderzeichen im Namen',
        '>ABH*****          ADDWT*',
        'ZSC1 002 PIT   _ABH GEN',
        '_ABH*****          ADDWT*',
      ),
    )
    const anchors = targets(markdown(stand, { kind: 'schema', name: 'ZSC1' }).content)
    expect(anchors).toHaveLength(4)
    expect(new Set(anchors).size).toBe(4)
    for (const anchor of anchors) expect(anchor).toMatch(/^[A-Za-z0-9_-]+$/)
  })
})

describe('Kopf', () => {
  it('names the Startobjekt, the exports with Druckdatum and the Anzahlen', () => {
    const lines = zdo0().content.split('\n')
    expect(lines[0]).toBe('# Dokumentation ZDO0')
    expect(lines).toContain('- Startobjekt: [Schema ZDO0](#schema-ZDO0)')
    expect(lines).toContain('- Exporte: documentation.fixed.txt, Druckdatum 05.12.2026')
    expect(lines).toContain('- Enthalten: 4 Schemen, 4 PCRs')
    expect(lines).toContain('- Hinweise zum Stand: [1 fehlendes Objekt, 2 Diagnosen](#hinweise)')
  })

  it('lists several exports in load order', () => {
    const stand = standOf(fixture('documentation.fixed.txt'), fixture('subschema-nesting.fixed.txt'))
    const lines = markdown(stand, { kind: 'schema', name: 'ZDO0' }).content.split('\n')
    const at = lines.indexOf('- Exporte:')
    expect(lines.slice(at + 1, at + 3)).toEqual([
      '  - documentation.fixed.txt, Druckdatum 05.12.2026',
      '  - subschema-nesting.fixed.txt, Druckdatum 01.12.2026',
    ])
  })

  it('returns the Anzahlen with the file', () => {
    expect(zdo0().counts).toEqual({
      schemas: 4,
      pcrs: 4,
      missing: 1,
      onlyViaDeactivated: 1,
      notes: { notContained: 0, diagnoses: 2 },
    })
  })
})

describe('Abschnittskopf', () => {
  it('shows name, Art, Kurztext, Fundstelle and „Hauptschema“', () => {
    const { content } = zdo0()
    expect(section(content, 'schema-ZDO0')).toEqual(
      expect.arrayContaining([
        '## Schema ZDO0',
        '- Art: Schema, Hauptschema',
        '- Kurztext: Hauptschema der Dokumentation',
        '- Fundstelle: documentation.fixed.txt, Zeile 4',
      ]),
    )
    expect(section(content, 'schema-ZDO1')).toContain('- Art: Schema')
    expect(section(content, 'pcr-ZDPA')).toEqual(
      expect.arrayContaining(['## PCR ZDPA', '- Art: PCR', '- Fundstelle: documentation.fixed.txt, Zeile 13']),
    )
  })
})

describe('„Aufgerufen aus“', () => {
  it('lists the direct Aufrufstellen as Sprungmarken, a deactivated one marked', () => {
    const { content } = zdo0()
    expect(section(content, 'schema-ZDO1')).toEqual(
      expect.arrayContaining(['- Aufgerufen aus:', '  - [ZDO0, Zeile 002](#schema-ZDO0)', '  - [ZDO0, Zeile 005](#schema-ZDO0)']),
    )
    expect(section(content, 'schema-ZDO2')).toContain('  - [ZDO0, Zeile 007](#schema-ZDO0) (deaktiviert)')
    expect(section(content, 'pcr-ZDPB')).toContain('  - [ZDN1](#pcr-ZDN1)')
    expect(section(content, 'schema-ZDO0')).toContain('- Aufgerufen aus: keine Aufrufstelle')
  })

  it('names an Aufrufstelle from an object that is not contained without a Sprungmarke', () => {
    const { content } = markdown(standOf(fixture('documentation.fixed.txt')), { kind: 'schema', name: 'ZDO1' })
    expect(section(content, 'schema-ZDO1')).toEqual(expect.arrayContaining(['  - ZDO0, Zeile 002', '  - ZDO0, Zeile 005']))
  })
})

describe('Schema-Tabelle', () => {
  it('has every Schemazeile in order, with Klammern indented, the open Klammer and the deactivated line marked', () => {
    const table = rows(zdo0().content, 'schema-ZDO0')
    expect(table.map((row) => [row[0], row[1], row[7]])).toEqual([
      ['001', 'COM', ''],
      ['002', 'COPY', ''],
      ['003', 'BLOCK', ''],
      ['004', `${INDENT}IF`, ''],
      ['005', `${INDENT}${INDENT}COPY`, ''],
      ['006', `${INDENT}ELSE`, ''],
      ['007', `${INDENT}${INDENT}COPY`, 'deaktiviert'],
      ['008', `${INDENT}ENDIF`, ''],
      ['009', 'BLOCK', ''],
      ['010', 'COPY', ''],
      ['011', 'LPBEG', 'Klammer nicht geschlossen'],
      ['012', `${INDENT}PRINT`, ''],
    ])
  })

  it('shows Par1–Par4 and Text, and links a calling line to the called schema or PCR', () => {
    const table = rows(zdo0().content, 'schema-ZDO0')
    expect(table[1]).toEqual(['002', 'COPY', '[ZDO1](#schema-ZDO1)', '', '', '', 'Erster Aufruf', ''])
    expect(table[3].slice(2, 3)).toEqual(['[ZDPC](#pcr-ZDPC)'])
    expect(table[6].slice(2, 3)).toEqual(['[ZDO2](#schema-ZDO2)'])
    expect(table[11]).toEqual(['012', `${INDENT}PRINT`, 'NP', 'IT', '', '', '', ''])
    // Same name, different Art: the PIT line leads to the PCR, the COPY line to the schema.
    const zdo1 = rows(zdo0().content, 'schema-ZDO1')
    expect(zdo1[1][2]).toBe('[ZDN1](#pcr-ZDN1)')
    expect(zdo1[2][2]).toBe('[ZDN1](#schema-ZDN1)')
  })

  it('names a call to a missing schema „fehlt im Stand“, without a Sprungmarke and without a section of its own', () => {
    const { content } = zdo0()
    expect(rows(content, 'schema-ZDO0')[9][2]).toBe('ZDO9 (fehlt im Stand)')
    expect(content).not.toContain('#schema-ZDO9')
    expect(content).not.toContain('<a id="schema-ZDO9">')
  })

  it('names a `PCY` call to a missing PCR „fehlt im Stand“, without a Sprungmarke and without a section of its own', () => {
    const { content } = markdown(standOf(fixture('pcr-tree.fixed.txt')), { kind: 'pcr', name: 'ZB02' })
    expect(caseTree(content, 'pcr-ZB04').join('\n')).toContain('PCY ZB99 (fehlt im Stand)')
    expect(content).not.toContain('#pcr-ZB99')
    expect(content).not.toContain('<a id="pcr-ZB99">')
  })

  it('marks a Klammer end without start as not closed', () => {
    const table = rows(markdown(standOf(fixture('brackets.fixed.txt')), { kind: 'schema', name: 'ZT51' }).content, 'schema-ZT51')
    expect(table.map((row) => [row[0], row[1], row[7]])).toEqual([
      ['001', 'COM', ''],
      ['002', 'BLOCK', 'Klammer nicht geschlossen'],
      ['003', `${INDENT}WPBP`, ''],
      ['004', `${INDENT}ENDIF`, 'Klammer nicht geschlossen'],
    ])
  })
})

describe('Maskierung und Wiederholbarkeit', () => {
  const special = () =>
    standOf(
      exportOf(
        'ZSC2 001 COM                           a|b <script>x</script> & *s* _u_ `c`',
        'ZSC2 002 COM                           [l](#x) ~d~ # h \\ e',
      ),
    )

  it('masks special characters so they show literally and the table does not break', () => {
    const { content } = markdown(special(), { kind: 'schema', name: 'ZSC2' })
    const table = rows(content, 'schema-ZSC2')
    expect(table[0]).toHaveLength(8)
    expect(table[0][6]).toBe('a\\|b &lt;script&gt;x&lt;/script&gt; &amp; \\*s\\* \\_u\\_ \\`c\\`')
    expect(table[1][6]).toBe('\\[l\\](\\#x) \\~d\\~ \\# h \\\\ e')
    expect(content).not.toContain('<script>')
    expect(section(content, 'schema-ZSC2')).toContain('- Kurztext: a\\|b &lt;script&gt;x&lt;/script&gt; &amp; \\*s\\* \\_u\\_ \\`c\\`')
  })

  it('gives the same text when generated twice', () => {
    const stand = standOf(fixture('documentation.fixed.txt'))
    const start: StartObject = { kind: 'schema', name: 'ZDO0' }
    expect(markdown(stand, start).content).toBe(markdown(standOf(fixture('documentation.fixed.txt')), start).content)
  })
})

describe('Dateiname und Anzahlen', () => {
  it('is `<Startobjekt>-dokumentation.md`, with characters not allowed in file names replaced', () => {
    expect(zdo0().fileName).toBe('ZDO0-dokumentation.md')
    const stand = standOf(exportOf('Z/:1 001 COM                           Sonderzeichen'))
    expect(markdown(stand, { kind: 'schema', name: 'Z/:1' }).fileName).toBe('Z__1-dokumentation.md')
  })

  it('gives the dialog the same Anzahlen as the file, Fehlende Objekte of the whole Stand as in the Kopf', () => {
    const stand = standOf(fixture('documentation.fixed.txt'))
    const doc = markdown(stand, { kind: 'schema', name: 'ZDO1' })
    expect(documentationCounts(stand, { kind: 'schema', name: 'ZDO1' })).toEqual(doc.counts)
    // ZDO1 calls no Fehlendes Objekt, but the Stand has one (ZDO9); dialog and Kopf both name it.
    expect(doc.content.split('\n')).toContain('- Hinweise zum Stand: [1 fehlendes Objekt, 2 Diagnosen](#hinweise)')
    expect(documentationCounts(stand, { kind: 'schema', name: 'ZDO1' })).toEqual({
      schemas: 2,
      pcrs: 3,
      missing: 1,
      onlyViaDeactivated: 0,
      notes: { notContained: 0, diagnoses: 2 },
    })
  })
})

/** The Fall-Baum of a PCR section: its lines after „Aufgerufen aus“, without blank lines. */
const caseTree = (content: string, anchor: string) => {
  const lines = section(content, anchor)
  const at = lines.findIndex((line) => line.startsWith('- Aufgerufen aus'))
  return lines.slice(lines.indexOf('', at)).filter((line) => line !== '')
}

describe('PCR-Fallbaum', () => {
  const tree = () => markdown(standOf(fixture('pcr-tree.fixed.txt')), { kind: 'schema', name: 'ZTB0' }).content

  it('shows the ESG level when needed, `****` as „alle übrigen“ and „sonst“ last, as nested lists', () => {
    expect(caseTree(tree(), 'pcr-ZB01')).toEqual([
      '- ESG \\* (für alle Lohnarten)',
      '  - ADDWT \\*',
      '- ESG 1',
      '  - Lohnart /101',
      '    - ADDWT /201',
      '  - Lohnart 1000',
      '    - AMT ?0',
      '      - = &lt;: ADDWT 1001',
      '      - \\* sonst: ELIMI \\*',
      '  - Lohnart \\*\\*\\*\\* (alle übrigen)',
      '    - ELIMI \\* · ADDWT \\*',
      '- ESG 2 (für alle Lohnarten)',
      '  - PCY [ZB02](#pcr-ZB02)',
    ])
    // No Rohzeilen.
    expect(tree()).not.toContain('ZB0111000')
  })

  it('hides the ESG and wage-type levels when not needed, with Unterfälle, a comment-only and an empty case', () => {
    expect(caseTree(tree(), 'pcr-ZB05')).toEqual([
      'gilt für alle ESG, für alle Lohnarten',
      '- VWTCL 71',
      '  - = 1: ADDWT \\* · ELIMI \\* · RESET RA · AMT \\*TSSOLL · AMT ?0',
      '    - = =: *DIVISION DURCH NULL*',
      '    - \\* sonst: PPPAR E',
      '      - = E: AMT /TSDIVI · ADDWT /267',
      '      - \\* sonst: PPPAR A',
      '        - = A: AMT /TSDIVI · ADDWT /266',
      '        - \\* sonst: ADDWT /265',
      '  - = 2: keine Operation',
    ])
  })

  it('shows comments, an unknown operation with its raw text and a Selbstaufruf as Sprungmarke on the PCR itself', () => {
    const content = tree()
    const lines = caseTree(content, 'pcr-ZB06')
    expect(lines).toContain('  - = /108: ?QQQ12 · GCY [ZB06](#pcr-ZB06)')
    expect(lines).toContain(
      '  - = X\\*: ADDWT \\* · ELIMI \\* · RESET RA · ADDWT /101 · ADDWT /102 · ADDWT /103 *Erste Zeile* *Zweite Folgezeile*',
    )
    expect(targets(content).filter((a) => a === 'pcr-ZB06')).toHaveLength(1)
  })

  it('shows a Fall ohne Elternfall with its full variable key where the PCR-Ansicht shows it', () => {
    expect(caseTree(tree(), 'pcr-ZB07')).toEqual([
      'gilt für alle ESG',
      '- Lohnart /401',
      '  - = 1: ADDWT /402',
      '- Lohnart \\*\\*\\*\\* (alle übrigen)',
      '  - VWTCL 09',
      '    - = 1: AMT ?0',
      '      - = 1 = &lt;: ADDWT /301',
    ])
  })
})

describe('PCR als Startobjekt', () => {
  it('contains the PCR and the PCRs it calls, no schemas', () => {
    const doc = markdown(standOf(fixture('pcr-tree.fixed.txt')), { kind: 'pcr', name: 'ZB02' })
    expect(targets(doc.content)).toEqual(['pcr-ZB02', 'pcr-ZB03', 'pcr-ZB04', 'hinweise'])
    expect(doc.fileName).toBe('ZB02-dokumentation.md')
    expect(doc.content.split('\n')).toContain('- Startobjekt: [PCR ZB02](#pcr-ZB02)')
    expect(doc.counts).toEqual({
      schemas: 0,
      pcrs: 3,
      missing: 1,
      onlyViaDeactivated: 0,
      notes: { notContained: 0, diagnoses: 4 },
    })
  })
})

describe('HTML', () => {
  const html = (stand: Stand, start: StartObject, fonts?: readonly EmbeddedFont[]) =>
    createDocumentation(stand, { start, format: 'html', fonts })
  const documentationStand = () => standOf(fixture('documentation.fixed.txt'))
  /** Section targets (`<section id>`) in document order. */
  const ids = (content: string) => [...content.matchAll(/<section id="([^"]+)"/g)].map((m) => m[1])
  /** Section headings, as text. */
  const headings = (content: string) => [...content.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1])
  const hrefs = (content: string) => [...content.matchAll(/href="([^"]*)"/g)].map((m) => m[1])

  it('has the same sections in the same order as the Markdown file, and every Sprungmarke has exactly one target', () => {
    const stand = documentationStand()
    for (const start of [
      { kind: 'schema', name: 'ZDO0' },
      { kind: 'pcr', name: 'ZDN1' },
    ] as const) {
      const md = markdown(stand, start).content
      const { content } = html(stand, start)
      expect(ids(content)).toEqual(targets(md))
      expect(headings(content)).toEqual(md.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3)))
      const anchors = [...content.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
      expect(new Set(anchors).size).toBe(anchors.length)
      expect(hrefs(content).length).toBeGreaterThan(0)
      for (const href of hrefs(content)) expect(anchors.filter((a) => `#${a}` === href)).toHaveLength(1)
    }
  })
  it('masks special characters from the export so they show literally, with no script and no reference out of the file', () => {
    const stand = standOf(
      exportOf(
        'ZSC2 001 COM                           a|b <script>x</script> & *s* _u_ `c`',
        'ZSC2 002 COM                           "q" \'a\' <img src=x onerror=y> url(http://x)',
      ),
    )
    const fonts = [{ family: 'Inter', weight: 400, dataUrl: 'data:font/woff2;base64,AAEC' }]
    const { content } = html(stand, { kind: 'schema', name: 'ZSC2' }, fonts)
    expect(content).toContain('<td class="text">a|b &lt;script&gt;x&lt;/script&gt; &amp; *s* _u_ `c`</td>')
    expect(content).toContain('&quot;q&quot; &#39;a&#39; &lt;img src=x onerror=y&gt; url(http://x)</td>')
    expect(content).toContain('<li><span class="label">Kurztext:</span> a|b &lt;script&gt;x&lt;/script&gt;')
    expect(content).not.toMatch(/<script/i)
    expect(content).not.toMatch(/<(img|link|iframe|object|embed)\b/i)
    const tags = [...content.matchAll(/<[a-z][^>]*>/gi)].map((m) => m[0])
    expect(tags.filter((tag) => /\son\w+=/i.test(tag))).toEqual([])
    // References: attributes only to Sprungmarken, CSS `url(...)` only to embedded data.
    const refs = [...content.matchAll(/\s(?:href|src|srcset|action|data)="([^"]*)"/g)].map((m) => m[1])
    for (const ref of refs) expect(ref).toMatch(/^#/)
    const css = content.slice(content.indexOf('<style>'), content.indexOf('</style>'))
    expect([...css.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1])).toEqual(['data:font/woff2;base64,AAEC'])
    expect(css).not.toContain('@import')
  })

  it('embeds the handed-in fonts and leaves out a font that is not embedded data', () => {
    const fonts = [
      { family: 'Inter', weight: 600, dataUrl: 'data:font/woff2;base64,AAEC' },
      { family: 'JetBrains Mono', weight: 400, dataUrl: 'https://example.com/font.woff2' },
    ]
    const { content } = html(documentationStand(), { kind: 'schema', name: 'ZDO1' }, fonts)
    expect(content).toContain("@font-face { font-family: 'Inter'; font-style: normal; font-weight: 600;")
    expect(content).not.toContain('example.com')
    expect(content).not.toContain("font-family: 'JetBrains Mono'; font-style")
  })

  it('indents Klammern and marks lines as in Markdown, with a Fall-Baum as nested lists', () => {
    const { content } = html(documentationStand(), { kind: 'schema', name: 'ZDO0' })
    const md = markdown(documentationStand(), { kind: 'schema', name: 'ZDO0' }).content
    const htmlRows = [...content.matchAll(/<tr[^>]*><td class="code">(\d{3})<\/td><td class="code fn">([^<]*)<\/td>.*?<td class="note">([^<]*)<\/td><\/tr>/g)]
    const mdRows = rows(md, 'schema-ZDO0').concat(rows(md, 'schema-ZDO1'), rows(md, 'schema-ZDN1'), rows(md, 'schema-ZDO2'))
    expect(htmlRows.map((m) => [m[1], m[2], m[3]])).toEqual(mdRows.map((r) => [r[0], r[1], r[7]]))
    expect(htmlRows.some((m) => m[2].startsWith(INDENT))).toBe(true)
    expect(content).toMatch(/<tr class="deactivated">/)
    expect(content).toMatch(/<ul class="tree"><li>/)
  })

  it('gives the same text when generated twice', () => {
    const fonts = [{ family: 'Inter', weight: 400, dataUrl: 'data:font/woff2;base64,AAEC' }]
    const start: StartObject = { kind: 'schema', name: 'ZDO0' }
    expect(html(documentationStand(), start, fonts).content).toBe(html(documentationStand(), start, fonts).content)
  })

  it('is `<Startobjekt>-dokumentation.html` and a complete document', () => {
    const doc = html(documentationStand(), { kind: 'schema', name: 'ZDO0' })
    expect(doc.fileName).toBe('ZDO0-dokumentation.html')
    expect(doc.content).toMatch(/^<!DOCTYPE html>\n<html lang="de">/)
    expect(doc.content).toContain('<title>Dokumentation ZDO0</title>')
    expect(doc.content).toMatch(/<\/html>\n$/)
  })

  it('has a print layout (table head repeated, rows kept, nothing cut off) and scrolls wide tables in a narrow window', () => {
    const { content } = html(documentationStand(), { kind: 'schema', name: 'ZDO0' })
    const print = content.slice(content.indexOf('@media print'))
    expect(print).toContain('thead { display: table-header-group; }')
    expect(print).toContain('tr { break-inside: avoid; }')
    expect(print).toContain('.table { overflow: visible;')
    expect(content).toContain('.table { overflow-x: auto;')
    expect(content).toContain('<div class="table">\n<table>\n<thead>')
  })
})

describe('„nur über deaktivierte Aufrufe“', () => {
  const kindLine = (content: string, anchor: string) => section(content, anchor).find((line) => line.startsWith('- Art:'))

  it('marks an object only reachable via a deactivated call, with the same answer as the Querverweise', () => {
    const stand = standOf(fixture('xref-index.fixed.txt'))
    const doc = markdown(stand, { kind: 'schema', name: 'ZT70' })
    expect(['pcr-ZP70', 'pcr-ZP71', 'pcr-ZP72', 'pcr-ZP73'].map((anchor) => kindLine(doc.content, anchor))).toEqual([
      '- Art: PCR',
      '- Art: PCR, nur über deaktivierte Aufrufe',
      '- Art: PCR',
      '- Art: PCR, nur über deaktivierte Aufrufe',
    ])
    for (const name of ['ZP70', 'ZP71', 'ZP72', 'ZP73']) {
      const flagged = kindLine(doc.content, `pcr-${name}`)!.endsWith('nur über deaktivierte Aufrufe')
      expect(flagged).toBe(onlyViaDeactivated(stand, { kind: 'pcr', name }))
      // The Querverweis of an operation of the PCR says the same.
      const hit = [...stand.index.operations.values()].flat().find((h) => h.pcr === name)!
      expect(flagged).toBe(hit.onlyViaDeactivated)
    }
    expect(doc.counts.onlyViaDeactivated).toBe(2)
  })

  it('marks a schema too, and refers to the Hauptschemen of the Stand, not to the Startobjekt', () => {
    const stand = standOf(fixture('documentation.fixed.txt'))
    expect(kindLine(zdo0().content, 'schema-ZDO2')).toBe('- Art: Schema, nur über deaktivierte Aufrufe')
    expect(kindLine(zdo0().content, 'schema-ZDO1')).toBe('- Art: Schema')
    const own = markdown(stand, { kind: 'schema', name: 'ZDO2' })
    expect(kindLine(own.content, 'schema-ZDO2')).toBe('- Art: Schema, nur über deaktivierte Aufrufe')
    expect(own.counts.onlyViaDeactivated).toBe(1)
  })
})

describe('„Hinweise zum Stand“', () => {
  const notes = (content: string) => section(content, 'hinweise')

  it('lists the Fehlende Objekte and the Diagnosen with export, line and Originaltext at the end', () => {
    const { content } = zdo0()
    expect(targets(content).at(-1)).toBe('hinweise')
    expect(notes(content)).toEqual([
      '<a id="hinweise"></a>',
      '',
      '## Hinweise zum Stand',
      '',
      '### Fehlende Objekte',
      '',
      '- Schema ZDO9, aufgerufen aus [ZDO0, Zeile 010](#schema-ZDO0)',
      '',
      '### Diagnosen',
      '',
      '- Nicht geschlossene Klammer, documentation.fixed.txt, Zeile 32: ZDO0 011 LPBEG IT                      Offene Schleife',
      '- Fehlendes Objekt, documentation.fixed.txt, Zeile 31: ZDO0 010 COPY  ZDO9                    Fehlendes Schema',
      '',
    ])
  })

  it('says „keine“ without empty headings when there is nothing to report', () => {
    const { content, counts } = markdown(standOf(fixture('subschema-nesting.fixed.txt')), { kind: 'schema', name: 'ZT10' })
    expect(notes(content)).toEqual(['<a id="hinweise"></a>', '', '## Hinweise zum Stand', '', 'keine', ''])
    expect(content).not.toContain('### ')
    expect(content.split('\n')).toContain('- Hinweise zum Stand: [keine](#hinweise)')
    expect(counts).toMatchObject({ missing: 0, notes: { notContained: 0, diagnoses: 0 } })
  })

  it('refers to the whole Stand, not only to the Aufrufhülle', () => {
    // ZDO1 does not call the missing ZDO9, and the open loop is in ZDO0.
    const { content } = markdown(standOf(fixture('documentation.fixed.txt')), { kind: 'schema', name: 'ZDO1' })
    const lines = notes(content)
    expect(lines).toContain('- Schema ZDO9, aufgerufen aus ZDO0, Zeile 010')
    expect(lines.filter((line) => line.startsWith('- '))).toHaveLength(3)
  })

  it('lists a missing PCR with its calling PCR', () => {
    const { content } = markdown(standOf(fixture('pcr-tree.fixed.txt')), { kind: 'pcr', name: 'ZB02' })
    expect(notes(content)).toContain('- PCR ZB99, aufgerufen aus [ZB04](#pcr-ZB04)')
  })

  it('names in the Kopf as many Fehlende Objekte as the Hinweise list', () => {
    const stand = standOf(fixture('documentation.fixed.txt'), fixture('pcr-tree.fixed.txt'))
    const { content, counts } = markdown(stand, { kind: 'schema', name: 'ZDO1' })
    const lines = notes(content)
    const missing = lines.slice(lines.indexOf('### Fehlende Objekte'), lines.indexOf('### Diagnosen'))
    expect(missing.filter((line) => line.startsWith('- '))).toHaveLength(2)
    expect(content.split('\n')).toContain('- Hinweise zum Stand: [2 fehlende Objekte, 6 Diagnosen](#hinweise)')
    expect(counts).toMatchObject({ missing: 2, notes: { diagnoses: 6 } })
  })
})

describe('„Im Stand, aber nicht enthalten“', () => {
  const notContained = (content: string) => {
    const lines = section(content, 'hinweise')
    const at = lines.indexOf('### Im Stand, aber nicht enthalten')
    if (at < 0) return undefined
    const end = lines.findIndex((line, i) => i > at + 1 && !line.startsWith('- '))
    return lines.slice(at + 2, end)
  }
  const twoMain = () => standOf(fixture('two-main-schemas.fixed.txt'))

  it('names every object of the Stand outside the Aufrufhülle of a Hauptschema, for each of two Hauptschemen', () => {
    const zt30 = markdown(twoMain(), { kind: 'schema', name: 'ZT30' })
    expect(notContained(zt30.content)).toEqual(['- Schema ZT40'])
    expect(zt30.counts.notes.notContained).toBe(1)
    const zt40 = markdown(twoMain(), { kind: 'schema', name: 'ZT40' })
    expect(notContained(zt40.content)).toEqual(['- Schema ZT30', '- Schema ZT31'])
    expect(zt40.counts.notes.notContained).toBe(2)
  })

  it('names schemas and PCRs, and contains no object of the document', () => {
    const stand = standOf(fixture('documentation.fixed.txt'), fixture('pcr-tree.fixed.txt'))
    const doc = markdown(stand, { kind: 'schema', name: 'ZDO0' })
    expect(notContained(doc.content)).toEqual([
      '- Schema ZTB0',
      ...['ZB01', 'ZB02', 'ZB03', 'ZB04', 'ZB05', 'ZB06', 'ZB07'].map((name) => `- PCR ${name}`),
    ])
  })

  it('is left out for a sub-schema or a PCR as Startobjekt', () => {
    const stand = standOf(fixture('two-main-schemas.fixed.txt'), fixture('pcr-tree.fixed.txt'))
    for (const start of [
      { kind: 'schema', name: 'ZT31' },
      { kind: 'pcr', name: 'ZB02' },
    ] as const) {
      const doc = markdown(stand, start)
      expect(notContained(doc.content)).toBeUndefined()
      expect(doc.counts.notes.notContained).toBe(0)
    }
  })
})

describe('Auffälliges in HTML und Markdown', () => {
  const html = (stand: Stand, start: StartObject) => createDocumentation(stand, { start, format: 'html' }).content
  const count = (content: string, text: string) => content.split(text).length - 1
  const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'" }
  const decode = (text: string) => text.replace(/&(lt|gt|amp|quot|#39);/g, (entity) => ENTITIES[entity])
  /** „Hinweise zum Stand“ as [heading, entries as plain text][] (Sprungmarken reduced to their text). */
  const mdNotes = (content: string) => {
    const lines = content.slice(content.indexOf('<a id="hinweise">')).split('\n')
    const groups: [string, string[]][] = []
    for (const line of lines) {
      if (line.startsWith('### ')) groups.push([line.slice(4), []])
      else if (line.startsWith('- ')) groups
          .at(-1)![1]
          .push(decode(line.slice(2).replace(/\[([^\]]*)\]\(#[^)]*\)/g, '$1').replace(/\\(.)/g, '$1')))
      else if (line === 'keine') groups.push(['keine', []])
    }
    return groups
  }
  const htmlNotes = (content: string) => {
    const part = content.slice(content.indexOf('<section id="hinweise">'), content.indexOf('</main>'))
    if (/<p>keine<\/p>/.test(part)) return [['keine', []]]
    return [...part.matchAll(/<h3>([^<]*)<\/h3>\n<ul class="notes">(.*?)<\/ul>/g)].map((m) => [
      m[1],
      [...m[2].matchAll(/<li>(.*?)<\/li>/g)].map((li) => decode(li[1].replace(/<[^>]+>/g, ''))),
    ])
  }

  it('has the same Kennzeichen, „fehlt im Stand“ and Hinweise in both formats', () => {
    const stand = standOf(fixture('documentation.fixed.txt'), fixture('pcr-tree.fixed.txt'), fixture('xref-index.fixed.txt'))
    for (const start of [
      { kind: 'schema', name: 'ZDO0' },
      { kind: 'schema', name: 'ZT70' },
      { kind: 'schema', name: 'ZDO1' },
      { kind: 'pcr', name: 'ZB02' },
    ] as const) {
      const md = markdown(stand, start).content
      const page = html(stand, start)
      for (const text of ['nur über deaktivierte Aufrufe', 'fehlt im Stand', 'Im Stand, aber nicht enthalten'])
        expect(count(page, text), `${start.name}: ${text}`).toBe(count(md, text))
      expect(htmlNotes(page)).toEqual(mdNotes(md))
      expect(mdNotes(md).length).toBeGreaterThan(0)
    }
    expect(count(html(stand, { kind: 'schema', name: 'ZT70' }), 'nur über deaktivierte Aufrufe')).toBe(2)
  })

  it('says „keine“ in both formats when there is nothing to report', () => {
    const stand = standOf(fixture('subschema-nesting.fixed.txt'))
    const start: StartObject = { kind: 'schema', name: 'ZT10' }
    expect(htmlNotes(html(stand, start))).toEqual([['keine', []]])
    expect(mdNotes(markdown(stand, start).content)).toEqual([['keine', []]])
    expect(html(stand, start)).not.toContain('<h3>')
  })
})

describe('„ohne PCRs“', () => {
  const withoutPcrs = (stand: Stand, name: string, format: 'markdown' | 'html' = 'markdown') =>
    createDocumentation(stand, { start: { kind: 'schema', name }, format, withoutPcrs: true })

  it('has no PCR sections, names every PCR call „nicht enthalten“ without a Sprungmarke and says so in the Kopf', () => {
    const { content, counts } = withoutPcrs(standOf(fixture('documentation.fixed.txt')), 'ZDO0')
    expect(targets(content)).toEqual(['schema-ZDO0', 'schema-ZDO1', 'schema-ZDN1', 'schema-ZDO2', 'hinweise'])
    expect(links(content).filter((anchor) => anchor.startsWith('pcr-'))).toEqual([])
    expect(rows(content, 'schema-ZDO0')[3][2]).toBe('ZDPC (nicht enthalten)')
    expect(rows(content, 'schema-ZDO1')[1][2]).toBe('ZDN1 (nicht enthalten)')
    expect(rows(content, 'schema-ZDO1')[2][2]).toBe('[ZDN1](#schema-ZDN1)')
    const lines = content.split('\n')
    expect(lines).toContain('- Enthalten: 4 Schemen, 0 PCRs')
    expect(lines).toContain('- PCRs: ausgelassen („ohne PCRs“)')
    expect(counts).toMatchObject({ schemas: 4, pcrs: 0, missing: 1 })
  })
  it('does not list the PCRs it leaves out under „Im Stand, aber nicht enthalten“, but PCRs outside the Aufrufhülle', () => {
    const stand = standOf(fixture('documentation.fixed.txt'), fixture('pcr-tree.fixed.txt'))
    const { content, counts } = withoutPcrs(stand, 'ZDO0')
    const lines = section(content, 'hinweise')
    const at = lines.indexOf('### Im Stand, aber nicht enthalten')
    expect(lines.slice(at + 2, lines.indexOf('', at + 2))).toEqual([
      '- Schema ZTB0',
      ...['ZB01', 'ZB02', 'ZB03', 'ZB04', 'ZB05', 'ZB06', 'ZB07'].map((name) => `- PCR ${name}`),
    ])
    expect(counts.notes.notContained).toBe(8)
  })

  it('still names a call to a missing PCR „fehlt im Stand“, and counts the Fehlende Objekte of the whole Stand', () => {
    const stand = standOf(
      exportOf(
        'ZSP1 001 PIT   ZSP9 GEN                Fehlende PCR',
        'ZSP1 002 PIT   ZSPA GEN                Vorhandene PCR',
        'ZSPA*****          PCY ZSP8',
      ),
    )
    const { content, counts } = withoutPcrs(stand, 'ZSP1')
    expect(rows(content, 'schema-ZSP1').map((row) => row[2])).toEqual(['ZSP9 (fehlt im Stand)', 'ZSPA (nicht enthalten)'])
    expect(counts.missing).toBe(2)
    expect(documentationCounts(stand, { kind: 'schema', name: 'ZSP1' }).missing).toBe(2)
  })
  it('has no Sprungmarke into nothing and the same „nicht enthalten“ in HTML and Markdown', () => {
    const stand = standOf(fixture('documentation.fixed.txt'), fixture('pcr-tree.fixed.txt'))
    const md = withoutPcrs(stand, 'ZDO0').content
    for (const target of links(md)) expect(targets(md)).toContain(target)
    const page = withoutPcrs(stand, 'ZDO0', 'html').content
    const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
    const hrefs = [...page.matchAll(/href="#([^"]*)"/g)].map((m) => m[1])
    expect(hrefs.length).toBeGreaterThan(0)
    for (const href of hrefs) expect(ids).toContain(href)
    expect([...page.matchAll(/<section id="([^"]+)"/g)].map((m) => m[1])).toEqual(targets(md))
    const count = (content: string, text: string) => content.split(text).length - 1
    expect(count(md, '(nicht enthalten)')).toBe(3) // ZDO0 004, ZDO1 002, ZDN1 002
    expect(count(page, '(nicht enthalten)')).toBe(3)
    expect(count(page, 'ausgelassen („ohne PCRs“)')).toBe(1)
    expect(page).not.toMatch(/id="pcr-/)
  })

  it('gives the dialog the same Anzahlen as the file, in both formats the same text when generated twice', () => {
    const stand = standOf(fixture('documentation.fixed.txt'))
    const start: StartObject = { kind: 'schema', name: 'ZDO0' }
    expect(documentationCounts(stand, start, { withoutPcrs: true })).toEqual(withoutPcrs(stand, 'ZDO0').counts)
    expect(documentationCounts(stand, start, { withoutPcrs: true })).toEqual({
      schemas: 4,
      pcrs: 0,
      missing: 1,
      onlyViaDeactivated: 1,
      notes: { notContained: 0, diagnoses: 2 },
    })
    for (const format of ['markdown', 'html'] as const)
      expect(withoutPcrs(stand, 'ZDO0', format).content).toBe(
        withoutPcrs(standOf(fixture('documentation.fixed.txt')), 'ZDO0', format).content,
      )
  })

  it('is ignored with a PCR as Startobjekt', () => {
    const stand = standOf(fixture('documentation.fixed.txt'))
    const start: StartObject = { kind: 'pcr', name: 'ZDN1' }
    const doc = createDocumentation(stand, { start, format: 'markdown', withoutPcrs: true })
    expect(doc.content).toBe(markdown(stand, start).content)
    expect(documentationCounts(stand, start, { withoutPcrs: true })).toEqual(documentationCounts(stand, start))
  })
})

describe('Markdown comments', () => {
  const withComments = (comments: string[]): DocumentStructure => ({
    title: 'Dokumentation ZC01',
    example: false,
    head: [],
    toc: [],
    sections: [
      {
        object: { kind: 'pcr', name: 'ZC01' },
        anchor: 'pcr-ZC01',
        title: 'PCR ZC01',
        facts: [],
        calledFrom: [],
        body: [
          {
            kind: 'case-tree',
            hints: [],
            nodes: [{ kind: 'case', label: '= 1', operations: [['ADDWT *']], comments, empty: false, children: [] }],
          },
        ],
      },
    ],
    notes: { anchor: 'hinweise', title: 'Hinweise zum Stand', groups: [] },
    counts: { schemas: 0, pcrs: 1, missing: 0, onlyViaDeactivated: 0, notes: { notContained: 0, diagnoses: 0 } },
  })

  it('emphasises a comment without its surrounding blanks and leaves out an empty one', () => {
    const content = renderMarkdown(withComments(['  Mit Rand ', '', '   ']))
    expect(content.split('\n')).toContain('- = 1: ADDWT \\* *Mit Rand*')
  })
})

describe('anchorOf', () => {
  it('keeps plain names and codes every other character so different names never share an anchor', () => {
    expect(anchorOf({ kind: 'schema', name: 'ZABC' })).toBe('schema-ZABC')
    expect(anchorOf({ kind: 'pcr', name: 'D000' })).toBe('pcr-D000')
    expect(anchorOf({ kind: 'pcr', name: '>ABH' })).toBe('pcr-_003eABH')
    // U+1F600 must not read like U+1F60 followed by `0`.
    const astral = anchorOf({ kind: 'pcr', name: 'Z\u{1F600}' })
    expect(astral).not.toBe(anchorOf({ kind: 'pcr', name: 'Zὠ0' }))
    expect(astral).toMatch(/^[A-Za-z0-9_-]+$/)
  })
})

describe('Vermerk „Beispieldaten“ (PROJ-11)', () => {
  const ZABR: StartObject = { kind: 'schema', name: 'ZABR' }
  const exampleDoc = (format: 'html' | 'markdown') =>
    createDocumentation(standOf(...EXAMPLE_EXPORTS), { start: ZABR, format, example: true }).content

  it('Markdown from the Beispiel says „Beispieldaten“ in the Kopf, right below the title', () => {
    const lines = exampleDoc('markdown').split('\n')
    expect(lines.slice(0, 3)).toEqual([
      '# Dokumentation ZABR',
      '',
      '> **Beispieldaten:** Frei erfunden, keine echten Kundendaten.',
    ])
    expect(lines.filter((line) => line.includes('Beispieldaten'))).toHaveLength(1)
  })

  it('HTML from the Beispiel shows „Beispieldaten“ as a note right below the title', () => {
    const content = exampleDoc('html')
    expect(content).toContain(
      '<h1>Dokumentation ZABR</h1>\n<p class="example-note" role="note"><strong>Beispieldaten:</strong> Frei erfunden, keine echten Kundendaten.</p>',
    )
    expect(content.match(/Beispieldaten/g)).toHaveLength(1)
  })

  it('HTML styles the Vermerk with the Warnung, not with a tint of the Vergleich (neu, entfernt, geändert)', () => {
    const rules = exampleDoc('html').match(/\.example-note[^{]*\{[^}]*\}/g)!.join('\n').toLowerCase()
    expect(rules).toContain('#a16207')
    for (const tint of ['#15803d', '#f0fdf4', '#b91c1c', '#fff7f7', '#92400e', '#fffbeb']) expect(rules).not.toContain(tint)
  })

  it('a Dokumentation from own exports has no Vermerk, in both formats, and is unchanged by `example: false`', () => {
    const stand = standOf(fixture('documentation.fixed.txt'))
    const start: StartObject = { kind: 'schema', name: 'ZDO0' }
    for (const format of ['html', 'markdown'] as const) {
      const own = createDocumentation(stand, { start, format }).content
      expect(own).not.toContain('Beispieldaten')
      expect(own).not.toContain('class="example-note"')
      expect(createDocumentation(stand, { start, format, example: false }).content).toBe(own)
    }
  })

  it('the Beispiel without the flag has no Vermerk either (the flag decides, not the content)', () => {
    const content = createDocumentation(standOf(...EXAMPLE_EXPORTS), { start: ZABR, format: 'markdown' }).content
    expect(content).not.toContain('Beispieldaten')
  })
})
