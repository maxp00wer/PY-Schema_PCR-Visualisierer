import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, MAX_EXPORT_BYTES, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

/** Adds the fixtures one after another to an empty Stand. */
function loadAll(...names: string[]): Stand {
  return names.reduce((stand, name) => accepted(addExport(stand, fixture(name))).stand, emptyStand())
}

describe.each(['tab', 'fixed'])('addExport: merging several exports (%s)', (variant) => {
  const base = `merge-base.${variant}.txt`
  const identical = `merge-identical.${variant}.txt`

  it('merges overlapping identical schemas and PCRs silently and keeps every occurrence', () => {
    const first = loadAll(base)
    const result = accepted(addExport(first, fixture(identical)))
    const stand = result.stand

    expect(result.diagnoses).toEqual([])
    expect(stand.diagnoses).toEqual([])
    expect([...stand.schemas.keys()]).toEqual(['ZT60', 'ZT61'])
    expect([...stand.pcrs.keys()]).toEqual(['ZM01'])
    expect(stand.schemas.get('ZT60')!.occurrences).toEqual([
      { fileName: base, line: 4 },
      { fileName: identical, line: 7 },
    ])
    expect(stand.pcrs.get('ZM01')!.occurrences).toEqual([
      { fileName: base, line: 6 },
      { fileName: identical, line: 9 },
    ])
    expect(stand.exports.map((e) => e.fileName)).toEqual([base, identical])
    expect(stand.mainSchemas).toEqual(['ZT60', 'ZT61'])
  })

  it('keeps the first occurrence of a differing schema and PCR and reports a conflict with both Fundstellen', () => {
    const conflict = `merge-conflict.${variant}.txt`
    const first = loadAll(base)
    const result = accepted(addExport(first, fixture(conflict)))
    const stand = result.stand

    expect(stand.schemas.get('ZT60')!.lines.map((l) => l.text)).toEqual(
      first.schemas.get('ZT60')!.lines.map((l) => l.text),
    )
    expect(stand.schemas.get('ZT60')!.lines[2].text).toBe('Arbeitsplatzdaten')
    expect(stand.pcrs.get('ZM01')!.lines).toEqual(first.pcrs.get('ZM01')!.lines)

    const conflicts = stand.diagnoses.filter((d) => d.kind === 'conflict')
    expect(conflicts).toEqual([
      expect.objectContaining({
        severity: 'warning',
        subject: 'ZT60',
        sources: [
          { fileName: base, line: 4 },
          { fileName: conflict, line: 4 },
        ],
      }),
      expect.objectContaining({
        severity: 'warning',
        subject: 'ZM01',
        sources: [
          { fileName: base, line: 6 },
          { fileName: conflict, line: 6 },
        ],
        text: 'ZM01*****         DAMT?0',
      }),
    ])
    expect(result.diagnoses).toEqual(conflicts)
    // Calls of the ignored occurrence are not added a second time.
    expect(stand.calls).toEqual(first.calls)
  })

  it('adds a missing object when a later export contains it and removes it from the missing objects', () => {
    const first = loadAll(`missing-schema.${variant}.txt`)
    expect(first.missing.map((m) => m.name)).toEqual(['ZT29'])

    const result = accepted(addExport(first, fixture(`missing-schema-reload.${variant}.txt`)))
    const stand = result.stand

    expect(stand.schemas.has('ZT29')).toBe(true)
    expect(stand.missing).toEqual([])
    expect(stand.diagnoses.filter((d) => d.kind === 'missing-object')).toEqual([])
    expect(stand.mainSchemas).toEqual(['ZT20'])
    expect(result.diagnoses).toEqual([])
  })
})

describe('addExport: rejections already-loaded and too-large', () => {
  it('rejects a file with the same name and the same bytes as already loaded and leaves the Stand unchanged', () => {
    const stand = loadAll('merge-base.tab.txt')
    const snapshot = structuredClone(stand)

    expect(addExport(stand, fixture('merge-base.tab.txt'))).toEqual({ status: 'rejected', reason: 'already-loaded' })
    expect(stand).toEqual(snapshot)
  })

  it('accepts the same bytes under another name and another content under the same name', () => {
    const stand = loadAll('merge-base.tab.txt')

    expect(addExport(stand, { ...fixture('merge-base.tab.txt'), name: 'other.txt' }).status).toBe('accepted')
    expect(addExport(stand, { ...fixture('merge-conflict.tab.txt'), name: 'merge-base.tab.txt' }).status).toBe(
      'accepted',
    )
  })

  it('rejects a file larger than 20 MB without reading it and leaves the Stand unchanged', () => {
    const stand = loadAll('merge-base.tab.txt')
    const snapshot = structuredClone(stand)
    const bytes = new Uint8Array(MAX_EXPORT_BYTES + 1)

    expect(MAX_EXPORT_BYTES).toBe(20 * 1024 * 1024)
    expect(addExport(stand, { name: 'huge.txt', bytes })).toEqual({ status: 'rejected', reason: 'too-large' })
    expect(stand).toEqual(snapshot)
  })
})

describe('addExport: repeated objects across exports', () => {
  it.each(['brackets.tab.txt', 'pcr-lines.tab.txt'])(
    'does not report the bracket and operation findings of %s a second time when the same objects are loaded again',
    (name) => {
      const first = loadAll(name)
      const copy = { ...fixture(name), name: `copy-of-${name}` }
      const result = accepted(addExport(first, copy))

      expect(first.diagnoses.length).toBeGreaterThan(0)
      expect(result.diagnoses).toEqual([])
      expect(result.stand.diagnoses).toEqual(first.diagnoses)
    },
  )
})

describe('addExport: merging both download variants', () => {
  it('treats the same schema from a tab and a fixed-width export as identical', () => {
    const stand = loadAll('merge-base.tab.txt', 'merge-identical.fixed.txt')
    expect(stand.diagnoses).toEqual([])
  })
})
