import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { formatXrefBalance } from './format'
import { xrefBalance, type XrefBalance } from './xref-balance'

const load = (...names: string[]) =>
  names.reduce((stand, name) => {
    const result = addExport(stand, fixture(name))
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    return result.stand
  }, emptyStand())

// ZQ01 and ZQ02 active, ZQ03 only via a deactivated ACTIO, ZQ04 via PCY from ZQ03, ZQ05 not reachable
// (called from ZTQ2, which only the unreachable ZTQ1 calls).
const balance = () => xrefBalance(load('xref-balance.fixed.txt'))

describe('xrefBalance: Lohnarten', () => {
  it('splits the distinct wage types by the roles of their hits', () => {
    // verarbeitet 3000, 4000; erzeugt 3001, /101, 4001; beides 1000, 2000
    expect(balance().wageTypes).toEqual({ count: 7, onlyProcessed: 2, onlyGenerated: 3, both: 2 })
  })

  it('gives median, p90 and max of the Fundstellen (hits) per wage type', () => {
    // 1000: 3, 2000: 4, all five others: 1
    expect(balance().hitsPerWageType).toEqual({ median: 1, p90: 4, max: 4 })
  })

  it('gives the wage types with the most Fundstellen: most first, then by name', () => {
    expect(balance().mostHitWageTypes).toEqual([
      { name: '2000', count: 4 },
      { name: '1000', count: 3 },
      { name: '/101', count: 1 },
      { name: '3000', count: 1 },
      { name: '3001', count: 1 },
      { name: '4000', count: 1 },
      { name: '4001', count: 1 },
    ])
  })

  it('keeps only the top 10', () => {
    const hit = load('xref-balance.fixed.txt').index.wageTypes.get('3000')![0]
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']
    const stand: Stand = {
      ...emptyStand(),
      index: {
        ...emptyStand().index,
        wageTypes: new Map(names.map((name, i) => [name, Array.from({ length: (i % 4) + 1 }, () => hit)])),
      },
    }

    expect(xrefBalance(stand).mostHitWageTypes.map((w) => `${w.name} ${w.count}`)).toEqual([
      'D 4',
      'H 4',
      'L 4',
      'C 3',
      'G 3',
      'K 3',
      'B 2',
      'F 2',
      'J 2',
      'A 1',
    ])
  })
})

describe('xrefBalance: Operationen', () => {
  it('counts the distinct operations in the index', () => {
    expect(balance().operations).toBe(5)
  })

  it('gives median and max of the PCRs per operation, a PCR using it in several lines counting once', () => {
    // ADDWT: ZQ01 (three lines), ZQ05; ELIMI: ZQ01, ZQ02, ZQ04; SUBWT, PCY, ADDNA: one PCR each
    expect(balance().pcrsPerOperation).toEqual({ median: 1, max: 3 })
  })

  it('gives the operations in the most PCRs: most first, then by name', () => {
    expect(balance().mostUsedOperations).toEqual([
      { name: 'ELIMI', count: 3 },
      { name: 'ADDWT', count: 2 },
      { name: 'ADDNA', count: 1 },
      { name: 'PCY', count: 1 },
      { name: 'SUBWT', count: 1 },
    ])
  })
})

describe('xrefBalance: nur über deaktivierte Aufrufe erreichbar', () => {
  it('counts the hits with this flag per index part, not those of unreachable objects', () => {
    // Aufrufe: PCY ZQ04 from ZQ03 (not the calls from ZTQ1, ZTQ2); Operationen: SUBWT, PCY (ZQ03),
    // ADDNA, ELIMI (ZQ04); Lohnarten: 2000 (ZQ03), 3001 (ZQ03), /101 (ZQ04), not 4000, 4001 (ZQ05)
    expect(balance().onlyViaDeactivated).toEqual({ calls: 1, operations: 4, wageTypes: 3 })
  })
})

describe('xrefBalance: leerer Stand', () => {
  it('gives no numbers where there is nothing to count', () => {
    expect(xrefBalance(emptyStand())).toEqual({
      wageTypes: { count: 0, onlyProcessed: 0, onlyGenerated: 0, both: 0 },
      hitsPerWageType: undefined,
      mostHitWageTypes: [],
      operations: 0,
      pcrsPerOperation: undefined,
      mostUsedOperations: [],
      onlyViaDeactivated: { calls: 0, operations: 0, wageTypes: 0 },
    })
  })
})

describe('formatXrefBalance', () => {
  it('prints the Querverweis-Index as indented lines for accept:real', () => {
    const printed: XrefBalance = {
      wageTypes: { count: 2345, onlyProcessed: 1000, onlyGenerated: 1, both: 1344 },
      hitsPerWageType: { median: 2.5, p90: 40, max: 12000 },
      mostHitWageTypes: [
        { name: '/101', count: 12000 },
        { name: '1000', count: 1 },
      ],
      operations: 180,
      pcrsPerOperation: { median: 3.5, max: 4500 },
      mostUsedOperations: [
        { name: 'ADDWT', count: 4500 },
        { name: 'ELIMI', count: 2 },
      ],
      onlyViaDeactivated: { calls: 12, operations: 1234, wageTypes: 0 },
    }

    expect(formatXrefBalance(printed)).toEqual([
      '  Strukturbilanz – Querverweis-Index:',
      '    Lohnarten 2.345: nur verarbeitet 1.000, nur erzeugt 1, beides 1.344',
      '    Fundstellen je Lohnart: Median 2,5, p90 40, max 12.000',
      '    Lohnarten mit den meisten Fundstellen (Top 10): /101 12.000, 1000 1',
      '    Operationen 180, PCRs je Operation: Median 3,5, max 4.500',
      '    Operationen in den meisten PCRs (Top 10): ADDWT 4.500, ELIMI 2',
      '    Treffer nur über deaktivierte Aufrufe erreichbar: Aufrufe 12, Operationen 1.234, Lohnarten 0',
    ])
  })

  it('says „keine …“ where there is nothing to count', () => {
    expect(formatXrefBalance(xrefBalance(emptyStand()))).toEqual([
      '  Strukturbilanz – Querverweis-Index:',
      '    Lohnarten 0: nur verarbeitet 0, nur erzeugt 0, beides 0',
      '    Fundstellen je Lohnart: keine Lohnarten',
      '    Lohnarten mit den meisten Fundstellen (Top 10): keine',
      '    Operationen 0, PCRs je Operation: keine Operationen',
      '    Operationen in den meisten PCRs (Top 10): keine',
      '    Treffer nur über deaktivierte Aufrufe erreichbar: Aufrufe 0, Operationen 0, Lohnarten 0',
    ])
  })
})
