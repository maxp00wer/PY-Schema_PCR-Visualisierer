import { describe, expect, it } from 'vitest'
import { emptyStand, type Operation } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult, generatedWageType } from './index'

describe('generatedWageType: the wage type an operation generates (Kennzeichen of the Operationstabelle)', () => {
  const op = (name: string, operand: string): Operation => ({ name, operand, known: true, raw: `${name} ${operand}` })

  it('is the concrete wage type in the operand of a writing operation', () => {
    expect(generatedWageType(op('ADDWT', '/266'))).toBe('/266')
    expect(generatedWageType(op('SUBWT', 'M300'))).toBe('M300')
  })

  it('is absent for non-writing operations, `*` and operands that are no wage type', () => {
    expect(generatedWageType(op('AMT', '/TSDIVI'))).toBeUndefined()
    expect(generatedWageType(op('ELIMI', '*'))).toBeUndefined()
    expect(generatedWageType(op('ADDWT', '*'))).toBeUndefined()
    expect(generatedWageType(op('ADDWT', '****'))).toBeUndefined()
    expect(generatedWageType({ name: 'QQQ12', operand: '', known: false, raw: 'QQQ12     ' })).toBeUndefined()
  })
})

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = () => accepted(addExport(emptyStand(), fixture('standard-operations.fixed.txt')))

describe('addExport: Operationstabelle with standard operations (unconverted export)', () => {
  const ops = (result: AddExportResult & { status: 'accepted' }, pcr: string, line: number) =>
    result.stand.pcrs.get(pcr)!.lines[line].operations.map((o) => [o.name, o.operand, o.known])

  it('recognises the international standard operations and separates their operands', () => {
    const result = load()

    expect(ops(result, 'ZS01', 0)).toEqual([
      ['TABLE', '508A', true],
      ['VARGB', 'MOLGA', true],
      ['VARST', 'RETRO', true],
      ['PAYTP', '?', true],
      ['TFLAG', '?', true],
      ['CMPER', '?', true],
    ])
    expect(ops(result, 'ZS01', 1)).toEqual([
      ['VALEN', '2', true],
      ['VAOFF', '0', true],
      ['SETIN', '*', true],
      ['APPL', 'RETR', true],
      ['ADXIT', '', true],
      ['RE510', 'PG-1', true],
    ])
    expect(ops(result, 'ZS01', 2)).toEqual([
      ['DIVID', 'ARR', true],
      ['MULTI', 'RNA', true],
      ['ROUND', '+100', true],
      ['SUBWT', 'M400', true],
      ['UPDTB', '', true],
      ['SETCU', '', true],
    ])
    expect(ops(result, 'ZS01', 3)).toEqual([
      ['RESET', 'R', true],
      ['WGTYP', '=M500', true],
      ['VWTCL', '83', true],
      ['OUTWP', 'INWID', true],
      ['OUTFP', 'PERID', true],
      ['ELIMI', 'Z', true],
    ])
  })

  it('lets the longest operation name win', () => {
    const result = load()

    expect(ops(result, 'ZS01', 4)).toEqual([
      ['PRINT', 'NOTE', true],
      ['SCOND', '', true],
      ['ADDWTS', 'M300', true],
      ['ADDWTE', 'M301', true],
      ['ADDWT', 'M302', true],
    ])
  })

  it('recognises the German country-specific operations', () => {
    const result = load()

    expect(ops(result, 'ZS02', 0)).toEqual([
      ['DST', '', true],
      ['DAV', '', true],
      ['DSVZR', '', true],
      ['DSVZV', '', true],
      ['DBAU', '', true],
      ['DSVS', '', true],
    ])
  })

  it('treats a field starting with " as the comment of the line', () => {
    const line = load().stand.pcrs.get('ZS02')!.lines[1]

    expect(line.operations.map((o) => o.name)).toEqual(['ADDWT'])
    expect(line.comment).toBe('Kommentar mit Anführungszeichen')
  })

  it('keeps a field starting with a blank as comment', () => {
    const line = load().stand.pcrs.get('ZS02')!.lines[2]

    expect(line.operations.map((o) => o.name)).toEqual(['ADDWT'])
    expect(line.comment).toBe('Kommentar mit Leerzeichen')
  })

  it('reports only the real customer operation as unknown', () => {
    const result = load()

    expect(result.diagnoses).toEqual([
      {
        kind: 'unknown-operation',
        severity: 'info',
        sources: [{ fileName: 'standard-operations.fixed.txt', line: 15 }],
        text: 'ZS02*****          QQQ12     ADDWT*',
        subject: 'QQQ12',
      },
    ])
  })

  it('marks the wage types written by ADDWTS, ADDWTE, ADDWT and SUBWT as generated in the xref index', () => {
    const { wageTypes } = load().stand.index
    const roles = (wageType: string) => wageTypes.get(wageType)?.map((h) => [h.role, h.pcr, h.source.line])

    expect(roles('M300')).toEqual([['generated', 'ZS01', 10]])
    expect(roles('M301')).toEqual([['generated', 'ZS01', 10]])
    expect(roles('M302')).toEqual([['generated', 'ZS01', 10]])
    expect(roles('M400')).toEqual([['generated', 'ZS01', 8]])
    expect(roles('M500')).toBeUndefined()
  })
})
