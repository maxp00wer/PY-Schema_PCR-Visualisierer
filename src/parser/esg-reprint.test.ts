import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const FILE = 'esg-reprint.fixed.txt'
const at = (line: number) => ({ fileName: FILE, line })
const load = () => accepted(addExport(emptyStand(), fixture(FILE)))
const branches = (name: string) =>
  load().stand.pcrs.get(name)!.branches.map((b) => [b.esg, b.lines.map((l) => l.source.line)])

describe('addExport: a PCR printed again directly after its previous print', () => {
  it('counts an identical reprint of a single ESG block (after a dashed line) as a further occurrence, without duplicate lines', () => {
    const zr01 = load().stand.pcrs.get('ZR01')!

    expect(branches('ZR01')).toEqual([['*', [6, 7]]])
    expect(zr01.occurrences).toEqual([at(6), at(9)])
  })

  it('reports the unknown operation of a reprinted line only once', () => {
    const { diagnoses } = load()

    expect(diagnoses.filter((d) => d.kind === 'unknown-operation')).toEqual([
      expect.objectContaining({ subject: 'QQQ12', sources: [at(7)] }),
    ])
  })

  it('reports exactly one conflict when the reprint of the same ESG differs; the first print wins', () => {
    const { diagnoses } = load()

    expect(diagnoses.filter((d) => d.kind === 'conflict')).toEqual([
      {
        kind: 'conflict',
        severity: 'warning',
        sources: [at(12), at(14)],
        text: 'ZR02*****          ADDWT 2000',
        subject: 'ZR02',
      },
    ])
    expect(branches('ZR02')).toEqual([['*', [12]]])
  })

  it('does not duplicate a branch when only one ESG block of the PCR is printed again', () => {
    expect(branches('ZR03')).toEqual([
      ['*', [16]],
      ['1', [18]],
    ])
    expect(load().stand.pcrs.get('ZR03')!.occurrences).toEqual([at(16), at(20)])
  })

  it('keeps an ESG block continued on the next page as one print', () => {
    expect(branches('ZR04')).toEqual([['*', [22, 23, 28]]])
    expect(load().stand.pcrs.get('ZR04')!.occurrences).toEqual([at(22)])
  })

  it('recognises a reprint of the same ESG block after a page break as a further occurrence', () => {
    expect(branches('ZR05')).toEqual([['*', [30, 31]]])
    expect(load().stand.pcrs.get('ZR05')!.occurrences).toEqual([at(30), at(37)])
  })
})
