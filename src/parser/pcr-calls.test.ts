import { describe, expect, it } from 'vitest'
import { emptyStand, type Call, type Operation } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult, calledPcr } from './index'

describe('calledPcr: the PCR named by a PCY/GCY field', () => {
  const op = (raw: string): Operation => ({ name: raw.slice(0, 3), operand: raw.slice(3).trim(), known: true, raw })

  it('is only positions 5–8 without trailing blanks: flag and suffix stay in the raw text', () => {
    expect(calledPcr(op('GCY X312* '))).toBe('X312')
    expect(calledPcr(op('PCY DV25A '))).toBe('DV25')
    expect(calledPcr(op('GCYGD005B '))).toBe('D005')
    expect(calledPcr(op('PCY ZB0   '))).toBe('ZB0')
  })

  it('is absent for other operations and for a field without a PCR name', () => {
    expect(calledPcr({ name: 'ADDWT', operand: '/101', known: true, raw: 'ADDWT /101' })).toBeUndefined()
    expect(calledPcr(op('PCY       '))).toBeUndefined()
  })
})

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = (...names: string[]) =>
  names.reduce((stand, name) => accepted(addExport(stand, fixture(name))).stand, emptyStand())

const file = 'pcr-calls.fixed.txt'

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
        text: 'ZT60 004 ARPRV X    Y    ZP63          Ziel in Par3, ohne Block',
        subject: 'ZP63',
      },
      {
        kind: 'missing-object',
        severity: 'info',
        sources: [at(13), at(14)],
        text: 'ZT60 006 PIT   ZP69 GEN                Bekannte Funktion ohne Block',
        subject: 'ZP69',
      },
    ])
    expect(result.stand.diagnoses).toEqual(result.diagnoses)
  })
})

describe('addExport: PCR calls across exports', () => {
  it('fills a missing PCR when a later export contains it, and keeps calls of the first occurrence only', () => {
    const stand = load('pcr-calls.fixed.txt', 'pcr-calls-more.fixed.txt')
    expect(stand.missing.map((m) => m.name)).toEqual(['ZP63', 'ZP69'])
    // ZP62 is printed again in the second export (identically): its GCY call is not counted twice.
    expect(stand.calls.filter((c) => c.from.kind === 'pcr-line' && c.from.pcr === 'ZP62')).toHaveLength(1)
  })
})

describe('addExport: called PCR of PCY/GCY comes from positions 5–8 of the operation field', () => {
  const operandFile = 'pcr-call-operand.fixed.txt'

  it('calls the PCR named in positions 5–8, without flag (position 4) or suffix (position 9)', () => {
    const calls = load(operandFile).calls.filter((c) => c.from.kind === 'pcr-line')
    expect(calls.map((c) => [c.to.name, c.source.line])).toEqual([
      ['X312', 6],
      ['DV25', 6],
      ['D005', 7],
      ['DS35', 7],
      ['XW13', 8],
      ['DPP1', 8],
      ['XW3', 9],
    ])
  })

  it('reports missing PCRs only by positions 5–8 and none for PCRs in the Stand', () => {
    expect(load(operandFile).missing.map((m) => m.name)).toEqual(['D005', 'XW13', 'DPP1', 'XW3'])
  })

  it('keeps flag and suffix unchanged in the raw operation text', () => {
    const lines = load(operandFile).pcrs.get('ZQ01')?.lines ?? []
    expect(lines.map((l) => l.operations.map((op) => op.raw.trimEnd()))).toEqual([
      ['GCY X312*', 'PCY DV25A'],
      ['GCYGD005B', 'GCYGDS35'],
      ['PCY XW13', 'GCY DPP1'],
      ['PCY XW3'],
    ])
  })
})
