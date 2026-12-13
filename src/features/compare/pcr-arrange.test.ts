import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { arrangePcrDiff, collapsedAtStart } from './pcr-arrange'
import { comparePcrs } from './pcr-diff'

function standOf(name: string): Stand {
  const result = addExport(emptyStand(), fixture(name))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

const arranged = (name: string) =>
  arrangePcrDiff(
    comparePcrs(
      standOf('compare-pcr-base.fixed.txt').pcrs.get(name)!,
      standOf('compare-pcr-compare.fixed.txt').pcrs.get(name)!,
    ),
  )

describe('arrangePcrDiff: vereinigter Baum as shown', () => {
  it('shows the ESG and wage-type levels like the PCR-Ansicht, `****` last next to concrete Lohnarten', () => {
    const tree = arranged('ZWP1')
    expect(tree.esgLevel).toBe(true)
    expect(tree.branches.map((b) => [b.esg, b.wageTypeLevel])).toEqual([
      ['*', true],
      ['1', false],
      ['2', false],
    ])
    expect(tree.branches[0]?.wageTypes.map((wt) => [wt.wageType, wt.others])).toEqual([
      ['/101', false],
      ['/102', false],
      ['/103', false],
      ['/105', false],
      ['****', true],
    ])
  })

  it('hides both levels for a PCR with only ESG `*` and Lohnart `****`', () => {
    const tree = arranged('ZWP2')
    expect(tree.esgLevel).toBe(false)
    expect(tree.branches[0]?.wageTypeLevel).toBe(false)
  })
})

describe('collapsedAtStart: Klappung der Gegenüberstellung', () => {
  it('collapses only unveränderte entries without differences below, not below „Entscheidung geändert“', () => {
    expect([...collapsedAtStart(arranged('ZWP1'))]).toEqual(['/esg:*/la:/105', '/esg:*/la:/105/v:'])
  })

  it('collapses nothing when every entry with children differs', () => {
    expect(collapsedAtStart(arranged('ZWP2')).size).toBe(0)
  })
})
