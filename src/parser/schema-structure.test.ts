import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = (...names: string[]) =>
  names.reduce((stand, name) => accepted(addExport(stand, fixture(name))).stand, emptyStand())

describe('addExport: inline sub-schemas', () => {
  it('splits inline, nested sub-schemas and the return into the caller into separate, complete schemas', () => {
    const stand = load('subschema-nesting.fixed.txt')

    expect([...stand.schemas.keys()]).toEqual(['ZT10', 'ZT11', 'ZT12', 'ZT13'])
    const lineNos = (name: string) => stand.schemas.get(name)!.lines.map((l) => l.lineNo)
    expect(lineNos('ZT10')).toEqual(['001', '002', '003', '004'])
    expect(lineNos('ZT11')).toEqual(['001', '002', '003'])
    expect(lineNos('ZT12')).toEqual(['001', '002'])
    expect(lineNos('ZT13')).toEqual(['001', '002'])
    expect(stand.schemas.get('ZT11')!.lines[2].source).toEqual({ fileName: 'subschema-nesting.fixed.txt', line: 10 })
    expect(stand.schemas.get('ZT10')!.lines[3].source).toEqual({ fileName: 'subschema-nesting.fixed.txt', line: 14 })
    expect(stand.diagnoses).toEqual([])
  })

  it('records each COPY as a call with Fundstelle; a deactivated line gives a deactivated call', () => {
    const stand = load('subschema-nesting.fixed.txt')
    const file = 'subschema-nesting.fixed.txt'

    expect(stand.calls).toEqual([
      {
        from: { kind: 'schema-line', schema: 'ZT10', lineNo: '002' },
        to: { kind: 'schema', name: 'ZT11' },
        source: { fileName: file, line: 5 },
        deactivated: false,
      },
      {
        from: { kind: 'schema-line', schema: 'ZT11', lineNo: '002' },
        to: { kind: 'schema', name: 'ZT12' },
        source: { fileName: file, line: 7 },
        deactivated: false,
      },
      {
        from: { kind: 'schema-line', schema: 'ZT10', lineNo: '003' },
        to: { kind: 'schema', name: 'ZT13' },
        source: { fileName: file, line: 11 },
        deactivated: true,
      },
    ])
    expect(stand.schemas.has('ZT13')).toBe(true)
    expect(stand.missing).toEqual([])
  })
})

describe('addExport: main schemas', () => {
  it('determines the schemas without incoming call from a schema line as main schemas', () => {
    expect(load('subschema-nesting.fixed.txt').mainSchemas).toEqual(['ZT10'])
  })

  it('finds two main schemas in one Stand', () => {
    expect(load('two-main-schemas.fixed.txt').mainSchemas).toEqual(['ZT30', 'ZT40'])
  })

  it('recomputes the main schemas after every addition', () => {
    expect(load('two-main-schemas.fixed.txt', 'subschema-nesting.fixed.txt').mainSchemas).toEqual([
      'ZT30',
      'ZT40',
      'ZT10',
    ])
  })
})

describe('addExport: missing schemas', () => {
  const file = 'missing-schema.fixed.txt'

  it('turns a COPY on a schema that is in no export into a missing object with all its callers', () => {
    const stand = load(file)

    expect(stand.schemas.has('ZT29')).toBe(false)
    expect(stand.missing).toEqual([
      {
        kind: 'schema',
        name: 'ZT29',
        callers: [
          {
            from: { kind: 'schema-line', schema: 'ZT20', lineNo: '002' },
            to: { kind: 'schema', name: 'ZT29' },
            source: { fileName: file, line: 5 },
            deactivated: false,
          },
          {
            from: { kind: 'schema-line', schema: 'ZT20', lineNo: '003' },
            to: { kind: 'schema', name: 'ZT29' },
            source: { fileName: file, line: 6 },
            deactivated: true,
          },
        ],
      },
    ])
    expect(stand.mainSchemas).toEqual(['ZT20'])
  })

  it('reports one diagnosis „missing object“ per missing object, with every caller as Fundstelle', () => {
    const result = accepted(addExport(emptyStand(), fixture(file)))

    const expected = {
      kind: 'missing-object',
      severity: 'info',
      sources: [
        { fileName: file, line: 5 },
        { fileName: file, line: 6 },
      ],
      text: 'ZT20 002 COPY  ZT29                    Nicht exportiertes Unterschema',
      subject: 'ZT29',
    }
    expect(result.stand.diagnoses).toEqual([expected])
    expect(result.diagnoses).toEqual([expected])
  })
})

describe('addExport: brackets', () => {
  const file = 'brackets.fixed.txt'

  it('nests BLOCK, IF/ELSE/ENDIF and LPBEG/LPEND per schema', () => {
    const stand = load(file)

    expect(stand.schemas.get('ZT50')!.brackets).toEqual([
      {
        kind: 'block',
        start: 1,
        end: 9,
        children: [
          { kind: 'if', start: 2, else: 4, end: 8, children: [{ kind: 'loop', start: 5, end: 7, children: [] }] },
        ],
      },
    ])
  })

  it('ignores deactivated bracket lines', () => {
    const stand = load(file)

    expect(stand.schemas.get('ZT50')!.brackets).toHaveLength(1)
    expect(stand.diagnoses.filter((d) => d.subject === 'ZT50')).toEqual([])
  })

  it('reports an unclosed bracket and an end without start as „unclosed bracket“ warnings and keeps reading', () => {
    const result = accepted(addExport(emptyStand(), fixture(file)))

    expect(result.stand.schemas.get('ZT51')!.lines).toHaveLength(4)
    expect(result.stand.schemas.get('ZT51')!.brackets).toEqual([{ kind: 'block', start: 1, children: [] }])
    const expected = [
      {
        kind: 'unclosed-bracket',
        severity: 'warning',
        sources: [{ fileName: file, line: 21 }],
        text: 'ZT51 004 ENDIF                         Ende ohne Anfang',
        subject: 'ZT51',
      },
      {
        kind: 'unclosed-bracket',
        severity: 'warning',
        sources: [{ fileName: file, line: 19 }],
        text: 'ZT51 002 BLOCK BEG                     Nie geschlossen',
        subject: 'ZT51',
      },
    ]
    expect(result.diagnoses).toEqual(expected)
    expect(result.stand.diagnoses).toEqual(expected)
  })
})

describe('addExport: schema printed inline several times', () => {
  const file = 'schema-repeat.fixed.txt'
  const at = (line: number) => ({ fileName: file, line })

  it('merges an identical repetition silently: lines once, first Fundstelle authoritative, both occurrences', () => {
    const stand = load(file)
    const zt81 = stand.schemas.get('ZT81')!

    expect(zt81.lines.map((l) => [l.lineNo, l.source.line])).toEqual([
      ['001', 6],
      ['002', 7],
      ['003', 10],
    ])
    expect(zt81.source).toEqual(at(6))
    expect(zt81.occurrences).toEqual([at(6), at(12)])
    expect(stand.schemas.get('ZT80')!.lines.map((l) => l.lineNo)).toEqual(['001', '002', '003', '004', '005', '006'])
  })

  it('keeps the first of two differing repetitions and reports one conflict with both Fundstellen', () => {
    const { stand, diagnoses } = accepted(addExport(emptyStand(), fixture(file)))
    const zt82 = stand.schemas.get('ZT82')!

    expect(zt82.lines.map((l) => [l.lineNo, l.text])).toEqual([
      ['001', 'Fassung A'],
      ['002', ''],
    ])
    expect(zt82.occurrences).toEqual([at(18), at(21)])
    expect(diagnoses).toEqual([
      expect.objectContaining({ kind: 'conflict', severity: 'warning', subject: 'ZT82', sources: [at(18), at(21)] }),
    ])
    expect(diagnoses[0].text).toContain('Fassung B')
  })

  it('records the calls of a repeated schema only once (first occurrence)', () => {
    const stand = load(file)
    const calls = stand.calls.map((c) => [
      c.from.kind === 'schema-line' ? c.from.schema : c.from.pcr,
      c.to.name,
      c.source.line,
    ])

    expect(calls).toEqual([
      ['ZT80', 'ZT81', 5],
      ['ZT81', 'ZP80', 7],
      ['ZT80', 'ZT81', 11],
      ['ZT80', 'ZT82', 17],
      ['ZT80', 'ZT82', 20],
    ])
  })

  it('recognises a PCR line of exactly 19 characters (line type D without operation)', () => {
    const zp80 = load(file).pcrs.get('ZP80')!

    expect(zp80.lines[0]).toMatchObject({ raw: 'ZP80*****         D', lineType: 'D', operations: [], source: at(8) })
    expect(zp80.lines).toHaveLength(2)
    expect(zp80.occurrences).toEqual([at(8), at(14)])
  })
})
