import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type ExportFile } from '@/parser'
import { fixture } from '@/test/fixture'
import { callSites, operationHits, search, wageTypeHits, type CallSites, type HitList } from './xref'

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

  it('keeps a PCR „nicht aufgerufen“ when only a schema with the same name is called', () => {
    const stand = standOf(fixture('xref-name-clash.fixed.txt'))
    expect(callSites(stand, { kind: 'schema', name: 'ZXPN' }).sites).toHaveLength(1)
    expect(groups(operationHits(stand, 'ADDWT').list)).toEqual([['ZXPN', 'notCalled', [4]]])
  })

  it('is empty for an operation that is not in the Stand', () => {
    const hits = operationHits(base(), 'ZZZZZ')
    expect([hits.list.groups, hits.list.lineCount, hits.expanded]).toEqual([[], 0, true])
  })
})

/** Aufrufstellen as `[raw line, line number, deactivated, target]`. */
const sites = (result: CallSites) =>
  result.sites.map((s) => [
    s.text,
    s.source.line,
    s.deactivated,
    s.target.kind === 'schema-line' ? `${s.target.schema} ${s.target.lineNo}` : `${s.target.pcr}@${s.target.source.line}`,
  ])

describe('callSites: Aufrufstellen of a schema, a PCR or a Fehlendes Objekt', () => {
  it('lists both Aufrufstellen of a sub-schema called twice, in Stand order, with the calling Schemazeile as target', () => {
    const result = callSites(base(), { kind: 'schema', name: 'ZX20' })
    expect(result.main).toBe(false)
    expect(sites(result)).toEqual([
      ['ZX00 004 COPY  ZX20                    Nettoabrechnung aufrufen', 88, false, 'ZX00 004'],
      ['ZX00 005 COPY  ZX20                    Nettoabrechnung aufrufen', 92, false, 'ZX00 005'],
    ])
  })

  it('marks a deactivated Aufrufstelle', () => {
    expect(sites(callSites(base(), { kind: 'schema', name: 'ZX30' }))).toEqual([
      ['ZX00 002 COPY  ZX30                *   Deaktiviertes Unterschema', 8, true, 'ZX00 002'],
    ])
  })

  it('marks a Hauptschema, which has no Aufrufstelle', () => {
    const result = callSites(base(), { kind: 'schema', name: 'ZX00' })
    expect([result.main, result.sites]).toEqual([true, []])
  })

  it('lists a PCR called from a PCR line with the calling PCR line as target', () => {
    const result = callSites(base(), { kind: 'pcr', name: 'ZXP4' })
    expect(result.main).toBe(false)
    expect(sites(result)).toEqual([['ZXP3*/101         PADDWT *   PCY ZXP4', 30, false, 'ZXP3@30']])
  })

  it('lists a PCR called from a Schemazeile', () => {
    expect(sites(callSites(base(), { kind: 'pcr', name: 'ZXP1' }))).toEqual([
      ['ZX10 002 PIT   ZXP1 GEN                Verarbeitet und erzeugt', 14, false, 'ZX10 002'],
    ])
  })

  it('is empty for a PCR without Aufrufstelle in the Stand', () => {
    const result = callSites(base(), { kind: 'pcr', name: 'ZXPN' })
    expect([result.main, result.sites]).toEqual([false, []])
  })

  it('lists the Aufrufstellen of a Fehlendes Objekt', () => {
    expect(sites(callSites(base(), { kind: 'pcr', name: 'ZXPF' }))).toEqual([
      ['ZX00 006 PIT   ZXPF GEN                Fehlende PCR', 96, false, 'ZX00 006'],
    ])
  })

  it('does not mix up a schema and a PCR of the same name', () => {
    expect(callSites(base(), { kind: 'schema', name: 'ZXP4' }).sites).toEqual([])
  })
})

describe('search: Treffergruppen of the Suche', () => {
  const rank = () => standOf(fixture('xref-search-rank.fixed.txt'))
  /** Groups as `[id, names, total]`. */
  const found = (stand: Stand, text: string) => search(stand, text).map((g) => [g.id, g.hits.map((h) => h.name), g.total])
  const names = (stand: Stand, text: string, id: string) =>
    search(stand, text)
      .find((g) => g.id === id)
      ?.hits.map((h) => h.name)

  it('ranks exact name, then name starts with, then name contains (ignoring case)', () => {
    expect(names(rank(), 'zyp', 'pcrs')).toEqual(['ZYP', 'ZYP1', 'ZZYP'])
    expect(names(rank(), 'addwt', 'operations')).toEqual(['ADDWT', 'ADDWTE', 'QADDWT'])
  })

  it('finds schemas by their Kurztext, ranked after every name match', () => {
    expect(names(rank(), 'zy1', 'schemas')).toEqual(['ZY10', 'ZZY1', 'ZQ01'])
    expect(names(rank(), 'ZY10', 'schemas')).toEqual(['ZY10', 'ZQ01'])
    expect(found(base(), 'brutto')).toEqual([['schemas', ['ZX10'], 1]])
  })

  it('keeps the order of the Stand within one rank', () => {
    expect(names(base(), 'zx', 'schemas')).toEqual(['ZX00', 'ZX30', 'ZX10', 'ZX20'])
  })

  it('finds a Lohnart without its slash and ignores surrounding spaces', () => {
    expect(found(base(), '  101 ')).toEqual([['wageTypes', ['/101'], 1]])
  })

  it('returns the first 8 hits of a group and its total; all of them for a group shown in full', () => {
    expect(found(base(), '/1')).toEqual([
      ['wageTypes', ['/101', '/102', '/103', '/104', '/105', '/106', '/107', '/108'], 10],
    ])
    const all = search(base(), '/1', new Set(['wageTypes']))
    expect(all.map((g) => [g.hits.length, g.total])).toEqual([[10, 10]])
  })

  it('returns the groups in fixed order Schemen, PCRs, Lohnarten, Operationen, leaving out empty ones', () => {
    expect(search(base(), '1').map((g) => g.id)).toEqual(['schemas', 'pcrs', 'wageTypes'])
    expect(search(base(), 'a').map((g) => g.id)).toEqual(['schemas', 'operations'])
  })

  it('carries type, badge, name, text and the Detailauswahl it triggers', () => {
    const [schemas, pcrs, wageTypes] = search(base(), '1')
    expect(schemas.hits[0]).toEqual({
      kind: 'schema',
      badge: 'subSchema',
      name: 'ZX10',
      text: 'Bruttofindung',
      missing: false,
      selection: { kind: 'schema', name: 'ZX10' },
    })
    expect(pcrs.hits[0]).toMatchObject({ kind: 'pcr', badge: 'pcr', name: 'ZXP1', selection: { kind: 'pcr', name: 'ZXP1' } })
    expect(wageTypes.hits[0]).toEqual({
      kind: 'wage-type',
      badge: 'wageType',
      name: '/101',
      text: '',
      missing: false,
      selection: { kind: 'wage-type', name: '/101' },
    })
    expect(search(base(), 'zx00')[0].hits[0]).toMatchObject({ badge: 'schema', text: 'Querverweise Hauptschema' })
  })

  it('finds a Fehlendes Objekt with „fehlt“, after the PCRs of the Stand', () => {
    expect(names(base(), 'zxp', 'pcrs')?.slice(-2)).toEqual(['ZXP5', 'ZXPF'])
    expect(search(base(), 'zxpf')).toEqual([
      {
        id: 'pcrs',
        total: 1,
        hits: [
          {
            kind: 'pcr',
            badge: 'pcr',
            name: 'ZXPF',
            text: '',
            missing: true,
            selection: { kind: 'missing', objectKind: 'pcr', name: 'ZXPF' },
          },
        ],
      },
    ])
  })

  it('finds an unknown operation by its raw text', () => {
    expect(search(base(), 'qqq')).toEqual([
      {
        id: 'operations',
        total: 1,
        hits: [
          {
            kind: 'operation',
            badge: 'operation',
            name: 'QQQ77',
            text: '',
            missing: false,
            selection: { kind: 'operation', name: 'QQQ77' },
          },
        ],
      },
    ])
  })

  it('finds nothing for an empty text or only spaces', () => {
    expect(search(base(), '')).toEqual([])
    expect(search(base(), '   ')).toEqual([])
    expect(search(base(), 'nichtda')).toEqual([])
  })
})
