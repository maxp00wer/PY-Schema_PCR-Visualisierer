import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type AddExportResult } from './index'
import { buildCaseTree } from './pcr-tree'

// Counts how often the Entscheidungsbaum is built (the real implementation still runs).
vi.mock('./pcr-tree', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./pcr-tree')>()
  return { ...actual, buildCaseTree: vi.fn((lines: Parameters<typeof actual.buildCaseTree>[0]) => actual.buildCaseTree(lines)) }
})
const buildCaseTreeSpy = vi.mocked(buildCaseTree)

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const SEP = '-'.repeat(80)
const header = (page: number) => [`01.12.2026   Schemen und Rechenregeln drucken   ${page}`, SEP, '']
const schemaLine = (no: number, pcr: string) =>
  `ZPER ${String(no).padStart(3, '0')} ${'PIT'.padEnd(5)} ${pcr.padEnd(4)} ${'GEN'.padEnd(4)}               Regel ${no}`

/** ESG `*` of ZT01: decision with a sub-case; `1 * A` has no parent case `1 *` („Fall ohne Elternfall“). */
const ESG_STAR = ['ZT01*****         DAMT?0', 'ZT01*****1       1 ADDWT1000', 'ZT01*****1 * A   1 ADDWT2000']
/** ESG `1` of ZT01. */
const ESG_1 = ['ZT011****         DAMT?0', 'ZT011****2       1 ADDWT3000']
/** ESG `*` of ZT01 differing from {@link ESG_STAR}: a conflict, its branch is dropped. */
const ESG_STAR_CONFLICT = ['ZT01*****         DAMT?0', 'ZT01*****1 * B   1 ADDWT4000']

/** An export calling ZT01 `prints` times; every call prints both ESG blocks again (as RPDASC00 does). */
function reprinted(prints: number, extra: string[][] = []): string {
  const lines = [...header(1)]
  for (let n = 1; n <= prints; n++) {
    lines.push(schemaLine(n, 'ZT01'), ...ESG_STAR, SEP, ...ESG_1, '')
    if (n % 4 === 0) lines.push(...header(n / 4 + 1))
  }
  extra.forEach((block, i) => lines.push(schemaLine(prints + i + 1, 'ZT01'), ...block, ''))
  return lines.join('\n')
}

const load = (text: string, stand: Stand = emptyStand(), name = 'reprint.fixed.txt') =>
  accepted(addExport(stand, { name, bytes: new TextEncoder().encode(text) }))

describe('addExport: Entscheidungsbaum once per ESG branch, not per print', () => {
  beforeEach(() => {
    buildCaseTreeSpy.mockClear()
  })

  it('builds the tree of each branch exactly once for a PCR printed 12 times', () => {
    const { stand } = load(reprinted(12))

    const zt01 = stand.pcrs.get('ZT01')!
    expect(zt01.occurrences).toHaveLength(12)
    expect(zt01.branches.map((b) => b.esg)).toEqual(['*', '1'])
    expect(buildCaseTreeSpy).toHaveBeenCalledTimes(2)
    expect(zt01.branches.map((b) => b.wageTypes[0].cases[0].subCases.map((c) => c.variableKey))).toEqual([
      ['1'],
      ['2'],
    ])
  })

  it('reports a case without parent once, only for the valid branch, not for reprints or a conflicting branch', () => {
    const { diagnoses } = load(reprinted(12, [ESG_STAR_CONFLICT]))

    expect(diagnoses.filter((d) => d.kind === 'case-without-parent')).toEqual([
      expect.objectContaining({ subject: 'ZT01', text: 'ZT01*****1 * A   1 ADDWT2000', sources: [{ fileName: 'reprint.fixed.txt', line: 7 }] }),
    ])
    expect(diagnoses.filter((d) => d.kind === 'conflict')).toHaveLength(1)
    expect(buildCaseTreeSpy).toHaveBeenCalledTimes(2)
  })

  it('gives a new branch from a further export its tree and keeps the trees of the existing branches', () => {
    const first = load(['', ...header(1), schemaLine(1, 'ZT01'), ...ESG_STAR].join('\n'), emptyStand(), 'first.fixed.txt')
    const existing = first.stand.pcrs.get('ZT01')!.branches[0]
    buildCaseTreeSpy.mockClear()

    const { stand } = load(reprinted(10), first.stand)

    const branches = stand.pcrs.get('ZT01')!.branches
    expect(branches.map((b) => b.esg)).toEqual(['*', '1'])
    expect(branches[0]).toBe(existing)
    expect(branches[1].wageTypes[0].cases[0].subCases.map((c) => c.variableKey)).toEqual(['2'])
    // The parsed export builds its own merged branches once each; reprints build none.
    expect(buildCaseTreeSpy).toHaveBeenCalledTimes(2)
  })
})
