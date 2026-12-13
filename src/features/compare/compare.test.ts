import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type ExportFile } from '@/parser'
import { fixture } from '@/test/fixture'
import { changeList, changeOf, compareStands, schemaDiffOf, type ChangeList } from './compare'

function standOf(...files: ExportFile[]): Stand {
  let stand = emptyStand()
  for (const file of files) {
    const result = addExport(stand, file)
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    stand = result.stand
  }
  return stand
}

const noise = () =>
  compareStands(
    standOf(fixture('compare-noise-base.fixed.txt')),
    standOf(fixture('compare-noise-compare-1.fixed.txt'), fixture('compare-noise-compare-2.fixed.txt')),
  )
const objects = () =>
  compareStands(standOf(fixture('compare-objects-base.fixed.txt')), standOf(fixture('compare-objects-compare.fixed.txt')))

/** Entries as `[name, Änderungsart]` per group. */
const entries = (list: ChangeList) => ({
  schemas: list.schemas.map((e) => [e.name, e.change]),
  pcrs: list.pcrs.map((e) => [e.name, e.change]),
})

describe('compareStands: Vergleich auf Objektebene', () => {
  it('finds „Keine Unterschiede“ despite other header, date, print order, reprints and split into two exports', () => {
    const list = changeList(noise())
    expect(entries(list)).toEqual({ schemas: [], pcrs: [] })
    expect(list.identical).toBe(true)
  })

  it('treats every object of equal Stände as unverändert', () => {
    const comparison = noise()
    expect(changeOf(comparison, 'compare', 'schema', 'ZN00')).toBe('unchanged')
    expect(changeOf(comparison, 'base', 'pcr', 'ZNP1')).toBe('unchanged')
    // Only in the second export of the Vergleichsstand.
    expect(changeOf(comparison, 'compare', 'pcr', 'ZNP2')).toBe('unchanged')
    expect(comparison.compare.missing).toEqual([])
    expect(comparison.compare.diagnoses.filter((d) => d.kind === 'conflict')).toEqual([])
  })

  it('determines neu, entfernt and geändert for schemas and PCRs', () => {
    const comparison = objects()
    expect(changeOf(comparison, 'compare', 'schema', 'ZC00')).toBe('changed')
    expect(changeOf(comparison, 'compare', 'schema', 'ZC40')).toBe('added')
    expect(changeOf(comparison, 'base', 'schema', 'ZC20')).toBe('removed')
    expect(changeOf(comparison, 'compare', 'schema', 'ZC10')).toBe('unchanged')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZCP1')).toBe('changed')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZCP3')).toBe('added')
    expect(changeOf(comparison, 'base', 'pcr', 'ZCP2')).toBe('removed')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZCP4')).toBe('unchanged')
  })

  it('answers only for objects of the given Stand', () => {
    const comparison = objects()
    expect(changeOf(comparison, 'base', 'schema', 'ZC40')).toBeUndefined()
    expect(changeOf(comparison, 'compare', 'pcr', 'ZCP2')).toBeUndefined()
  })

  it('does not pair a schema with a PCR of the same name', () => {
    const comparison = objects()
    expect(changeOf(comparison, 'base', 'schema', 'ZCX1')).toBe('removed')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZCX1')).toBe('added')
  })
})

describe('changeList: Änderungsliste', () => {
  it('groups schemas and PCRs, sorted geändert, neu, entfernt and then by name, without unveränderte Objekte', () => {
    const list = changeList(objects())
    expect(entries(list)).toEqual({
      schemas: [
        ['ZC00', 'changed'],
        ['ZC40', 'added'],
        ['ZC20', 'removed'],
        ['ZCX1', 'removed'],
      ],
      pcrs: [
        ['ZCP1', 'changed'],
        ['ZCP3', 'added'],
        ['ZCX1', 'added'],
        ['ZCP2', 'removed'],
      ],
    })
    expect(list.identical).toBe(false)
  })
})

describe('changeList: Zahlen der Schemen', () => {
  const schemas = () =>
    compareStands(standOf(fixture('compare-schema-base.fixed.txt')), standOf(fixture('compare-schema-compare.fixed.txt')))

  it('gives geänderte, neue and entfernte Zeilen per geändertem Schema and marks „nur Text“', () => {
    const list = changeList(schemas())
    expect(list.schemas.map((e) => [e.name, e.change, e.counts, e.textOnly])).toEqual([
      ['ZS00', 'changed', { changed: 4, added: 2, removed: 4 }, false],
      ['ZS10', 'changed', { changed: 1, added: 0, removed: 0 }, true],
    ])
  })

  it('offers the Gegenüberstellung of a pair, computed once per pair', () => {
    const comparison = schemas()
    const diff = schemaDiffOf(comparison, 'ZS00', 'ZS00')
    expect(diff?.counts).toEqual({ changed: 4, added: 2, removed: 4 })
    expect(schemaDiffOf(comparison, 'ZS00', 'ZS00')).toBe(diff)
    expect(schemaDiffOf(comparison, 'ZS00', 'ZZZZ')).toBeUndefined()
  })
})
