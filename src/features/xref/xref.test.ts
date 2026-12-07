import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type ExportFile } from '@/parser'
import { fixture } from '@/test/fixture'
import { operationHits, wageTypeHits, type HitList } from './xref'

function standOf(...files: ExportFile[]): Stand {
  let stand = emptyStand()
  for (const file of files) {
    const result = addExport(stand, file)
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    stand = result.stand
  }
  return stand
}

const base = () => standOf(fixture('xref-search.fixed.txt'))

/** Groups as `[pcr, state, line numbers]`. */
const groups = (list: HitList) => list.groups.map((g) => [g.pcr, g.state, g.hits.map((h) => h.source.line)])

describe('wageTypeHits: Fundstellenliste of a Lohnart', () => {
  it('separates the roles and groups per PCR: active in Stand order, then „nur über deaktivierte Aufrufe“, then „nicht aufgerufen“', () => {
    const hits = wageTypeHits(base(), '/101')
    expect(groups(hits.processed)).toEqual([
      ['ZXP1', 'active', [16]],
      ['ZXP3', 'active', [30]],
      ['ZXP6', 'onlyViaDeactivated', [11]],
      ['ZXPN', 'notCalled', [4]],
    ])
    expect(groups(hits.generated)).toEqual([
      ['ZXP1', 'active', [16]],
      ['ZXP4', 'active', [31]],
      ['ZXP6', 'onlyViaDeactivated', [11]],
    ])
  })

  it('counts the PCRs per role (Kopfzahlen)', () => {
    const hits = wageTypeHits(base(), '/101')
    expect([hits.processed.pcrCount, hits.generated.pcrCount]).toEqual([4, 3])
    expect([hits.processed.lineCount, hits.generated.lineCount]).toEqual([4, 3])
  })

  it('lists a Lohnart with only one role with an empty other role', () => {
    const processedOnly = wageTypeHits(base(), '/102')
    expect(groups(processedOnly.processed)).toEqual([['ZXP1', 'active', [17, 18, 19, 20]]])
    expect(processedOnly.generated.groups).toEqual([])
    const generatedOnly = wageTypeHits(base(), '/103')
    expect(generatedOnly.processed.groups).toEqual([])
    expect(groups(generatedOnly.generated)).toEqual([['ZXP1', 'active', [19]]])
  })

  it('starts expanded with at most 50 lines over both roles, collapsed with 51', () => {
    expect(wageTypeHits(base(), '9050').expanded).toBe(true)
    expect(wageTypeHits(base(), '9050').generated.lineCount).toBe(50)
    expect(wageTypeHits(base(), '9051').expanded).toBe(false)
    expect(wageTypeHits(base(), '9051').generated.lineCount).toBe(51)
    expect(wageTypeHits(base(), '/101').expanded).toBe(true)
  })

  it('shows the new Fundstelle after adding an export', () => {
    const hits = wageTypeHits(standOf(fixture('xref-search.fixed.txt'), fixture('xref-search-more.fixed.txt')), '/101')
    expect(hits.processed.groups.map((g) => [g.pcr, g.state])).toEqual([
      ['ZXP1', 'active'],
      ['ZXP3', 'active'],
      ['ZXP7', 'active'],
      ['ZXP6', 'onlyViaDeactivated'],
      ['ZXPN', 'notCalled'],
    ])
  })

  it('is empty for a wage type that is not in the Stand', () => {
    const hits = wageTypeHits(base(), 'Q999')
    expect([hits.processed.groups, hits.generated.groups, hits.expanded]).toEqual([[], [], true])
  })
})

describe('operationHits: Fundstellenliste of an Operation', () => {
  it('groups the lines per PCR: active in Stand order, then „nur über deaktivierte Aufrufe“, then „nicht aufgerufen“', () => {
    const hits = operationHits(base(), 'ADDWT')
    expect(groups(hits.list)).toEqual([
      ['ZXP1', 'active', [15, 16, 18, 19, 20]],
      ['ZXP2', 'active', [22, 23, 24, 25, 26, 27, 28]],
      ['ZXP3', 'active', [30]],
      ['ZXP4', 'active', [31]],
      ['ZXP5', 'active', [91]],
      ['ZXP6', 'onlyViaDeactivated', [11]],
      ['ZXPN', 'notCalled', [4]],
    ])
  })

  it('counts PCRs and lines (Kopfzahlen)', () => {
    const hits = operationHits(base(), 'ADDWT')
    expect([hits.list.pcrCount, hits.list.lineCount]).toEqual([7, 17])
  })

  it('starts expanded with at most 50 lines, collapsed with more', () => {
    expect(operationHits(base(), 'ADDWT').expanded).toBe(true)
    const many = operationHits(base(), 'ADDCU')
    expect([many.list.pcrCount, many.list.lineCount, many.expanded]).toEqual([2, 51, false])
  })

  it('marks an unknown operation (key = raw text), a known one not', () => {
    const unknown = operationHits(base(), 'QQQ77')
    expect([unknown.unknown, groups(unknown.list)]).toEqual([true, [['ZXP5', 'active', [91]]]])
    expect(operationHits(base(), 'ELIMI').unknown).toBe(false)
  })

  it('shows the new lines after adding an export', () => {
    const stand = standOf(fixture('xref-search.fixed.txt'), fixture('xref-search-more.fixed.txt'))
    expect(operationHits(stand, 'ADDWT').list.groups.map((g) => g.pcr)).toContain('ZXP7')
  })

  it('is empty for an operation that is not in the Stand', () => {
    const hits = operationHits(base(), 'ZZZZZ')
    expect([hits.list.groups, hits.list.lineCount, hits.expanded]).toEqual([[], 0, true])
  })
})
