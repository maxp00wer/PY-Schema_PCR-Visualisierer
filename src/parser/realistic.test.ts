import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport } from './index'

describe.each(['tab', 'fixed'])('addExport: realistic synthetic export (%s)', (variant) => {
  const fileName = `realistic.${variant}.txt`
  const result = addExport(emptyStand(), fixture(fileName))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  const { stand } = result

  it('yields plausible counts for all six overview groups', () => {
    expect(stand.exports).toHaveLength(1)
    expect(stand.mainSchemas).toEqual(['ZRAB', 'ZRZT'])
    expect([...stand.schemas.keys()]).toEqual(['ZRAB', 'ZRIN', 'ZRBR', 'ZRNE', 'ZRAU', 'ZRZT'])
    expect([...stand.pcrs.keys()]).toEqual([
      'ZR01',
      'ZR02',
      'ZR03',
      'ZR10',
      'ZR11',
      'ZR12',
      'ZR20',
      'ZR21',
      'ZR30',
      'ZR31',
      'ZR40',
    ])
    expect(stand.missing.map((m) => `${m.kind}:${m.name}`)).toEqual(['pcr:ZR29', 'schema:ZRUE'])
  })

  it('reports exactly one diagnosis of every kind, two missing objects', () => {
    const byKind = stand.diagnoses.map((d) => `${d.kind}:${d.sources[0].line}`).sort()
    expect(byKind).toEqual(
      [
        'conflict:38',
        'missing-object:42',
        'missing-object:47',
        'unclosed-bracket:43',
        'unknown-line:60',
        'unknown-operation:27',
      ].sort(),
    )
  })

  it('reads the header of the first page as export metadata', () => {
    expect(stand.exports[0]).toMatchObject({ date: '15.11.2026', title: 'Schemen und Rechenregeln drucken' })
    expect(stand.exports[0].schemaNames).toHaveLength(6)
    expect(stand.exports[0].pcrNames).toHaveLength(11)
  })
})
