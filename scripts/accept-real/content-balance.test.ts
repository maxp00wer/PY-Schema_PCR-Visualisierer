import { describe, expect, it } from 'vitest'
import { emptyStand, type Call, type Pcr, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { contentBalance, type ContentBalance } from './content-balance'
import { formatContentBalance } from './format'

const load = (...names: string[]) =>
  names.reduce((stand, name) => {
    const result = addExport(stand, fixture(name))
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    return result.stand
  }, emptyStand())

describe('formatContentBalance', () => {
  it('prints Aufrufe, PCRs, Häufigkeiten and Längen as indented lines for accept:real', () => {
    const at = { fileName: 'D000.txt', line: 1234 }
    const balance: ContentBalance = {
      calls: {
        schemaToSchema: 209,
        schemaToPcr: 581,
        pcrToPcr: 1737,
        deactivated: 12,
      },
      pcrs: {
        maxChainDepth: 8,
        selfCalling: 28,
        branchesPerPcr: [
          { branches: 1, pcrs: 1500 },
          { branches: 3, pcrs: 4 },
        ],
      },
      cases: { count: 61234, maxDepth: 4, withoutParent: 0 },
      frequent: {
        functions: [
          { name: 'PIT', count: 120 },
          { name: 'COPY', count: 99 },
        ],
        operations: [{ name: 'ADDWT', count: 2000 }],
        wageTypes: [],
      },
      longest: {
        schemaLine: { length: 80, object: 'D000 001', source: at },
        pcrLine: { length: 79, object: 'X013', source: at },
        text: undefined,
      },
    }

    expect(formatContentBalance(balance)).toEqual([
      '  Strukturbilanz – Aufrufe und PCRs:',
      '    Aufrufe: Schema → Schema 209, Schema → PCR 581, PCR → PCR 1.737, deaktiviert 12',
      '    PCR → PCR-Kettentiefe max (Aufrufe): 8, PCRs mit Selbstaufruf: 28',
      '    ESG-Zweige je PCR: 1 Zweig 1.500 PCRs, 3 Zweige 4 PCRs',
      '    Fälle 61.234, Falltiefe max (Ergebnisse): 4, Fälle ohne Elternfall: 0',
      '    Häufigste Funktionen (Top 15): PIT 120, COPY 99',
      '    Häufigste Operationen (Top 15): ADDWT 2.000',
      '    Häufigste Lohnarten (Top 15): keine',
      '    Längste Schemazeile: 80 Zeichen (D000 001, D000.txt Z. 1234)',
      '    Längste PCR-Zeile: 79 Zeichen (X013, D000.txt Z. 1234)',
      '    Längster Text: keiner',
    ])
  })

  it('says „keine“ where there is nothing to list', () => {
    expect(formatContentBalance(contentBalance(emptyStand()))).toEqual([
      '  Strukturbilanz – Aufrufe und PCRs:',
      '    Aufrufe: Schema → Schema 0, Schema → PCR 0, PCR → PCR 0, deaktiviert 0',
      '    PCR → PCR-Kettentiefe max (Aufrufe): 0, PCRs mit Selbstaufruf: 0',
      '    ESG-Zweige je PCR: keine PCRs',
      '    Fälle 0, Falltiefe max (Ergebnisse): 0, Fälle ohne Elternfall: 0',
      '    Häufigste Funktionen (Top 15): keine',
      '    Häufigste Operationen (Top 15): keine',
      '    Häufigste Lohnarten (Top 15): keine',
      '    Längste Schemazeile: keine',
      '    Längste PCR-Zeile: keine',
      '    Längster Text: keiner',
    ])
  })
})

describe('contentBalance: Aufrufe', () => {
  it('counts the calls per kind and the deactivated calls', () => {
    // ZT60 → ZP60, ZP62, ZP63, ZP64 (deactivated), ZP69, ZP69 (deactivated); ZP60 → ZP61, ZP62 → ZP65
    expect(contentBalance(load('pcr-calls.fixed.txt')).calls).toEqual({
      schemaToSchema: 0,
      schemaToPcr: 6,
      pcrToPcr: 2,
      deactivated: 2,
    })
    // ZT10 → ZT11, ZT13 (deactivated); ZT11 → ZT12
    expect(contentBalance(load('subschema-nesting.fixed.txt')).calls).toEqual({
      schemaToSchema: 3,
      schemaToPcr: 0,
      pcrToPcr: 0,
      deactivated: 1,
    })
  })
})

describe('contentBalance: Häufigkeiten', () => {
  it('gives the most frequent Funktionen, Operationen and Lohnarten, most frequent first, then by name', () => {
    const { frequent } = contentBalance(load('xref-index.fixed.txt'))

    expect(frequent.functions).toEqual([
      { name: 'PIT', count: 3 },
      { name: 'ACTIO', count: 1 },
      { name: 'COM', count: 1 },
    ])
    // PCR lines per Operation as in the Querverweis-Index, unknown ones (ZZZ99) included
    expect(frequent.operations).toEqual([
      { name: 'ADDWT', count: 2 },
      { name: 'ZZZ99', count: 2 },
      { name: 'ADDNA', count: 1 },
      { name: 'ADDWTE', count: 1 },
      { name: 'PCY', count: 1 },
      { name: 'SUBWT', count: 1 },
    ])
    // Verarbeitet and erzeugt as in the Querverweis-Index: 1000 processed in ZP70 line 7, generated in line 6
    expect(frequent.wageTypes).toEqual([
      { name: '1000', count: 2 },
      { name: '/101', count: 1 },
      { name: '2000', count: 1 },
      { name: '2001', count: 1 },
    ])
  })

  it('skips schema lines without Funktion', () => {
    // ZD00 010 and 022 are empty lines
    const names = contentBalance(load('diagram.fixed.txt')).frequent.functions.map((f) => f.name)

    expect(names).not.toContain('')
  })

  it('lists the top 15 only', () => {
    // ZS01 and ZS02 use more than 15 different operations
    expect(contentBalance(load('standard-operations.fixed.txt')).frequent.operations).toHaveLength(15)
  })
})

describe('contentBalance: Längen', () => {
  it('gives the longest schema line, PCR line and text with where they are, the first one on a tie', () => {
    const { longest } = contentBalance(load('diagram.fixed.txt'))
    const at = (line: number) => ({ fileName: 'diagram.fixed.txt', line })

    expect(longest).toEqual({
      schemaLine: { length: 80, object: 'ZD00 001', source: at(4) },
      // ZDP1, ZDP2 (ESG 1) and ZDP6 have 37 characters, ZDP1 comes first
      pcrLine: { length: 37, object: 'ZDP1', source: at(19) },
      // „Ablaufdiagramm, synthetisches Hauptschema“
      text: { length: 41, object: 'ZD00 001', source: at(4) },
    })
  })

  it('gives no lengths for a Stand without schemas and PCRs', () => {
    expect(contentBalance(emptyStand()).longest).toEqual({
      schemaLine: undefined,
      pcrLine: undefined,
      text: undefined,
    })
  })
})

describe('contentBalance: ESG-Zweige', () => {
  it('gives how many PCRs have 1, 2, … Zweige, fewest Zweige first', () => {
    // ZE01: ESG *, 1, 2, 3; ZE02: ESG 1, 2; ZE03: ESG *
    expect(contentBalance(load('esg-blocks.fixed.txt')).pcrs.branchesPerPcr).toEqual([
      { branches: 1, pcrs: 1 },
      { branches: 2, pcrs: 1 },
      { branches: 4, pcrs: 1 },
    ])
  })

  it('counts a Zweig added by a second export', () => {
    // esg-blocks-more adds ESG 4 to ZE01
    expect(contentBalance(load('esg-blocks.fixed.txt', 'esg-blocks-more.fixed.txt')).pcrs.branchesPerPcr).toEqual([
      { branches: 1, pcrs: 1 },
      { branches: 2, pcrs: 1 },
      { branches: 5, pcrs: 1 },
    ])
  })
})

describe('contentBalance: Fälle', () => {
  it('counts the cases, the deepest case below the wage type (in results) and the cases without parent', () => {
    // pcr-tree: ZB01 7 cases (ESG *, 1 with three wage types and two sub-cases, 2), ZB02–ZB04 one each,
    // ZB05 9 (down to `1 * * A`), ZB06 4, ZB07 4 of which `1 = <` and `/401 1` have no parent case
    expect(contentBalance(load('pcr-tree.fixed.txt')).cases).toEqual({ count: 27, maxDepth: 4, withoutParent: 2 })
  })

  it('counts only the valid (first read) occurrence of an ESG', () => {
    // ZE01: ESG * (`` and `0`), 1 (`` and `0`), 2, 3; ZE02: ESG 1 and 2; ZE03
    expect(contentBalance(load('esg-blocks.fixed.txt')).cases).toEqual({ count: 9, maxDepth: 1, withoutParent: 0 })
  })
})

describe('contentBalance: PCR → PCR-Ketten', () => {
  const pcrCall = (from: string, to: string): Call => ({
    from: { kind: 'pcr-line', pcr: from },
    to: { kind: 'pcr', name: to },
    source: { fileName: 'synthetic.txt', line: 1 },
    deactivated: false,
  })
  /** A Stand with the given PCR → PCR calls; every named PCR exists unless listed as missing. */
  const pcrGraph = (edges: [string, string][], missing: string[] = []): Stand => {
    const names = new Set(edges.flat().filter((n) => !missing.includes(n)))
    const pcr = (name: string): Pcr => ({
      name,
      text: '',
      lines: [],
      branches: [],
      source: { fileName: 'synthetic.txt', line: 1 },
      occurrences: [],
    })
    return {
      ...emptyStand(),
      pcrs: new Map([...names].map((n) => [n, pcr(n)])),
      calls: edges.map(([from, to]) => pcrCall(from, to)),
    }
  }

  it('gives the longest PCR → PCR chain and the PCRs calling themselves, stopping at a Rekursiver Aufruf like the PCR-Aufrufbaum', () => {
    // ZDP2 › ZDP3 › ZDP4; ZDPB › ZDP7 › ZDP8 › ZDP7 recursive; ZDP6 › ZDP6 recursive
    expect(contentBalance(load('diagram.fixed.txt')).pcrs).toMatchObject({
      maxChainDepth: 2,
      selfCalling: 1,
    })
  })

  it('takes the longest way through a cycle without running in circles', () => {
    // A › B › C › D › E; C › A is recursive on that path
    const stand = pcrGraph([
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'A'],
      ['C', 'D'],
      ['D', 'E'],
      ['E', 'E'],
    ])

    expect(contentBalance(stand).pcrs).toMatchObject({
      maxChainDepth: 4,
      selfCalling: 1,
    })
  })

  it('does not count a call of a Fehlendes Objekt as a level', () => {
    expect(
      contentBalance(
        pcrGraph(
          [
            ['A', 'B'],
            ['B', 'X'],
          ],
          ['X'],
        ),
      ).pcrs.maxChainDepth,
    ).toBe(1)
  })

  it('stays fast when many chains share their PCRs', () => {
    // A ladder of 40 levels, each level two PCRs calling both of the next level: 2^40 chains, 39 calls long.
    const level = (i: number) => [`L${i}`, `R${i}`]
    const edges = Array.from({ length: 39 }, (_, i) =>
      level(i).flatMap((a) => level(i + 1).map((b): [string, string] => [a, b])),
    ).flat()

    expect(contentBalance(pcrGraph(edges)).pcrs.maxChainDepth).toBe(39)
  })
})
