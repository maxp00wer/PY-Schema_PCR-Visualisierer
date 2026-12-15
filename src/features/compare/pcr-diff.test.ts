import { describe, expect, it } from 'vitest'
import { emptyStand, type Pcr, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { comparePcrs, type CaseDiff, type PcrDiff } from './pcr-diff'

function standOf(name: string): Stand {
  const result = addExport(emptyStand(), fixture(name))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

function pcrOf(stand: Stand, name: string): Pcr {
  const pcr = stand.pcrs.get(name)
  if (!pcr) throw new Error(`no PCR ${name}`)
  return pcr
}

function diffOf(name: string): PcrDiff {
  return comparePcrs(pcrOf(standOf('compare-pcr-base.fixed.txt'), name), pcrOf(standOf('compare-pcr-compare.fixed.txt'), name))
}

/** The Fall at ESG / Lohnart / Variablenargument. */
function caseAt(diff: PcrDiff, esg: string, wageType: string, variableKey: string): CaseDiff {
  const wt = diff.branches.find((b) => b.esg === esg)?.wageTypes.find((w) => w.wageType === wageType)
  const find = (cases: readonly CaseDiff[]): CaseDiff | undefined => {
    for (const c of cases) {
      if (c.variableKey === variableKey) return c
      const sub = find(c.subCases)
      if (sub) return sub
    }
    return undefined
  }
  const found = wt && find(wt.cases)
  if (!found) throw new Error(`no Fall ${esg} ${wageType} ${variableKey}`)
  return found
}

/** Operations of one side as raw text, trimmed. */
const ops = (c: CaseDiff, side: 'base' | 'compare') => c[side]?.operations.map((o) => o.raw.trim())

describe('comparePcrs: Gegenüberstellung einer PCR', () => {
  it('finds a neuen and an entfernten Fall', () => {
    const diff = diffOf('ZWP1')
    expect(caseAt(diff, '*', '****', '4').change).toBe('added')
    expect(caseAt(diff, '*', '****', '4').base).toBeUndefined()
    expect(ops(caseAt(diff, '*', '****', '4'), 'compare')).toEqual(['ADDWT /104', 'PCY ZWP4'])
    expect(caseAt(diff, '*', '****', '3').change).toBe('removed')
    expect(caseAt(diff, '*', '****', '3').compare).toBeUndefined()
  })

  it('marks a changed operand as geändert with the positions of the abweichenden Operationen', () => {
    const fall = caseAt(diffOf('ZWP1'), '*', '****', '2')
    expect(fall).toMatchObject({ change: 'changed', textOnly: false, decisionChanged: false })
    expect(ops(fall, 'base')).toEqual(['ADDWT /101'])
    expect(ops(fall, 'compare')).toEqual(['ADDWT /102'])
    expect(fall.changedOperations).toEqual({ base: [0], compare: [0] })
  })

  it('compares an unknown operation by its raw field', () => {
    const fall = caseAt(diffOf('ZWP1'), '*', '/101', '*')
    expect(fall).toMatchObject({ change: 'changed', textOnly: false })
    expect(fall.changedOperations).toEqual({ base: [0], compare: [0] })
  })

  it('marks a Fall with only another comment as „nur Text“', () => {
    const fall = caseAt(diffOf('ZWP1'), '*', '****', '*')
    expect(fall).toMatchObject({ change: 'changed', textOnly: true })
    expect(fall.changedOperations).toEqual({ base: [], compare: [] })
  })

  it('ignores another split of the Operationsfolge into Folgezeilen', () => {
    const fall = caseAt(diffOf('ZWP1'), '*', '/101', '<')
    expect(fall.change).toBe('unchanged')
    expect(fall.base?.lines).toHaveLength(1)
    expect(fall.compare?.lines).toHaveLength(2)
  })

  it('marks a changed Entscheidungsoperation as „Entscheidung geändert“, its equal Unterfälle stay unverändert', () => {
    const diff = diffOf('ZWP1')
    const fall = caseAt(diff, '*', '****', '')
    expect(fall).toMatchObject({ change: 'changed', decisionChanged: true })
    expect(fall.changedOperations).toEqual({ base: [0], compare: [0] })
    expect(caseAt(diff, '*', '****', '1').change).toBe('unchanged')
    expect(caseAt(diff, '*', '****', '1 <').change).toBe('unchanged')
    expect(diff.decisionChanged).toBe(true)
  })

  it('marks ESG-Zweige and Lohnarten that exist on one side only as a whole neu or entfernt', () => {
    const diff = diffOf('ZWP1')
    expect(diff.branches.map((b) => [b.esg, b.change])).toEqual([
      ['*', 'changed'],
      ['1', 'removed'],
      ['2', 'added'],
    ])
    expect(diff.branches[0]?.wageTypes.map((w) => [w.wageType, w.change])).toEqual([
      ['****', 'changed'],
      ['/101', 'changed'],
      ['/102', 'removed'],
      ['/103', 'added'],
      ['/105', 'unchanged'],
    ])
    expect(caseAt(diff, '1', '****', '').change).toBe('removed')
    expect(caseAt(diff, '2', '****', '').change).toBe('added')
  })

  it('orders the vereinigten Fälle like the Vergleichsstand, entfernte behind their predecessor', () => {
    const top = diffOf('ZWP1').branches[0]?.wageTypes[0]?.cases[0]
    expect(top?.subCases.map((c) => [c.variableKey, c.change])).toEqual([
      ['1', 'unchanged'],
      ['2', 'changed'],
      ['3', 'removed'],
      ['4', 'added'],
      ['*', 'changed'],
    ])
  })

  it('counts geänderte, neue and entfernte Fälle; „nur Text“ only if all differences are comments', () => {
    expect(diffOf('ZWP1')).toMatchObject({ counts: { changed: 4, added: 3, removed: 3 }, textOnly: false })
    expect(diffOf('ZWP2')).toMatchObject({
      counts: { changed: 1, added: 0, removed: 0 },
      textOnly: true,
      decisionChanged: false,
    })
  })
})

describe('comparePcrs: Zeilentypen', () => {
  const diff = () =>
    comparePcrs(
      pcrOf(standOf('compare-linetype-base.fixed.txt'), 'ZLP1'),
      pcrOf(standOf('compare-linetype-compare.fixed.txt'), 'ZLP1'),
    )

  it('marks a Fall as geändert if the Zeilentyp of a line changes, even with the same set of Zeilentypen', () => {
    expect(caseAt(diff(), '*', '****', '')).toMatchObject({ change: 'changed', textOnly: false })
  })

  it('ignores another split into Folgezeilen of the same Zeilentyp', () => {
    expect(caseAt(diff(), '*', '/101', '').change).toBe('unchanged')
  })
})
