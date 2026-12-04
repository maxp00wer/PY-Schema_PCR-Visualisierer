import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = (name: string) => accepted(addExport(emptyStand(), fixture(name)))

describe('addExport: PCR lines (fixed-width export)', () => {
  it('collects the PCR blocks by name, including names with special characters', () => {
    const { stand } = load('pcr-lines.fixed.txt')

    expect([...stand.pcrs.keys()]).toEqual(['ZP01', '>ABH', '=AW;', 'ZP03'])
    expect(stand.exports[0].pcrNames).toEqual(['ZP01', '>ABH', '=AW;', 'ZP03'])
    expect(stand.schemas.get('ZT10')!.lines.map((l) => l.lineNo)).toEqual(['001', '002', '003', '004', '005', '006'])
  })

  it('reads every PCR line field: ESG, wage type, variable key, sequence number and line type', () => {
    const { stand } = load('pcr-lines.fixed.txt')
    const zp01 = stand.pcrs.get('ZP01')!

    expect(zp01.lines[0]).toMatchObject({
      pcr: 'ZP01',
      esg: '*',
      wageType: '****',
      variableKey: '',
      seqNo: '',
      lineType: 'D',
      comment: '',
      raw: 'ZP01*****         DAMT?0',
      source: { fileName: 'pcr-lines.fixed.txt', line: 6 },
    })
    expect(zp01.lines[1]).toMatchObject({ variableKey: '<', seqNo: '1', lineType: '' })
    expect(stand.pcrs.get('=AW;')!.lines[0]).toMatchObject({
      esg: '1',
      wageType: '/101',
      variableKey: 'AB CD',
      seqNo: 'A',
      lineType: 'P',
    })
    expect(stand.pcrs.get('>ABH')!.lines[2]).toMatchObject({ wageType: 'M100', seqNo: '2', lineType: 'Z' })
  })

  it('combines the ESG variants of one PCR into one PCR with several branches', () => {
    const { stand } = load('pcr-lines.fixed.txt')
    const abh = stand.pcrs.get('>ABH')!

    expect(abh.lines.map((l) => l.esg)).toEqual(['*', 'A', 'A'])
    expect(abh.branches.map((b) => [b.esg, b.lines.length])).toEqual([
      ['*', 1],
      ['A', 2],
    ])
  })

  it('splits operations by longest match, keeps control characters in the operand', () => {
    const { stand } = load('pcr-lines.fixed.txt')
    const ops = (pcr: string, line: number) =>
      stand.pcrs.get(pcr)!.lines[line].operations.map((o) => [o.name, o.operand, o.known])

    expect(ops('ZP01', 0)).toEqual([['AMT', '?0', true]])
    expect(ops('ZP01', 1)).toEqual([
      ['ZERO', '=', true],
      ['ADDWTE', '*', true],
    ])
    expect(ops('ZP01', 2)).toEqual([
      ['OUTWP', 'PERSB', true],
      ['AMT', '=', true],
      ['ADDWT', 'M100', true],
    ])
    expect(ops('ZP01', 3)).toEqual([
      ['NUM', '=&ZT01', true],
      ['ADDWT', '*', true],
    ])
    expect(ops('>ABH', 1)[0]).toEqual(['NUM', '?', true])
    expect(ops('>ABH', 2)).toEqual([['ADDWTI', 'M200', true]])
  })

  it('keeps a comment at the end of a line as comment and creates no operation for it', () => {
    const { stand } = load('pcr-lines.fixed.txt')
    const line = stand.pcrs.get('ZP01')!.lines[2]

    expect(line.comment).toBe('Kommentar am Zeilenende')
    expect(line.operations).toHaveLength(3)
  })

  it('keeps an unknown operation raw and reports it as hint', () => {
    const result = load('pcr-lines.fixed.txt')
    const line = result.stand.pcrs.get('ZP03')!.lines[0]

    expect(line.operations[0]).toEqual({ name: 'QQQ12', operand: '', known: false, raw: 'QQQ12     ' })
    expect(line.operations[1]).toMatchObject({ name: 'ADDWT', operand: '*', known: true })
    expect(result.diagnoses).toEqual([
      {
        kind: 'unknown-operation',
        severity: 'info',
        sources: [{ fileName: 'pcr-lines.fixed.txt', line: 22 }],
        text: 'ZP03*****          QQQ12     ADDWT*',
        subject: 'QQQ12',
      },
      // `=AW;` line 15: the variable key `AB CD` has no case `AB` (PROJ-3).
      {
        kind: 'case-without-parent',
        severity: 'info',
        sources: [{ fileName: 'pcr-lines.fixed.txt', line: 15 }],
        text: '=AW;1/101AB CD   APADDWT*',
        subject: '=AW;',
      },
    ])
  })

  it('merges an identical repetition of a PCR in one file silently, the first occurrence stays authoritative', () => {
    const result = load('pcr-lines.fixed.txt')
    const zp01 = result.stand.pcrs.get('ZP01')!

    expect(zp01.lines).toHaveLength(4)
    expect(zp01.source).toEqual({ fileName: 'pcr-lines.fixed.txt', line: 6 })
    expect(zp01.occurrences).toEqual([
      { fileName: 'pcr-lines.fixed.txt', line: 6 },
      { fileName: 'pcr-lines.fixed.txt', line: 17 },
    ])
    expect(result.diagnoses.map((d) => d.kind)).toEqual(['unknown-operation', 'case-without-parent'])
  })
})
