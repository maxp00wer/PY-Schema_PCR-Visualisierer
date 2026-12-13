import { describe, expect, it } from 'vitest'
import { sameSelection, swapSides, type Selection } from './selection'

const comparison: Selection = {
  kind: 'comparison',
  objectKind: 'schema',
  baseName: 'ZA00',
  compareName: 'ZB00',
  gapBefore: 3,
}

describe('swapSides: the Detailauswahl after „Tauschen“', () => {
  it('moves an object of the Vergleichsstand to the Ausgangsstand', () => {
    expect(swapSides({ kind: 'schema', name: 'ZA00' })).toEqual({ kind: 'schema', name: 'ZA00', side: 'base' })
    expect(swapSides({ kind: 'pcr', name: 'ZP01', side: 'compare' })).toEqual({ kind: 'pcr', name: 'ZP01', side: 'base' })
  })

  it('moves an object of the Ausgangsstand to the Vergleichsstand (the shown Stand, no side)', () => {
    expect(swapSides({ kind: 'schema-line', schema: 'ZA00', lineNo: '004', side: 'base' })).toEqual({
      kind: 'schema-line',
      schema: 'ZA00',
      lineNo: '004',
    })
  })

  it('swaps the names of a Gegenüberstellung and drops the place to scroll to', () => {
    expect(swapSides(comparison)).toEqual({
      kind: 'comparison',
      objectKind: 'schema',
      baseName: 'ZB00',
      compareName: 'ZA00',
      gapBefore: undefined,
    })
  })

  it('gives the original Detailauswahl back when swapped twice', () => {
    const selection: Selection = { kind: 'wage-type', name: '/101' }
    expect(sameSelection(swapSides(swapSides(selection)), selection)).toBe(true)
  })
})

describe('sameSelection: Stand and Gegenüberstellung', () => {
  it('treats a missing side as the Vergleichsstand', () => {
    expect(sameSelection({ kind: 'schema', name: 'ZA00' }, { kind: 'schema', name: 'ZA00', side: 'compare' })).toBe(true)
  })

  it('tells the same object of the two Stände apart', () => {
    expect(sameSelection({ kind: 'schema', name: 'ZA00', side: 'base' }, { kind: 'schema', name: 'ZA00' })).toBe(false)
    expect(sameSelection({ kind: 'pcr', name: 'ZP01' }, { kind: 'pcr', name: 'ZP01', side: 'base' })).toBe(false)
  })

  it('compares a Gegenüberstellung by object kind, both names and place to scroll to', () => {
    expect(sameSelection(comparison, { ...comparison })).toBe(true)
    expect(sameSelection(comparison, { ...comparison, objectKind: 'pcr' })).toBe(false)
    expect(sameSelection(comparison, { ...comparison, baseName: 'ZC00' })).toBe(false)
    expect(sameSelection(comparison, { ...comparison, compareName: 'ZC00' })).toBe(false)
    expect(sameSelection(comparison, { ...comparison, gapBefore: 4 })).toBe(false)
    expect(sameSelection(comparison, swapSides(comparison))).toBe(false)
  })
})
