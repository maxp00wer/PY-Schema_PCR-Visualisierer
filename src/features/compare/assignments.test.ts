import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { changeList, compareStands, type Comparison } from './compare'
import { diagramMarksOf } from './diagram-marks'
import {
  addAssignment,
  assignmentCandidates,
  changeListWith,
  effectivePartner,
  removeAssignment,
  swapComparison,
} from './assignments'

function standOf(name: string): Stand {
  const result = addExport(emptyStand(), fixture(name))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

/** Paar „Kopie neben dem Original“: ZDV0 is a copy of ZV00 under a new name, next to the unchanged ZV00. */
const copy = (): Comparison =>
  compareStands(standOf('compare-copy-base.fixed.txt'), standOf('compare-copy-compare.fixed.txt'))

describe('changeListWith: Änderungsliste with the group Zuordnungen', () => {
  it('keeps the Änderungsliste of the Namenszuordnung: ZDV0 stays neu, the unchanged ZV00 is not listed', () => {
    const comparison = copy()
    const list = changeListWith(comparison, [{ kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' }])

    expect(list.schemas).toEqual(changeList(comparison).schemas)
    expect(list.schemas.find((e) => e.name === 'ZDV0')?.change).toBe('added')
    expect(list.schemas.some((e) => e.name === 'ZV00')).toBe(false)
    expect(list.pcrs).toEqual(changeList(comparison).pcrs)
  })

  it('counts the Abweichungen per Zuordnung: Zeilen of a schema, Fälle of a PCR', () => {
    const list = changeListWith(copy(), [
      { kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' },
      { kind: 'pcr', baseName: 'ZVP1', compareName: 'ZDP1' },
    ])

    // ZV00 → ZDV0: COM text changed, COPY ZV90 → COPY ZDV1 changed, COPY ZV95 neu.
    expect(list.assignments).toEqual([
      { kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0', differences: 3 },
      // ADDWT /101 → ADDWT /102: one Fall changed.
      { kind: 'pcr', baseName: 'ZVP1', compareName: 'ZDP1', differences: 1 },
    ])
  })
  it('does not count Nur-Text-Änderungen with „Nur Text ausblenden“', () => {
    const list = changeListWith(copy(), [{ kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' }], {
      hideTextOnly: true,
    })

    // The changed COM text leaves the count: COPY ZV90 → COPY ZDV1 geändert, COPY ZV95 neu.
    expect(list.assignments[0]?.differences).toBe(2)
  })
})

describe('effectivePartner: wirksamer Partner of an object of the Vergleichsstand', () => {
  it('is the manual partner of an object without partner over the name, else none', () => {
    const partnerOf = effectivePartner(copy(), [{ kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' }])

    expect(partnerOf('schema', 'ZDV0')).toBe('ZV00')
    expect(partnerOf('schema', 'ZDV1')).toBeUndefined()
    // Called objects are not assigned along with it.
    expect(partnerOf('pcr', 'ZDP1')).toBeUndefined()
    // A Zuordnung pairs objects of one Art only.
    expect(partnerOf('pcr', 'ZDV0')).toBeUndefined()
  })

  it('prefers the partner over the name to a manual partner', () => {
    const partnerOf = effectivePartner(copy(), [{ kind: 'schema', baseName: 'ZV00', compareName: 'ZV10' }])

    expect(partnerOf('schema', 'ZV10')).toBe('ZV10')
    expect(partnerOf('schema', 'ZV00')).toBe('ZV00')
  })

  it('is the first manual partner made if there are several', () => {
    const partnerOf = effectivePartner(copy(), [
      { kind: 'schema', baseName: 'ZV10', compareName: 'ZDV1' },
      { kind: 'schema', baseName: 'ZV00', compareName: 'ZDV1' },
    ])

    expect(partnerOf('schema', 'ZDV1')).toBe('ZV10')
  })
})

describe('addAssignment / removeAssignment: Zuordnen and Lösen', () => {
  const zdv0 = { kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' } as const
  const zdv1 = { kind: 'schema', baseName: 'ZV00', compareName: 'ZDV1' } as const

  it('gives one object two manual partners, each with its own Zahl der Abweichungen', () => {
    const comparison = copy()
    const assignments = addAssignment(addAssignment([], zdv0), zdv1)
    const list = changeListWith(comparison, assignments)

    expect(list.assignments.map((a) => [a.baseName, a.compareName])).toEqual([
      ['ZV00', 'ZDV0'],
      ['ZV00', 'ZDV1'],
    ])
    // ZDV1 (COM, PIT ZDP1 GEN) against ZV00 (COM, COPY ZV10, COPY ZV90, PIT ZVP1 GEN): 2 geändert, 2 entfernt.
    expect(list.assignments[1]?.differences).toBe(4)
    expect(effectivePartner(comparison, assignments)('schema', 'ZDV1')).toBe('ZV00')
  })

  it('does not add the same pair twice', () => {
    expect(addAssignment([zdv0], { ...zdv0 })).toEqual([zdv0])
  })

  it('„Lösen“ removes only that pair', () => {
    expect(removeAssignment([zdv0, zdv1], { ...zdv0 })).toEqual([zdv1])
  })
})

describe('assignmentCandidates: choice of „Zuordnen …“', () => {
  it('offers the objects of the same Art of the Ausgangsstand for a neues Objekt, sorted, without its partners', () => {
    const comparison = copy()
    expect(assignmentCandidates(comparison, [], { kind: 'schema', side: 'compare', name: 'ZDV0' })).toEqual([
      'ZV00',
      'ZV10',
      'ZV90',
      'ZV95',
    ])
    expect(
      assignmentCandidates(comparison, [{ kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' }], {
        kind: 'schema',
        side: 'compare',
        name: 'ZDV0',
      }),
    ).toEqual(['ZV10', 'ZV90', 'ZV95'])
    expect(assignmentCandidates(comparison, [], { kind: 'pcr', side: 'compare', name: 'ZDP1' })).toEqual(['ZVP1'])
  })

  it('offers the objects of the Vergleichsstand for an entferntes Objekt', () => {
    const reverse = compareStands(standOf('compare-copy-compare.fixed.txt'), standOf('compare-copy-base.fixed.txt'))
    expect(assignmentCandidates(reverse, [], { kind: 'pcr', side: 'base', name: 'ZDP1' })).toEqual(['ZVP1'])
    expect(assignmentCandidates(reverse, [], { kind: 'schema', side: 'base', name: 'ZDV0' })).toEqual([
      'ZV00',
      'ZV10',
      'ZV90',
      'ZV95',
    ])
  })
})

describe('diagramMarksOf with the wirksamen Partner', () => {
  it('marks the diagram root ZDV0 against its manual partner ZV00, not as neu as a whole', () => {
    const comparison = copy()
    const plain = diagramMarksOf(comparison).schema('ZDV0')
    expect(plain?.lines.every((l) => l?.change === 'added')).toBe(true)

    const marks = diagramMarksOf(
      comparison,
      effectivePartner(comparison, [{ kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' }]),
    ).schema('ZDV0')
    expect(marks?.baseName).toBe('ZV00')
    expect(marks?.lines).toEqual([
      { change: 'changed', textOnly: true },
      undefined,
      { change: 'changed', textOnly: false },
      { change: 'added', textOnly: false },
      undefined,
    ])
    // The called ZDV1 is not assigned along with it.
    expect(diagramMarksOf(comparison, effectivePartner(comparison, [])).schema('ZDV1')?.lines[0]?.change).toBe('added')
  })
})

describe('swapComparison: „Tauschen“', () => {
  it('turns neu into entfernt and vice versa, geändert stays, and keeps the Zuordnungen with swapped sides', () => {
    const comparison = copy()
    const before = changeListWith(comparison, [{ kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' }])
    expect(before.schemas.find((e) => e.name === 'ZDV0')).toMatchObject({ change: 'added', side: 'compare' })

    const swapped = swapComparison(comparison, [{ kind: 'schema', baseName: 'ZV00', compareName: 'ZDV0' }])
    expect(swapped.comparison.base).toBe(comparison.compare)
    expect(swapped.comparison.compare).toBe(comparison.base)
    expect(swapped.assignments).toEqual([{ kind: 'schema', baseName: 'ZDV0', compareName: 'ZV00' }])

    const after = changeListWith(swapped.comparison, swapped.assignments)
    expect(after.schemas.find((e) => e.name === 'ZDV0')).toMatchObject({ change: 'removed', side: 'base' })
    expect(after.pcrs.find((e) => e.name === 'ZDP1')).toMatchObject({ change: 'removed', side: 'base' })
    // Every Änderungsart turns to its counterpart; geändert stays.
    const kinds = (list: typeof before) =>
      Object.fromEntries([...list.schemas, ...list.pcrs].map((e) => [e.name, e.change]))
    const flip = { added: 'removed', removed: 'added', changed: 'changed', noncomparable: 'noncomparable' } as const
    expect(kinds(after)).toEqual(
      Object.fromEntries(Object.entries(kinds(before)).map(([name, change]) => [name, flip[change]])),
    )
    // The Zuordnung keeps its Abweichungen, from the other direction.
    expect(after.assignments).toEqual([{ kind: 'schema', baseName: 'ZDV0', compareName: 'ZV00', differences: 3 }])
  })
})
