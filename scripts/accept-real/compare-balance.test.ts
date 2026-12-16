import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { compareBalance } from './compare-balance'
import { formatCompareBalance } from './format'

const load = (...names: string[]): Stand =>
  names.reduce((stand, name) => {
    const result = addExport(stand, fixture(name))
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    return result.stand
  }, emptyStand())

describe('compareBalance: Vergleichsbilanz eines Paars', () => {
  it('finds „Keine Unterschiede“ for the same content with other Rauschen', () => {
    const balance = compareBalance(
      load('compare-noise-base.fixed.txt'),
      load('compare-noise-compare-1.fixed.txt', 'compare-noise-compare-2.fixed.txt'),
    )
    expect(balance.identical).toBe(true)
    expect(balance.schemas.counts).toEqual({ changed: 0, added: 0, removed: 0 })
    expect(formatCompareBalance(balance)[0]).toBe('  Vergleichsbilanz: Keine Unterschiede')
  })

  it('counts objects per Änderungsart and sums the Zahlen of the geänderten ones', () => {
    const balance = compareBalance(load('compare-schema-base.fixed.txt'), load('compare-schema-compare.fixed.txt'))
    expect(balance.identical).toBe(false)
    expect(balance.schemas.objects.changed).toBeGreaterThan(0)
    const { changed, added, removed } = balance.schemas.counts
    expect(changed + added + removed).toBeGreaterThan(0)
  })

  it('lists the object names per Änderungsart', () => {
    const balance = compareBalance(load('compare-objects-base.fixed.txt'), load('compare-objects-compare.fixed.txt'))
    expect(balance.schemas.names).toEqual({ changed: ['ZC00'], added: ['ZC40'], removed: ['ZC20', 'ZCX1'], noncomparable: [] })
    expect(balance.pcrs.names).toEqual({ changed: ['ZCP1'], added: ['ZCP3', 'ZCX1'], removed: ['ZCP2'], noncomparable: [] })
  })

  it('shows „Änderungen darunter“ at the Hauptschema when only an Unterschema differs', () => {
    const balance = compareBalance(load('compare-below-base.fixed.txt'), load('compare-below-compare.fixed.txt'))
    expect(balance.mainSchemas).toContainEqual({ name: 'ZB00', change: 'unchanged', below: true })
    expect(formatCompareBalance(balance)).toContain('    Hauptschema ZB00: unverändert, Änderungen darunter')
  })
})
