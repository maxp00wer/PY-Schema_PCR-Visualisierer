import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type ExportFile } from '@/parser'
import { fixture } from '@/test/fixture'
import { createDocumentation, documentationCounts, type StartObject } from './documentation'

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
    expect(targets(doc.content)).toEqual(['schema-ZDO1', 'schema-ZDN1', 'pcr-ZDN1', 'pcr-ZDPA', 'pcr-ZDPB'])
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
    expect(anchors).toHaveLength(3)
    expect(new Set(anchors).size).toBe(3)
    for (const anchor of anchors) expect(anchor).toMatch(/^[A-Za-z0-9_-]+$/)
  })
})

describe('Kopf', () => {
  it('names the Startobjekt, the exports with Druckdatum and the Anzahlen', () => {
    const lines = zdo0().content.split('\n')
    expect(lines[0]).toBe('# Dokumentation ZDO0')
    expect(lines).toContain('- Startobjekt: [Schema ZDO0](#schema-ZDO0)')
    expect(lines).toContain('- Exporte: documentation.fixed.txt, Druckdatum 05.12.2026')
    expect(lines).toContain('- Enthalten: 4 Schemen, 4 PCRs, 1 fehlendes Objekt')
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
    expect(zdo0().counts).toEqual({ schemas: 4, pcrs: 4, missing: 1 })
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

  it('names a call to a Fehlendes Objekt without a Sprungmarke', () => {
    expect(rows(zdo0().content, 'schema-ZDO0')[9][2]).toBe('ZDO9')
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

  it('gives the dialog the same Anzahlen as the file', () => {
    const stand = standOf(fixture('documentation.fixed.txt'))
    expect(documentationCounts(stand, { kind: 'schema', name: 'ZDO1' })).toEqual(
      markdown(stand, { kind: 'schema', name: 'ZDO1' }).counts,
    )
    expect(documentationCounts(stand, { kind: 'schema', name: 'ZDO1' })).toEqual({ schemas: 2, pcrs: 3, missing: 0 })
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
    expect(targets(doc.content)).toEqual(['pcr-ZB02', 'pcr-ZB03', 'pcr-ZB04'])
    expect(doc.fileName).toBe('ZB02-dokumentation.md')
    expect(doc.content.split('\n')).toContain('- Startobjekt: [PCR ZB02](#pcr-ZB02)')
    expect(doc.counts).toEqual({ schemas: 0, pcrs: 3, missing: 1 })
  })
})
