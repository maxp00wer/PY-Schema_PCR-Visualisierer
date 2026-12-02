import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport } from './index'

/**
 * Acceptance of all corrections of #11 together: a synthetic export after the
 * pattern of the real D000 export (unconverted, Windows-1252, several pages).
 */
const FILE = 'd000-acceptance-windows-1252.fixed.txt'
const at = (line: number) => ({ fileName: FILE, line })

function load() {
  const result = addExport(emptyStand(), fixture(FILE))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const ofKind = (kind: string) => load().stand.diagnoses.filter((d) => d.kind === kind)

describe('addExport: overall D000-style acceptance export', () => {
  it('is a Windows-1252 file whose umlauts are decoded', () => {
    const bytes = fixture(FILE).bytes
    expect(() => new TextDecoder('utf-8', { fatal: true }).decode(bytes)).toThrow()

    const zd00 = load().stand.schemas.get('ZD00')!
    expect(zd00.text).toBe('Abnahme: Gesamt-Export für Hauptschema ZD00 (Größe wie D000)')
  })

  it('reads the schemas, PCRs and the header of the first page', () => {
    const { stand } = load()

    expect(stand.mainSchemas).toEqual(['ZD00'])
    expect([...stand.schemas.keys()]).toEqual(['ZD00', 'ZD10', 'ZD20'])
    expect([...stand.pcrs.keys()].sort()).toEqual(
      ['DS35', 'DV25', 'X312', 'XW3', 'ZE10', 'ZE11', 'ZE12', 'ZQ10', 'ZS10', 'ZV05'].sort(),
    )
    expect(stand.exports[0]).toMatchObject({ date: '01.12.2026', title: 'Schemen und Rechenregeln drucken' })
  })

  it('reports no conflicts', () => {
    expect(ofKind('conflict')).toEqual([])
  })

  it('reports no unclosed bracket', () => {
    expect(ofKind('unclosed-bracket')).toEqual([])
  })

  it('reports exactly one unknown line: the real foreign line', () => {
    expect(ofKind('unknown-line').map((d) => [d.sources[0].line, d.text])).toEqual([
      [96, 'Übertrag aus einer anderen Liste: Seite 7 von 9'],
    ])
  })

  it('reports no standard operation as unknown operation', () => {
    expect(ofKind('unknown-operation')).toEqual([])
  })

  it('reports only missing objects with clean names; every PCR of the export, also XW3, is present', () => {
    const { stand } = load()

    // IF Par1 names a PCR (known function); PDC and BAU are not printed in this export.
    expect(stand.missing.map((m) => `${m.kind}:${m.name}`)).toEqual([
      'pcr:PDC',
      'pcr:BAU',
      'pcr:D005',
      'pcr:XW13',
      'pcr:DPP1',
    ])
    for (const m of stand.missing) expect(m.name).toMatch(/^[A-Z0-9]{1,4}$/)
    for (const name of stand.pcrs.keys()) expect(stand.missing.map((m) => m.name)).not.toContain(name)
    expect(ofKind('missing-object').map((d) => d.subject)).toEqual(['PDC', 'BAU', 'D005', 'XW13', 'DPP1'])
  })

  it('reports nothing but the foreign line and the five missing PCRs', () => {
    expect(load().stand.diagnoses).toHaveLength(6)
  })

  it('merges every PCR with several ESG blocks into all lines of all ESG branches', () => {
    const { stand } = load()
    const branches = (name: string) =>
      stand.pcrs.get(name)!.branches.map((b) => [b.esg, b.lines.map((l) => l.source.line)])

    expect(branches('ZE10')).toEqual([
      ['*', [17, 18]],
      ['1', [20, 21, 22]],
      ['2', [24]],
      ['3', [26]],
    ])
    expect(stand.pcrs.get('ZE10')!.occurrences).toEqual([at(17), at(55), at(86)])
    expect(branches('XW3')).toEqual([
      ['*', [11, 12, 13]],
      ['1', [15]],
    ])
    expect(stand.pcrs.get('XW3')!.occurrences).toEqual([at(11), at(79)])
  })

  it('reads short PCR lines as decision tree nodes without operations', () => {
    const { stand } = load()

    expect(stand.pcrs.get('ZV05')!.lines.map((l) => [l.raw, l.operations.length])).toEqual([
      ['ZV054****         DVWTCL 83', 1],
      ['ZV054*****', 0],
      ['ZV054****3         AMT= BETRGADDWTI*', 2],
    ])
    expect(stand.pcrs.get('XW3')!.lines[1]).toMatchObject({ pcr: 'XW3', esg: '*', raw: 'XW3 ******', operations: [] })
  })

  it('takes the called PCR of PCY/GCY from positions 5-8 and keeps flag and suffix in the raw operation', () => {
    const { stand } = load()

    expect(
      stand.calls.filter((c) => c.from.kind === 'pcr-line').map((c) => [c.from.kind === 'pcr-line' && c.from.pcr, c.to.name]),
    ).toEqual([
      ['ZE10', 'ZE11'],
      ['ZE10', 'ZE12'],
      ['ZQ10', 'X312'],
      ['ZQ10', 'DV25'],
      ['ZQ10', 'D005'],
      ['ZQ10', 'DS35'],
      ['ZQ10', 'XW13'],
      ['ZQ10', 'DPP1'],
      ['ZQ10', 'XW3'],
    ])
    expect(stand.pcrs.get('ZQ10')!.lines[1].operations.map((o) => o.raw)).toEqual(['GCYGD005B ', 'GCYGDS35  '])
  })

  it('keeps a trailing * after the last operation in the raw text, not as operation', () => {
    const line = load().stand.pcrs.get('ZE10')!.branches[2].lines[0]

    expect(line.operations.map((o) => o.name)).toEqual(['ADDWT', 'ELIMI', 'ZERO', 'ADDWT', 'ADDWT', 'ADDWT'])
    expect(line.raw.endsWith('ADDWT /003*')).toBe(true)
  })

  it('knows the international and German standard operations', () => {
    const { stand } = load()
    const ops = (name: string) => stand.pcrs.get(name)!.lines.flatMap((l) => l.operations.map((o) => o.name))

    expect(ops('ZS10')).toEqual([
      ...['TABLE', 'VARGB', 'VARST', 'PAYTP', 'TFLAG', 'CMPER'],
      ...['VALEN', 'VAOFF', 'SETIN', 'APPL', 'ADXIT', 'PRE510'],
      ...['DSVZR', 'DBAU'],
      'ADDWTE',
    ])
    expect(ops('ZE12')).toEqual(['DST', 'DAV', 'DSVZR', 'DSVZV', 'DBAU', 'DSVS'])
    expect(stand.pcrs.get('ZS10')!.lines.map((l) => l.comment).slice(2)).toEqual([
      'Kommentar mit Anführungszeichen',
      'Kommentar mit Leerzeichen',
    ])
  })

  it('builds the inner bracket of the deactivated IF/ELSE with active ENDIF', () => {
    const zd10 = load().stand.schemas.get('ZD10')!
    const lineNo = (i: number | undefined) => (i === undefined ? undefined : zd10.lines[i].lineNo)

    expect(zd10.brackets.map((b) => [b.kind, lineNo(b.start), lineNo(b.end)])).toEqual([['if', '010', '012']])
  })
})
