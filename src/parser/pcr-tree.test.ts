import { describe, expect, it } from 'vitest'
import { emptyStand, type PcrCase } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const FILE = 'pcr-tree.fixed.txt'
const load = (name = FILE) => accepted(addExport(emptyStand(), fixture(name)))
const at = (line: number) => ({ fileName: FILE, line })

/** The single top-level case of the only wage type of the only branch of a PCR. */
function rootCase(name: string): PcrCase {
  const pcr = load().stand.pcrs.get(name)!
  return pcr.branches[0].wageTypes[0].cases[0]
}

/** Outline of a case tree: variable key per case, sub-cases nested. */
type Outline = [string, Outline[]]
const outline = (c: PcrCase): Outline => [c.variableKey, c.subCases.map(outline)]

describe('addExport: Entscheidungsbaum of a PCR', () => {
  it('gives every ESG branch its wage types in printed order, each with its top-level case', () => {
    const zb01 = load().stand.pcrs.get('ZB01')!

    expect(zb01.branches.map((b) => [b.esg, b.wageTypes.map((w) => w.wageType)])).toEqual([
      ['*', ['****']],
      ['1', ['****', '/101', '1000']],
      ['2', ['****']],
    ])
    const tops = zb01.branches[1].wageTypes.map((w) => w.cases.map((c) => [c.variableKey, c.result, c.lines.map((l) => l.source.line)]))
    expect(tops).toEqual([[['', '', [8]]], [['', '', [9]]], [['', '', [10]]]])
  })

  it('nests cases below their parent case over 4 decision levels, sub-cases in printed order', () => {
    expect(outline(rootCase('ZB05'))).toEqual([
      '',
      [
        [
          '1',
          [
            [
              '1 *',
              [
                ['1 * *', [['1 * * *', []], ['1 * * A', []]]],
                ['1 * E', []],
              ],
            ],
            ['1 =', []],
          ],
        ],
        ['2', []],
      ],
    ])
  })

  it('gives every case its Ergebnis: the last result, empty for the top-level case', () => {
    const top = rootCase('ZB05')
    const one = top.subCases[0]
    const deepest = one.subCases[0].subCases[0].subCases[1]

    expect(top.result).toBe('')
    expect([one.result, one.subCases[0].result, one.subCases[1].result]).toEqual(['1', '*', '='])
    expect([deepest.variableKey, deepest.result]).toEqual(['1 * * A', 'A'])
  })

  it('reads multi-character results as one Ergebnis', () => {
    expect(rootCase('ZB06').subCases.map((c) => [c.variableKey, c.result])).toEqual([
      ['***', '***'],
      ['/108', '/108'],
      ['X*', 'X*'],
    ])
  })

  it('joins Folgezeilen 1, 2, A into one Operationsfolge in printed order, each operation with the Fundstelle of its line', () => {
    const xStar = rootCase('ZB06').subCases[2]

    expect(xStar.lines.map((l) => [l.seqNo, l.source.line])).toEqual([
      ['', 32],
      ['1', 33],
      ['2', 34],
      ['A', 35],
    ])
    expect(xStar.operations.map((o) => [o.name, o.operand, o.source.line])).toEqual([
      ['ADDWT', '*', 32],
      ['ELIMI', '*', 32],
      ['RESET', 'RA', 33],
      ['ADDWT', '/101', 33],
      ['ADDWT', '/102', 34],
      ['ADDWT', '/103', 35],
    ])
    expect(xStar.operations[0].source).toEqual(at(32))
  })

  it('keeps the comments of several lines of a case', () => {
    expect(rootCase('ZB06').subCases[2].comments).toEqual(['Erste Zeile', 'Zweite Folgezeile'])
  })

  it('keeps a case with only a comment and a case without any operation', () => {
    const top = rootCase('ZB05')
    const commentOnly = top.subCases[0].subCases[1]
    const noOperation = top.subCases[1]

    expect(commentOnly).toMatchObject({ variableKey: '1 =', operations: [], comments: ['DIVISION DURCH NULL'] })
    expect(noOperation).toMatchObject({ variableKey: '2', operations: [], comments: [], subCases: [] })
    expect(noOperation.lines.map((l) => l.source.line)).toEqual([27])
  })

  it('gives the Entscheidungsoperation (last operation) only for cases with sub-cases', () => {
    const top = rootCase('ZB05')
    const one = top.subCases[0]

    expect(top.decision).toMatchObject({ name: 'VWTCL', operand: '71', source: at(19) })
    expect(one.decision).toMatchObject({ name: 'AMT', operand: '?0', source: at(20) })
    expect(one.subCases[0].subCases[0].decision).toMatchObject({ name: 'PPPAR', operand: 'A' })
    // Leaves have operations but no decision.
    expect(one.subCases[0].subCases[1].operations).toHaveLength(2)
    expect(one.subCases[0].subCases[1].decision).toBeUndefined()
    expect(one.subCases[1].decision).toBeUndefined()
  })

  it('keeps the existing fields: lines, branch lines and operations unchanged', () => {
    const zb05 = load().stand.pcrs.get('ZB05')!

    expect(zb05.lines.map((l) => l.source.line)).toEqual([19, 20, 21, 22, 23, 24, 25, 26, 27])
    expect(zb05.branches[0].lines).toEqual(zb05.lines)
  })

  it('hangs a Fall ohne Elternfall below the nearest ancestor, keeping its full variable key and marking it', () => {
    const one = rootCase('ZB07').subCases[0]

    expect(outline(rootCase('ZB07'))).toEqual(['', [['1', [['1 = <', []]]]]])
    expect(one.withoutParent).toBe(false)
    expect(one.subCases[0]).toMatchObject({ variableKey: '1 = <', result: '<', withoutParent: true })
  })

  it('hangs a Fall ohne Elternfall directly below the wage type if no ancestor exists', () => {
    const wageType = load().stand.pcrs.get('ZB07')!.branches[0].wageTypes[1]

    expect(wageType.wageType).toBe('/401')
    expect(wageType.cases.map((c) => [c.variableKey, c.result, c.withoutParent])).toEqual([['1', '1', true]])
  })

  it('reports every Fall ohne Elternfall exactly once as info with its first line', () => {
    const { stand, diagnoses } = load()
    const found = stand.diagnoses.filter((d) => d.kind === 'case-without-parent')

    expect(found).toEqual([
      {
        kind: 'case-without-parent',
        severity: 'info',
        sources: [at(39)],
        text: 'ZB07*****1 = <     ADDWT /301',
        subject: 'ZB07',
      },
      {
        kind: 'case-without-parent',
        severity: 'info',
        sources: [at(40)],
        text: 'ZB07*/4011         ADDWT /402',
        subject: 'ZB07',
      },
    ])
    expect(diagnoses.filter((d) => d.kind === 'case-without-parent')).toEqual(found)
    expect(stand.diagnoses.map((d) => d.kind).sort()).toEqual([
      'case-without-parent',
      'case-without-parent',
      'missing-object',
      'unknown-operation',
    ])
  })

  it('reports a Fall ohne Elternfall of a branch already in the Stand only once', () => {
    const first = load()
    const again = accepted(addExport(first.stand, { ...fixture(FILE), name: 'copy.txt' }))

    expect(again.diagnoses.filter((d) => d.kind === 'case-without-parent')).toEqual([])
    expect(again.stand.diagnoses.filter((d) => d.kind === 'case-without-parent')).toHaveLength(2)
  })

  it('builds the tree of a conflicting ESG from the valid (first read) occurrence', () => {
    const { stand } = load('esg-blocks.fixed.txt')
    const esg1 = stand.pcrs.get('ZE02')!.branches.find((b) => b.esg === '1')!

    expect(stand.diagnoses.filter((d) => d.kind === 'conflict')).toHaveLength(1)
    expect(esg1.wageTypes[0].cases[0].operations.map((o) => o.name)).toEqual(['ADDWT'])
    expect(esg1.wageTypes[0].cases[0].lines.map((l) => l.source.line)).toEqual([26])
  })
})
