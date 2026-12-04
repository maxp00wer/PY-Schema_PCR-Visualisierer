import { describe, expect, it } from 'vitest'
import { emptyStand, type Call, type Stand } from '@/model'
import { buildDiagram, callPathKey, NOTHING_EXPANDED, type ExpansionState } from '@/features/schema-graph'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { formatStructureBalance } from './format'
import { structureBalance, type StructureBalance } from './structure-balance'

const load = (...names: string[]) =>
  names.reduce((stand, name) => {
    const result = addExport(stand, fixture(name))
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    return result.stand
  }, emptyStand())

describe('formatStructureBalance', () => {
  it('prints the Strukturbilanz as indented lines for accept:real', () => {
    const balance: StructureBalance = {
      mainSchemas: [
        { name: 'D000', copyDepth: 9, expandedLines: 19470 },
        { name: 'ZT40', copyDepth: 0, expandedLines: 3 },
      ],
      linesPerSchema: { min: 3, median: 22.5, max: 178 },
      maxBracketDepth: 7,
      multiCalledSchemas: [
        { name: 'DGD0', callingLines: 11 },
        { name: 'XLR0', callingLines: 2 },
      ],
    }

    expect(formatStructureBalance(balance)).toEqual([
      '  Strukturbilanz – Schemastruktur:',
      '    Hauptschema D000: COPY-Tiefe 9, vollständig aufgeklappt 19.470 Zeilen',
      '    Hauptschema ZT40: COPY-Tiefe 0, vollständig aufgeklappt 3 Zeilen',
      '    Zeilen je Schema: min 3, Median 22,5, max 178',
      '    Klammertiefe max: 7',
      '    Mehrfach aufgerufene Unterschemen (Top 10): DGD0 11, XLR0 2',
    ])
  })

  it('says „keine“ where there is nothing to list', () => {
    expect(formatStructureBalance(structureBalance(emptyStand()))).toEqual([
      '  Strukturbilanz – Schemastruktur:',
      '    Hauptschemen: keine',
      '    Zeilen je Schema: keine Schemen',
      '    Klammertiefe max: 0',
      '    Mehrfach aufgerufene Unterschemen (Top 10): keine',
    ])
  })
})

describe('structureBalance: Schemen', () => {
  it('gives min, median and max number of lines per schema', () => {
    expect(structureBalance(load('brackets.fixed.txt')).linesPerSchema).toEqual({ min: 4, median: 7.5, max: 11 })
    expect(structureBalance(load('diagram-recursion.fixed.txt')).linesPerSchema).toEqual({ min: 1, median: 2, max: 3 })
  })

  it('gives no line numbers for a Stand without schemas', () => {
    expect(structureBalance(emptyStand()).linesPerSchema).toBeUndefined()
  })

  it('gives the maximum Klammer depth over all schemas', () => {
    // ZT50: BLOCK › IF/ELSE › Schleife
    expect(structureBalance(load('brackets.fixed.txt')).maxBracketDepth).toBe(3)
    expect(structureBalance(load('subschema-nesting.fixed.txt')).maxBracketDepth).toBe(0)
  })

  it('counts only Klammern of the model: a deactivated start opens no Klammer', () => {
    // ZT52: deactivated IF/ELSE around an active IF/ENDIF – only the inner one is a Klammer.
    expect(structureBalance(load('brackets-deactivated-start.fixed.txt')).maxBracketDepth).toBe(1)
  })
})

describe('structureBalance: mehrfach aufgerufene Unterschemen', () => {
  it('lists sub-schemas called from more than one schema line, a schema printed twice counting once per line', () => {
    expect(structureBalance(load('schema-repeat.fixed.txt')).multiCalledSchemas).toEqual([
      { name: 'ZT81', callingLines: 2 },
      { name: 'ZT82', callingLines: 2 },
    ])
    expect(structureBalance(load('subschema-nesting.fixed.txt')).multiCalledSchemas).toEqual([])
  })

  it('counts deactivated calls and calls of a Fehlendes Objekt too', () => {
    expect(structureBalance(load('missing-schema.fixed.txt')).multiCalledSchemas).toEqual([{ name: 'ZT29', callingLines: 2 }])
  })

  it('gives the top 10, most calling lines first', () => {
    const call = (schema: string, lineNo: string, target: string): Call => ({
      from: { kind: 'schema-line', schema, lineNo },
      to: { kind: 'schema', name: target },
      source: { fileName: 'synthetic.txt', line: 1 },
      deactivated: false,
    })
    // Z00 … Z11 each called from two lines, Z05 from a third one.
    const calls = Array.from({ length: 12 }, (_, i) => `Z${String(i).padStart(2, '0')}`).flatMap((t) => [
      call('ZA', t, t),
      call('ZB', t, t),
    ])
    const stand: Stand = { ...emptyStand(), calls: [...calls, call('ZC', '001', 'Z05')] }

    expect(structureBalance(stand).multiCalledSchemas).toEqual([
      { name: 'Z05', callingLines: 3 },
      ...['Z00', 'Z01', 'Z02', 'Z03', 'Z04', 'Z06', 'Z07', 'Z08', 'Z09'].map((name) => ({ name, callingLines: 2 })),
    ])
  })
})

describe('structureBalance: Hauptschemen', () => {
  it('gives the COPY depth and the schema lines of the fully expanded view per Hauptschema, deactivated calls included', () => {
    const balance = structureBalance(load('subschema-nesting.fixed.txt'))

    // ZT10 (4) › ZT11 (3) › ZT12 (2), ZT10 › ZT13 (2, deactivated)
    expect(balance.mainSchemas).toEqual([{ name: 'ZT10', copyDepth: 2, expandedLines: 11 }])
  })

  it('stops at a Rekursiver Aufruf like the view: the schema already on the Aufrufpfad is not expanded again', () => {
    const balance = structureBalance(load('diagram-recursion.fixed.txt'))

    // ZDR0 (3) › ZDR1 (1) › ZDR2 (2) › ZDR1 recursive, not expanded
    expect(balance.mainSchemas).toEqual([{ name: 'ZDR0', copyDepth: 2, expandedLines: 6 }])
  })

  it('does not count a Fehlendes Objekt as a level or as lines', () => {
    const balance = structureBalance(load('missing-schema.fixed.txt'))

    expect(balance.mainSchemas).toEqual([{ name: 'ZT20', copyDepth: 0, expandedLines: 4 }])
  })

  it('counts a sub-schema once per calling line, also when it is printed several times', () => {
    const balance = structureBalance(load('schema-repeat.fixed.txt'))

    // ZT80 (6) + 2 × ZT81 (3) + 2 × ZT82 (2)
    expect(balance.mainSchemas).toEqual([{ name: 'ZT80', copyDepth: 1, expandedLines: 16 }])
  })

  it('agrees with the completely expanded Ablaufdiagramm of PROJ-2', () => {
    const stand = load('diagram.fixed.txt', 'diagram-recursion.fixed.txt', 'subschema-nesting.fixed.txt')

    for (const main of structureBalance(stand).mainSchemas) expect(main).toEqual(fullyExpandedView(stand, main.name))
  })

  it('expands a line calling two different schemas like the view: into its first schema call only', () => {
    const nesting = load('subschema-nesting.fixed.txt')
    const call = (lineNo: string, target: string): Call => ({
      from: { kind: 'schema-line', schema: 'ZT10', lineNo },
      to: { kind: 'schema', name: target },
      source: { fileName: 'synthetic.txt', line: 1 },
      deactivated: false,
    })
    // ZT10 002 calls ZT11 and then ZT13: shown as ZT11 › ZT12, ZT13 only via ZT10 003.
    const secondCall: Stand = { ...nesting, calls: [...nesting.calls, call('002', 'ZT13')] }
    // ZT10 002 calls ZT13 first: shown as ZT13, so ZT11 and ZT12 are not shown.
    const firstCall: Stand = { ...nesting, calls: [call('002', 'ZT13'), ...nesting.calls] }

    expect(structureBalance(secondCall).mainSchemas).toEqual([{ name: 'ZT10', copyDepth: 2, expandedLines: 11 }])
    expect(structureBalance(secondCall).mainSchemas).toEqual([fullyExpandedView(secondCall, 'ZT10')])
    expect(structureBalance(firstCall).mainSchemas).toEqual([{ name: 'ZT10', copyDepth: 1, expandedLines: 8 }])
    expect(structureBalance(firstCall).mainSchemas).toEqual([fullyExpandedView(firstCall, 'ZT10')])
  })
})

/** COPY depth and schema lines of the Ablaufdiagramm of PROJ-2 with every schema call expanded. */
function fullyExpandedView(stand: Stand, name: string) {
  const root = { kind: 'schema', name } as const
  // Expand every schema call until nothing changes (PCR calls add no schema lines).
  let expanded: ExpansionState = NOTHING_EXPANDED
  let diagram = buildDiagram(stand, root, expanded)
  for (;;) {
    const keys = diagram.nodes.flatMap((n) => (n.expansionKey && /schema:[^/]*$/.test(n.expansionKey) ? [n.expansionKey] : []))
    if (keys.every((k) => expanded.has(k))) break
    expanded = new Set([...expanded, ...keys])
    diagram = buildDiagram(stand, root, expanded)
  }
  // Every shown schema occurrence: its Aufrufpfad (empty for the root) → the schema.
  const shown = new Map<string, string>([['', name]])
  for (const node of diagram.nodes) {
    const last = node.path.at(-1)
    if (last?.to.kind === 'schema') shown.set(callPathKey(node.path), last.to.name)
  }
  return {
    name,
    copyDepth: Math.max(...[...shown.keys()].map((key) => (key === '' ? 0 : key.split('/').length))),
    expandedLines: [...shown.values()].reduce((n, schema) => n + stand.schemas.get(schema)!.lines.length, 0),
  }
}
