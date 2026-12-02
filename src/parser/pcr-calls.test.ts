import { describe, expect, it } from 'vitest'
import { emptyStand, type Call } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = (...names: string[]) =>
  names.reduce((stand, name) => accepted(addExport(stand, fixture(name))).stand, emptyStand())

const file = 'pcr-calls.tab.txt'

const fromSchemaLine = (lineNo: string, pcr: string, line: number, deactivated = false): Call => ({
  from: { kind: 'schema-line', schema: 'ZT60', lineNo },
  to: { kind: 'pcr', name: pcr },
  source: { fileName: file, line },
  deactivated,
})

describe('addExport: calls on PCRs from schema lines', () => {
  it('detects a call via a known function (PIT) with the following PCR block', () => {
    expect(load(file).calls).toContainEqual(fromSchemaLine('002', 'ZP60', 5))
  })

  it('detects a call via an unknown customer function when the named PCR block follows directly (any parameter)', () => {
    expect(load(file).calls).toContainEqual(fromSchemaLine('003', 'ZP62', 8))
  })

  it('does not treat a following block as called when its name is in no parameter of the line', () => {
    const calls = load(file).calls.filter((c) => c.from.kind === 'schema-line' && c.to.name === 'ZP61')
    expect(calls).toEqual([])
  })
})

describe('addExport: calls from PCR to PCR (PCY/GCY)', () => {
  it('turns PCY and GCY into calls from the PCR line with its Fundstelle', () => {
    const calls = load(file).calls.filter((c) => c.from.kind === 'pcr-line')
    expect(calls).toEqual([
      {
        from: { kind: 'pcr-line', pcr: 'ZP60' },
        to: { kind: 'pcr', name: 'ZP61' },
        source: { fileName: file, line: 6 },
        deactivated: false,
      },
      {
        from: { kind: 'pcr-line', pcr: 'ZP62' },
        to: { kind: 'pcr', name: 'ZP65' },
        source: { fileName: file, line: 9 },
        deactivated: false,
      },
    ])
  })
})

describe('addExport: all calls of an export', () => {
  it('records every call with from, to, Fundstelle and deactivated flag in file order', () => {
    const pcrLine = (pcr: string, to: string, line: number): Call => ({
      from: { kind: 'pcr-line', pcr },
      to: { kind: 'pcr', name: to },
      source: { fileName: file, line },
      deactivated: false,
    })
    expect(load(file).calls).toEqual([
      fromSchemaLine('002', 'ZP60', 5),
      pcrLine('ZP60', 'ZP61', 6),
      fromSchemaLine('003', 'ZP62', 8),
      pcrLine('ZP62', 'ZP65', 9),
      fromSchemaLine('004', 'ZP63', 10),
      fromSchemaLine('005', 'ZP64', 11, true),
      fromSchemaLine('006', 'ZP69', 13),
      fromSchemaLine('007', 'ZP69', 14, true),
    ])
  })

  it('keeps a PCR called only from a deactivated schema line normally in the Stand', () => {
    const stand = load(file)
    expect([...stand.pcrs.keys()]).toEqual(['ZP60', 'ZP61', 'ZP62', 'ZP64'])
    expect(stand.missing.map((m) => m.name)).not.toContain('ZP64')
  })
})

describe('addExport: missing PCRs', () => {
  it('turns calls on PCRs that are in no export into missing objects with all callers', () => {
    const stand = load(file)
    expect(stand.missing.map((m) => [m.kind, m.name, m.callers.map((c) => c.source.line)])).toEqual([
      ['pcr', 'ZP65', [9]],
      ['pcr', 'ZP63', [10]],
      ['pcr', 'ZP69', [13, 14]],
    ])
  })

  it('reports one missing-object diagnosis per missing PCR with the raw line of the first caller', () => {
    const result = accepted(addExport(emptyStand(), fixture(file)))
    const at = (line: number) => ({ fileName: file, line })
    expect(result.diagnoses).toEqual([
      { kind: 'missing-object', severity: 'info', sources: [at(9)], text: 'ZP62*****          GCY ZP65', subject: 'ZP65' },
      {
        kind: 'missing-object',
        severity: 'info',
        sources: [at(10)],
        text: 'ZT60\t004\tARPRV\tX\tY\tZP63\t\t\tZiel in Par3, ohne Block',
        subject: 'ZP63',
      },
      {
        kind: 'missing-object',
        severity: 'info',
        sources: [at(13), at(14)],
        text: 'ZT60\t006\tPIT\tZP69\tGEN\t\t\t\tBekannte Funktion ohne Block',
        subject: 'ZP69',
      },
    ])
    expect(result.stand.diagnoses).toEqual(result.diagnoses)
  })
})

describe('addExport: PCR calls across exports', () => {
  it.each(['tab', 'fixed'])('%s: fills a missing PCR when a later export contains it, and keeps calls of the first occurrence only', (variant) => {
    const stand = load(`pcr-calls.${variant}.txt`, `pcr-calls-more.${variant}.txt`)
    expect(stand.missing.map((m) => m.name)).toEqual(['ZP63', 'ZP69'])
    // ZP62 is printed again in the second export (identically): its GCY call is not counted twice.
    expect(stand.calls.filter((c) => c.from.kind === 'pcr-line' && c.from.pcr === 'ZP62')).toHaveLength(1)
  })
})
