import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = () => accepted(addExport(emptyStand(), fixture('short-pcr-lines.fixed.txt')))

describe('addExport: short PCR lines (unconverted export)', () => {
  it('reads lines ending before the line type as PCR lines without operations', () => {
    const { stand } = load()
    const zv03 = stand.pcrs.get('ZV03')!

    expect(zv03.lines).toHaveLength(3)
    expect(zv03.lines[1]).toMatchObject({
      pcr: 'ZV03',
      esg: '4',
      wageType: '****',
      variableKey: '*',
      seqNo: '',
      lineType: '',
      operations: [],
      comment: '',
      raw: 'ZV034*****',
      source: { line: 11 },
    })
    expect(stand.pcrs.get('ZW3')!.lines[1]).toMatchObject({ esg: '*', variableKey: '*', operations: [] })
  })

  it('keeps real foreign lines as unknown lines', () => {
    const { diagnoses } = load()

    expect(diagnoses.filter((d) => d.kind === 'unknown-line').map((d) => [d.sources[0].line, d.text])).toEqual([
      [18, 'Kurzer Fremdtext'],
      [19, '*** Listenende ***'],
      [23, 'SUMMEN1234'],
      [24, 'ABCDEFGHIJ'],
    ])
  })

  it('reads a short line only in the context of a PCR line with the same name', () => {
    const { stand } = load()

    expect(stand.pcrs.has('SUMM')).toBe(false)
    expect(stand.pcrs.has('ABCD')).toBe(false)
  })

  it('reads a short PCR line with a blank ESG', () => {
    const zb01 = load().stand.pcrs.get('ZB01')!

    expect(zb01.lines.map((l) => [l.source.line, l.esg, l.wageType, l.variableKey])).toEqual([
      [21, '', '****', ''],
      [22, '', '****', '*'],
    ])
  })

  it('keeps a short PCR name without its padding blanks', () => {
    const { stand } = load()

    expect([...stand.pcrs.keys()]).toEqual(['ZW3', 'ZV03', 'ZD01', 'ZB01'])
    expect(stand.pcrs.get('ZW3')!.lines.map((l) => l.pcr)).toEqual(['ZW3', 'ZW3', 'ZW3'])
    expect(stand.pcrs.get('ZW3')!.lines[0].raw).toBe('ZW3 *****         DOUTWPINWID')
  })

  it('assigns schema calls (structural and via known function) to the short-named PCR', () => {
    const { stand, diagnoses } = load()

    expect(
      stand.calls.filter((c) => c.to.name === 'ZW3').map((c) => [c.source.line, c.to.kind, c.to.name]),
    ).toEqual([
      [5, 'pcr', 'ZW3'],
      [16, 'pcr', 'ZW3'],
    ])
    expect(stand.missing).toEqual([])
    expect(diagnoses.filter((d) => d.kind === 'missing-object')).toEqual([])
  })

  it('ignores a single * directly after the last operation, also in column 80, and keeps it in the raw text', () => {
    const { stand, diagnoses } = load()
    const zd01 = stand.pcrs.get('ZD01')!
    const ops = (line: number) => zd01.lines[line].operations.map((o) => [o.name, o.operand, o.known])

    expect(ops(0)).toEqual([
      ['ADDWT', '*', true],
      ['ELIMI', 'Z', true],
      ['ZERO', '= N', true],
      ['ADDWT', '/001', true],
    ])
    expect(ops(1)).toHaveLength(6)
    expect(ops(1).at(-1)).toEqual(['ADDWT', '/003', true])
    expect(zd01.lines[1].raw).toHaveLength(80)
    expect(zd01.lines[1].raw.endsWith('ADDWT /003*')).toBe(true)
    expect(zd01.lines.map((l) => l.comment)).toEqual(['', ''])
    expect(diagnoses.filter((d) => d.kind === 'unknown-operation')).toEqual([])
  })
})
