import { describe, expect, it } from 'vitest'
import { emptyStand, type Pcr, type PcrBranch, type PcrCase, type PcrWageType } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { arrangePcr, markedCase, orderedSubCases } from './arrange'

/** A case with the given variable key (Ergebnis = its last result) and sub-cases. */
function aCase(variableKey: string, subCases: PcrCase[] = [], withoutParent = false): PcrCase {
  return {
    variableKey,
    result: variableKey.split(' ').at(-1) ?? '',
    operations: [],
    comments: [],
    lines: [],
    subCases,
    withoutParent,
  }
}

const wageType = (name: string): PcrWageType => ({ wageType: name, cases: [aCase('')] })
const branch = (esg: string, ...wageTypes: string[]): PcrBranch => ({ esg, lines: [], wageTypes: wageTypes.map(wageType) })
const pcr = (...branches: PcrBranch[]): Pcr => ({
  name: 'ZT01',
  text: '',
  lines: [],
  branches,
  source: { fileName: 'x.txt', line: 1 },
  occurrences: [],
})

describe('arrangePcr: ESG and wage-type levels of the PCR-Ansicht', () => {
  it('hides the ESG level for a single branch with ESG `*`', () => {
    expect(arrangePcr(pcr(branch('*', '/101'))).esgLevel).toBe(false)
  })

  it('shows the ESG level for a single concrete ESG and for several branches', () => {
    expect(arrangePcr(pcr(branch('1', '/101'))).esgLevel).toBe(true)
    expect(arrangePcr(pcr(branch('*', '/101'), branch('1', '/101'))).esgLevel).toBe(true)
  })

  it('hides the wage-type level of a branch that only has `****`', () => {
    const [only] = arrangePcr(pcr(branch('*', '****'))).branches
    expect(only.wageTypeLevel).toBe(false)
    expect(only.wageTypes.map((wt) => [wt.wageType, wt.others])).toEqual([['****', false]])
  })

  it('puts `****` next to concrete wage types last as „alle übrigen“, the rest in print order', () => {
    const [arranged] = arrangePcr(pcr(branch('1', '****', '/101', '1000'))).branches
    expect(arranged.wageTypeLevel).toBe(true)
    expect(arranged.wageTypes.map((wt) => [wt.wageType, wt.others])).toEqual([
      ['/101', false],
      ['1000', false],
      ['****', true],
    ])
  })
})

describe('orderedSubCases: Unterfälle as shown', () => {
  it('keeps print order and puts the sub-case with Ergebnis `*` last', () => {
    const parent = aCase('', [aCase('*'), aCase('1'), aCase('2')])
    expect(orderedSubCases(parent).map((c) => c.variableKey)).toEqual(['1', '2', '*'])
  })

  it('puts a sub-case with Ergebnis `*` last even if it is a Fall ohne Elternfall', () => {
    const parent = aCase('', [aCase('1 *', [], true), aCase('2')])
    expect(orderedSubCases(parent).map((c) => c.variableKey)).toEqual(['2', '1 *'])
  })
})

describe('markedCase: the Fall of a Fundstelle in the PCR-Ansicht', () => {
  const pcrOf = (name: string) => {
    const result = addExport(emptyStand(), fixture('xref-search.fixed.txt'))
    if (result.status !== 'accepted') throw new Error(result.reason)
    const found = result.stand.pcrs.get(name)
    if (!found) throw new Error(name)
    return found
  }
  const at = (line: number) => ({ fileName: 'xref-search.fixed.txt', line })

  it('finds the Fall whose lines contain the Fundstelle, with the entries above it', () => {
    const marked = markedCase(arrangePcr(pcrOf('ZXP3')), at(30))
    expect(marked?.pcrCase.lines.map((l) => l.source.line)).toEqual([30])
    // Wage-type header /101 (the ESG level is hidden).
    expect(marked?.ancestors).toHaveLength(1)
  })

  it('marks the Fall a Folgezeile belongs to, with all its ancestors', () => {
    const marked = markedCase(arrangePcr(pcrOf('ZXP1')), at(19))
    expect(marked?.pcrCase.result).toBe('*')
    expect(marked?.pcrCase.lines.map((l) => l.source.line)).toEqual([18, 19])
    // Wage-type header /102 and the case of the wage type.
    expect(marked?.ancestors).toHaveLength(2)
    expect(marked?.ancestors.every((path) => marked.path.startsWith(`${path}/`))).toBe(true)
  })

  it('finds nothing for a line of another PCR or another file', () => {
    expect(markedCase(arrangePcr(pcrOf('ZXP1')), at(30))).toBeUndefined()
    expect(markedCase(arrangePcr(pcrOf('ZXP1')), { fileName: 'other.txt', line: 19 })).toBeUndefined()
  })
})
