import { describe, expect, it } from 'vitest'
import { emptyStand, type Pcr, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { formatPcrBalance } from './format'
import { pcrBalance, type PcrBalance } from './pcr-balance'

const load = (...names: string[]) =>
  names.reduce((stand, name) => {
    const result = addExport(stand, fixture(name))
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    return result.stand
  }, emptyStand())

// ZI01 (ESG *, ****, 2 lines, printed twice), ZI02 (ESG 1 and 2, ****), ZI03 (ESG *, /101, /102, 1000
// with Unterfällen < and *, 5 lines), ZI04 (ESG *, **** and /101).
const balance = () => pcrBalance(load('pcr-balance.fixed.txt'))

describe('pcrBalance: Zeilen je PCR', () => {
  it('gives min, median, p90 and max of the lines per PCR, a PCR printed twice counting once', () => {
    // 2, 2, 5, 2
    expect(balance().linesPerPcr).toEqual({ min: 2, median: 2, p90: 5, max: 5 })
  })

  it('gives the 5 largest PCRs with lines and ESG branches: most lines first, then by name', () => {
    expect(balance().largestPcrs).toEqual([
      { name: 'ZI03', lines: 5, branches: 1 },
      { name: 'ZI01', lines: 2, branches: 1 },
      { name: 'ZI02', lines: 2, branches: 2 },
      { name: 'ZI04', lines: 2, branches: 1 },
    ])
  })

  it('keeps only the top 5', () => {
    const template = load('pcr-balance.fixed.txt').pcrs.get('ZI04')!
    const pcr = (name: string, lines: number): Pcr => ({
      ...template,
      name,
      lines: Array.from({ length: lines }, () => template.lines[0]),
    })
    const pcrs = [pcr('ZA', 1), pcr('ZB', 7), pcr('ZC', 3), pcr('ZD', 3), pcr('ZE', 9), pcr('ZF', 2), pcr('ZG', 3)]
    const stand: Stand = { ...emptyStand(), pcrs: new Map(pcrs.map((p) => [p.name, p])) }

    expect(pcrBalance(stand).largestPcrs.map((p) => `${p.name} ${p.lines}`)).toEqual(['ZE 9', 'ZB 7', 'ZC 3', 'ZD 3', 'ZG 3'])
  })
})

describe('pcrBalance: Lohnarten und ESG', () => {
  it('gives median and max of the distinct wage types per ESG branch', () => {
    // ZI01 *: 1, ZI02 1: 1, ZI02 2: 1, ZI03 *: 3, ZI04 *: 2
    expect(balance().wageTypesPerBranch).toEqual({ median: 1, max: 3 })
  })

  it('counts PCRs only with wage type **** and of those the ones only with ESG *', () => {
    expect(balance().onlyAllWageTypes).toEqual({ pcrs: 2, onlyAllEsg: 1 })
  })
})

describe('pcrBalance: PCR-Zeilen', () => {
  it('counts Folgezeilen, lines with a comment and lines without operation', () => {
    expect(balance().lines).toEqual({ followUp: 1, withComment: 1, withoutOperation: 1 })
  })
})

describe('pcrBalance: Operationen je Fall', () => {
  it('gives median, p99 and max of the operations per Fall, Folgezeilen included', () => {
    // ZI01 ****: 3 (with Folgezeile), ZI02 2: 0, all other eight Fälle: 1
    expect(balance().operationsPerCase).toEqual({ median: 1, p99: 3, max: 3 })
  })
})

describe('pcrBalance: leerer Stand', () => {
  it('gives no numbers where there is nothing to count', () => {
    expect(pcrBalance(emptyStand())).toEqual({
      linesPerPcr: undefined,
      largestPcrs: [],
      wageTypesPerBranch: undefined,
      onlyAllWageTypes: { pcrs: 0, onlyAllEsg: 0 },
      lines: { followUp: 0, withComment: 0, withoutOperation: 0 },
      operationsPerCase: undefined,
    })
  })
})

describe('formatPcrBalance', () => {
  it('prints the PCR-Innenstruktur as indented lines for accept:real', () => {
    const printed: PcrBalance = {
      linesPerPcr: { min: 1, median: 4.5, p90: 38, max: 1250 },
      largestPcrs: [
        { name: 'D010', lines: 1250, branches: 4 },
        { name: 'XW3', lines: 12, branches: 1 },
      ],
      wageTypesPerBranch: { median: 1.5, max: 2310 },
      onlyAllWageTypes: { pcrs: 4321, onlyAllEsg: 1 },
      lines: { followUp: 12345, withComment: 1, withoutOperation: 0 },
      operationsPerCase: { median: 2.5, p99: 11, max: 66 },
    }

    expect(formatPcrBalance(printed)).toEqual([
      '  Strukturbilanz – PCR-Innenstruktur:',
      '    Zeilen je PCR: min 1, Median 4,5, p90 38, max 1.250',
      '    Größte PCRs (Top 5): D010 1.250 Zeilen 4 Zweige, XW3 12 Zeilen 1 Zweig',
      '    Lohnarten je ESG-Zweig: Median 1,5, max 2.310',
      '    PCRs nur mit Lohnart ****: 4.321, davon nur mit ESG *: 1',
      '    Folgezeilen 12.345, Zeilen mit Kommentar 1, Zeilen ohne Operation 0',
      '    Operationen je Fall: Median 2,5, p99 11, max 66',
    ])
  })

  it('says „keine …“ where there is nothing to count', () => {
    expect(formatPcrBalance(pcrBalance(emptyStand()))).toEqual([
      '  Strukturbilanz – PCR-Innenstruktur:',
      '    Zeilen je PCR: keine PCRs',
      '    Größte PCRs (Top 5): keine',
      '    Lohnarten je ESG-Zweig: keine Zweige',
      '    PCRs nur mit Lohnart ****: 0, davon nur mit ESG *: 0',
      '    Folgezeilen 0, Zeilen mit Kommentar 0, Zeilen ohne Operation 0',
      '    Operationen je Fall: keine Fälle',
    ])
  })
})
