import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { generateD000Export as generate, name, PCRS, SUBSCHEMAS } from '@/test/d000-load'
import { changesBelowOf } from './changes-below'
import { changeList, compareStands } from './compare'
import { namePartner } from './diagram-marks'

function standOf(modified: boolean): Stand {
  const result = addExport(emptyStand(), { name: `compare-performance-${modified}.fixed.txt`, bytes: generate(modified) })
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

describe('Vergleich: performance', () => {
  it('compares two Stände the size of the real D000 incl. Änderungsliste and „Änderungen darunter“ in under 1 s', () => {
    const base = standOf(false)
    const compare = standOf(true)
    expect(base.schemas.size).toBe(SUBSCHEMAS + 1)
    expect([...base.schemas.values()].reduce((n, s) => n + s.lines.length, 0)).toBeGreaterThan(2_400)
    expect(base.pcrs.size).toBe(PCRS)
    expect([...base.pcrs.values()].reduce((n, p) => n + p.lines.length, 0)).toBeGreaterThan(8_000)

    const start = performance.now()
    const comparison = compareStands(base, compare)
    const list = changeList(comparison)
    const below = changesBelowOf(comparison, namePartner(comparison))
    const elapsed = performance.now() - start

    expect(list.identical).toBe(false)
    expect(list.schemas.some((e) => e.change === 'removed')).toBe(true)
    expect(list.pcrs.some((e) => e.change === 'added' && e.name === 'XNEU')).toBe(true)
    expect(list.pcrs.some((e) => e.decisionChanged)).toBe(true)
    expect(list.schemas.find((e) => e.name === name('Y', 0))?.counts?.added).toBe(2)
    expect(below.below('schema', 'ZPER')).toBe(true)
    expect(elapsed).toBeLessThan(1_000)
  })
})
