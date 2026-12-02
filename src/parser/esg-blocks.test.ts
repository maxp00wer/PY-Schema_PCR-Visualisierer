import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const FILE = 'esg-blocks.fixed.txt'
const MORE = 'esg-blocks-more.fixed.txt'
const at = (line: number, fileName = FILE) => ({ fileName, line })
const load = () => accepted(addExport(emptyStand(), fixture(FILE)))

describe('addExport: ESG blocks of a PCR within one export', () => {
  it('merges the blocks with ESG *, 1, 2, 3 into one PCR with four branches and all lines', () => {
    const ze01 = load().stand.pcrs.get('ZE01')!

    expect(ze01.branches.map((b) => [b.esg, b.lines.map((l) => l.source.line)])).toEqual([
      ['*', [6, 7]],
      ['1', [9, 10]],
      ['2', [12]],
      ['3', [14]],
    ])
    expect(ze01.lines.map((l) => l.source.line)).toEqual([6, 7, 9, 10, 12, 14])
  })

  it('counts a repeated print of all ESG blocks as a further occurrence, without conflict or duplicate lines', () => {
    const { stand } = load()
    const ze01 = stand.pcrs.get('ZE01')!

    expect(ze01.occurrences).toEqual([at(6), at(16)])
    expect(ze01.lines).toHaveLength(6)
    expect(stand.diagnoses.filter((d) => d.kind === 'conflict' && d.subject === 'ZE01')).toEqual([])
  })

  it('reports exactly one conflict with both Fundstellen when the same ESG comes again with differing lines; the first branch wins', () => {
    const { stand } = load()
    const ze02 = stand.pcrs.get('ZE02')!

    expect(stand.diagnoses.filter((d) => d.kind === 'conflict')).toEqual([
      {
        kind: 'conflict',
        severity: 'warning',
        sources: [at(26), at(30)],
        text: 'ZE021****          SUBWT*',
        subject: 'ZE02',
      },
    ])
    expect(ze02.branches.map((b) => [b.esg, b.lines.map((l) => l.source.line)])).toEqual([
      ['1', [26]],
      ['2', [28]],
    ])
    expect(ze02.occurrences).toEqual([at(26), at(30)])
  })

  it('takes PCR calls from the lines of every ESG branch, once', () => {
    const { stand } = load()

    expect(stand.calls.filter((c) => c.from.kind === 'pcr-line')).toEqual([
      { from: { kind: 'pcr-line', pcr: 'ZE01' }, to: { kind: 'pcr', name: 'ZE03' }, source: at(10), deactivated: false },
    ])
    expect(stand.index.operations.get('PCY')!.map((h) => h.source)).toEqual([at(10)])
  })

  it('reports an unknown operation once per PCR line, although the block is printed again', () => {
    const { stand } = load()

    expect(stand.diagnoses.filter((d) => d.kind === 'unknown-operation')).toEqual([
      expect.objectContaining({ subject: 'QQQ12', sources: [at(14)] }),
    ])
  })
})

describe('addExport: ESG blocks of a PCR across exports', () => {
  it('adds a new ESG to the branches, keeps an identical ESG as occurrence and reports a differing ESG as conflict', () => {
    const first = load().stand
    const result = accepted(addExport(first, fixture(MORE)))
    const ze01 = result.stand.pcrs.get('ZE01')!

    expect(ze01.branches.map((b) => [b.esg, b.lines.map((l) => l.source)])).toEqual([
      ['*', [at(6), at(7)]],
      ['1', [at(9), at(10)]],
      ['2', [at(12)]],
      ['3', [at(14)]],
      ['4', [at(8, MORE)]],
    ])
    expect(ze01.lines.map((l) => l.source)).toEqual(ze01.branches.flatMap((b) => b.lines.map((l) => l.source)))
    expect(ze01.occurrences).toEqual([at(6), at(16), at(5, MORE)])
    expect(result.diagnoses.filter((d) => d.kind === 'conflict')).toEqual([
      {
        kind: 'conflict',
        severity: 'warning',
        sources: [at(12), at(10, MORE)],
        text: 'ZE012****          SUBWT*',
        subject: 'ZE01',
      },
    ])
  })

  it('adds the calls of a new ESG branch, but not those of a repeated branch', () => {
    const first = load().stand
    const { stand } = accepted(addExport(first, fixture(MORE)))

    expect(stand.calls.filter((c) => c.from.kind === 'pcr-line').map((c) => [c.to.name, c.source])).toEqual([
      ['ZE03', at(10)],
      ['ZE04', at(8, MORE)],
    ])
    expect(stand.missing.map((m) => m.name)).toEqual(['ZE04'])
  })
})
