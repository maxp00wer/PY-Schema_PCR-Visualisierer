import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type ExportFile } from '@/parser'
import { fixture } from '@/test/fixture'
import { changeList, changeOf, compareStands, pcrDiffOf, schemaDiffOf, type ChangeKind, type ChangeList } from './compare'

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

const unresolved = () => standOf(fixture('compare-unresolved-base.fixed.txt'))
const resolved = () => standOf(fixture('compare-unresolved-compare.fixed.txt'))

describe('compareStands: nicht vergleichbar', () => {
  it('marks an object that is a Fehlendes Objekt in the other Stand as nicht vergleichbar', () => {
    const comparison = compareStands(unresolved(), resolved())
    expect(changeOf(comparison, 'compare', 'schema', 'ZU10')).toBe('noncomparable')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZUP1')).toBe('noncomparable')
    // Called only by a deactivated Schemazeile: a deactivated call is a call.
    expect(changeOf(comparison, 'compare', 'schema', 'ZU20')).toBe('noncomparable')
  })

  it('continues nicht vergleichbar down the call tree, also through a GCY-Selbstaufruf', () => {
    const comparison = compareStands(unresolved(), resolved())
    expect(changeOf(comparison, 'compare', 'schema', 'ZU11')).toBe('noncomparable')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZUP2')).toBe('noncomparable')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZUP3')).toBe('noncomparable')
    expect(changeOf(comparison, 'compare', 'schema', 'ZU21')).toBe('noncomparable')
    expect(changeOf(comparison, 'compare', 'schema', 'ZU00')).toBe('unchanged')
  })

  it('lists only nicht vergleichbare entries for a Stand without against one with resolution, in both directions', () => {
    const schemas = [
      ['ZU10', 'noncomparable'],
      ['ZU11', 'noncomparable'],
      ['ZU20', 'noncomparable'],
      ['ZU21', 'noncomparable'],
    ]
    const pcrs = [
      ['ZUP1', 'noncomparable'],
      ['ZUP2', 'noncomparable'],
      ['ZUP3', 'noncomparable'],
    ]
    const forward = changeList(compareStands(unresolved(), resolved()))
    expect(entries(forward)).toEqual({ schemas, pcrs })
    expect(forward.schemas.every((e) => e.side === 'compare')).toBe(true)
    const backward = changeList(compareStands(resolved(), unresolved()))
    expect(entries(backward)).toEqual({ schemas, pcrs })
    expect(backward.pcrs.every((e) => e.side === 'base')).toBe(true)
  })

  const copyBase = () => standOf(fixture('compare-copy-base.fixed.txt'))
  const copyCompare = () => standOf(fixture('compare-copy-compare.fixed.txt'))

  it('keeps a new copy without caller and its new objects „neu“ when the Ausgangsstand is vollständig', () => {
    expect(entries(changeList(compareStands(copyBase(), copyCompare())))).toEqual({
      schemas: [
        ['ZDV0', 'added'],
        ['ZDV1', 'added'],
      ],
      pcrs: [['ZDP1', 'added']],
    })
  })

  it('makes the same objects „entfernt“ in the other direction', () => {
    expect(entries(changeList(compareStands(copyCompare(), copyBase())))).toEqual({
      schemas: [
        ['ZDV0', 'removed'],
        ['ZDV1', 'removed'],
      ],
      pcrs: [['ZDP1', 'removed']],
    })
  })
})

describe('compareStands: Objekte ohne erkannten Aufrufer', () => {
  const withUncalledPcr = () => standOf(fixture('compare-nocaller-base.fixed.txt'))
  const incomplete = () => standOf(fixture('compare-nocaller-incomplete.fixed.txt'))
  const complete = () => standOf(fixture('compare-nocaller-complete.fixed.txt'))

  it('marks an object without any caller as nicht vergleichbar if the other Stand has Fehlende Objekte', () => {
    expect(changeOf(compareStands(withUncalledPcr(), incomplete()), 'base', 'pcr', 'ZNP9')).toBe('noncomparable')
    expect(changeOf(compareStands(incomplete(), withUncalledPcr()), 'compare', 'pcr', 'ZNP9')).toBe('noncomparable')
  })

  it('keeps an object without any caller entfernt bzw. neu if the other Stand is vollständig', () => {
    expect(changeOf(compareStands(withUncalledPcr(), complete()), 'base', 'pcr', 'ZNP9')).toBe('removed')
    expect(changeOf(compareStands(complete(), withUncalledPcr()), 'compare', 'pcr', 'ZNP9')).toBe('added')
  })

  it('continues down the call tree from an object without caller, a GCY-Selbstaufruf is no caller', () => {
    // ZNP9 → PCY ZNP8, ZNP8 calls itself.
    expect(changeOf(compareStands(withUncalledPcr(), incomplete()), 'base', 'pcr', 'ZNP8')).toBe('noncomparable')
    expect(changeOf(compareStands(incomplete(), withUncalledPcr()), 'compare', 'pcr', 'ZNP8')).toBe('noncomparable')
    expect(changeOf(compareStands(withUncalledPcr(), complete()), 'base', 'pcr', 'ZNP8')).toBe('removed')
    expect(changeOf(compareStands(complete(), withUncalledPcr()), 'compare', 'pcr', 'ZNP8')).toBe('added')
  })

  it('keeps an object entfernt bzw. neu with one vergleichbaren and one nicht vergleichbaren caller', () => {
    expect(entries(changeList(compareStands(withUncalledPcr(), incomplete())))).toEqual({
      schemas: [
        ['ZN00', 'changed'],
        // Called from ZN00 (in both Stände) and from ZN10, which is nicht vergleichbar.
        ['ZN20', 'removed'],
        ['ZN10', 'noncomparable'],
      ],
      pcrs: [
        ['ZNP8', 'noncomparable'],
        ['ZNP9', 'noncomparable'],
      ],
    })
    expect(entries(changeList(compareStands(incomplete(), withUncalledPcr())))).toEqual({
      schemas: [
        ['ZN00', 'changed'],
        ['ZN20', 'added'],
        ['ZN10', 'noncomparable'],
      ],
      pcrs: [
        ['ZNP8', 'noncomparable'],
        ['ZNP9', 'noncomparable'],
      ],
    })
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

describe('changeList: Zahlen der PCRs', () => {
  const pcrs = () =>
    compareStands(standOf(fixture('compare-pcr-base.fixed.txt')), standOf(fixture('compare-pcr-compare.fixed.txt')))

  it('gives geänderte, neue and entfernte Fälle per geänderter PCR, „nur Text“ and „Entscheidung geändert“', () => {
    const list = changeList(pcrs())
    expect(list.pcrs.map((e) => [e.name, e.change, e.counts, e.textOnly, e.decisionChanged])).toEqual([
      ['ZWP1', 'changed', { changed: 4, added: 3, removed: 3 }, false, true],
      ['ZWP2', 'changed', { changed: 1, added: 0, removed: 0 }, true, false],
      ['ZWP4', 'added', undefined, undefined, undefined],
      ['ZWP3', 'removed', undefined, undefined, undefined],
    ])
  })

  it('offers the Gegenüberstellung of a PCR pair, computed once per pair', () => {
    const comparison = pcrs()
    const diff = pcrDiffOf(comparison, 'ZWP1', 'ZWP1')
    expect(diff?.counts).toEqual({ changed: 4, added: 3, removed: 3 })
    expect(pcrDiffOf(comparison, 'ZWP1', 'ZWP1')).toBe(diff)
    expect(pcrDiffOf(comparison, 'ZWP1', 'ZZZZ')).toBeUndefined()
  })
})

describe('changeList: „Nur Text ausblenden“', () => {
  const schemas = () =>
    compareStands(standOf(fixture('compare-schema-base.fixed.txt')), standOf(fixture('compare-schema-compare.fixed.txt')))
  const pcrs = () =>
    compareStands(standOf(fixture('compare-pcr-base.fixed.txt')), standOf(fixture('compare-pcr-compare.fixed.txt')))

  it('drops Nur-Text-Objekte and leaves Nur-Text-Zeilen out of the Zahlen', () => {
    const list = changeList(schemas(), { hideTextOnly: true })
    expect(list.schemas.map((e) => [e.name, e.change, e.counts, e.textOnly])).toEqual([
      ['ZS00', 'changed', { changed: 3, added: 2, removed: 4 }, false],
    ])
  })

  it('drops Nur-Text-PCRs and leaves Nur-Text-Fälle out of the Zahlen', () => {
    const list = changeList(pcrs(), { hideTextOnly: true })
    expect(list.pcrs.map((e) => [e.name, e.change])).toEqual([
      ['ZWP1', 'changed'],
      ['ZWP4', 'added'],
      ['ZWP3', 'removed'],
    ])
  })

  it('is a parameter, not a new Vergleich: the same Comparison answers both ways', () => {
    const comparison = schemas()
    expect(changeList(comparison, { hideTextOnly: true }).schemas).toHaveLength(1)
    expect(changeList(comparison).schemas).toHaveLength(2)
  })

  it('reads „Keine Unterschiede“ when only Nur-Text-Änderungen are left', () => {
    const comparison = schemas()
    // Only ZS10 (nur Text) is left once ZS00 counts as unverändert.
    const unchanged = (objects: ReadonlyMap<string, ChangeKind>) =>
      new Map([...objects].map(([key, change]) => [key, key === 'schema:ZS00' ? 'unchanged' : change] as const))
    const onlyText = {
      ...comparison,
      baseObjects: unchanged(comparison.baseObjects),
      compareObjects: unchanged(comparison.compareObjects),
    }
    expect(changeList(onlyText).identical).toBe(false)
    expect(changeList(onlyText, { hideTextOnly: true }).identical).toBe(true)
  })
})

describe('compareStands: Zeilentypen auf Objektebene', () => {
  it('marks a PCR as geändert if the Zeilentyp of a line changes, even with the same set of Zeilentypen', () => {
    const comparison = compareStands(
      standOf(fixture('compare-linetype-base.fixed.txt')),
      standOf(fixture('compare-linetype-compare.fixed.txt')),
    )
    expect(changeOf(comparison, 'compare', 'pcr', 'ZLP1')).toBe('changed')
  })
})
