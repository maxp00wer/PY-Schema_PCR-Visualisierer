import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport } from './index'

/** Findings A–E of the first acceptance round of #11 (real D000 export). */
function load() {
  const result = addExport(emptyStand(), fixture('pcr-line-edge-cases.fixed.txt'))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const ofKind = (kind: string) => load().diagnoses.filter((d) => d.kind === kind)
const fields = (pcr: string) =>
  load().stand.pcrs.get(pcr)!.lines.map((l) => [l.source.line, l.esg, l.wageType, l.variableKey, l.lineType])

describe('addExport: PCR line edge cases from the real export', () => {
  it('A: reads a 9-character line (name, ESG, wage type) as PCR line, also as first line of a PCR', () => {
    expect(fields('ZFR4')).toEqual([[5, '*', '/5R4', '', '']])
    expect(fields('ZMOD')).toEqual([[8, '*', '****', '', '']])
    expect(load().stand.pcrs.get('ZFR4')!.lines[0].operations).toEqual([])
  })

  it('A: reads a PCR of short lines only that follows the block of its caller', () => {
    expect(fields('ZAT7')).toEqual([
      [28, '*', 'M010', '', ''],
      [29, '*', 'M020', '', ''],
    ])
  })

  it('B: reads a variable key ending in column 10', () => {
    expect(fields('Z02B')).toEqual([
      [10, '*', '****', 'N', ''],
      [11, '*', '****', 'R', ''],
    ])
  })

  it('C: reads line type * and the operations of the line', () => {
    const line = load().stand.pcrs.get('ZX01')!.lines[0]

    expect(line).toMatchObject({ esg: '1', wageType: '****', variableKey: '***', lineType: '*' })
    expect(line.operations.map((o) => [o.name, o.operand])).toEqual([
      ['NUM', '=KGENAU'],
      ['TABLE', '508A'],
      ['NUM', '*BTGSTD'],
      ['NUM', '*GASOLL'],
      ['NUM', '/GSDIVI'],
      ['NUM', '/KGENAU'],
    ])
  })

  it('D: a single * after the last operation followed by a comment is no operation', () => {
    const { stand } = load()
    const zblk = stand.pcrs.get('ZBLK')!.lines[0]
    const zppf = stand.pcrs.get('ZPPF')!.lines[0]

    expect(zblk.operations.map((o) => o.name)).toEqual(['ADDWT', 'DBAU'])
    expect(zblk.comment).toBe('BEITRAEGE NACH IT0012 DES MA')
    expect(stand.pcrs.get('ZBLK')!.lines[1]).toMatchObject({ comment: 'Kommentar direkt am Stern' })
    expect(stand.pcrs.get('ZBLK')!.lines[1].operations.map((o) => o.name)).toEqual(['ADDWT', 'DBAU'])
    expect(zppf.operations.map((o) => [o.name, o.operand])).toEqual([
      ['RTE', '=TSAP**'],
      ['RTE', '-TSAP01'],
      ['RTE', '-TSAP20'],
    ])
    expect(zppf.comment).toBe('SONSTIG BEZAHLTE ABW')
    expect(zppf.raw).toContain('RTE-TSAP20*')
  })

  it('E: knows the further standard operations; RE510 reads its operand', () => {
    const lines = load().stand.pcrs.get('ZOPS')!.lines

    expect(lines[0].operations.map((o) => [o.name, o.operand])).toContainEqual(['RE510', 'PG-1'])
    expect(lines[2]).toMatchObject({ lineType: 'P' })
    expect(lines[2].operations[0]).toMatchObject({ name: 'RE510', operand: 'T' })
    expect(lines.flatMap((l) => l.operations).every((o) => o.known)).toBe(true)
    expect(ofKind('unknown-operation')).toEqual([])
  })

  it('reports no missing object and only the real foreign line as unknown line', () => {
    const { stand } = load()

    expect(stand.missing).toEqual([])
    expect(ofKind('missing-object')).toEqual([])
    expect(ofKind('unknown-line').map((d) => [d.sources[0].line, d.text])).toEqual([[30, 'Seite 7 von 9: Uebertrag']])
  })
})
