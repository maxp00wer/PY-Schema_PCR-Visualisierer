import { describe, expect, it } from 'vitest'
import { emptyStand, type PcrCase, type Stand } from '@/model'
import { addExport } from '@/parser'
import { callPathKey } from '@/features/schema-graph'
import { changeList, changeOf, compareStands } from '@/features/compare/compare'
import { EXAMPLE_COMPARE_EXPORTS, EXAMPLE_EXPORTS, EXAMPLE_START } from './example'

/** The Stand of the Beispiel (or its Vergleichsfassung), read by the gewöhnlichen Import. */
function exampleStand(exports = EXAMPLE_EXPORTS): Stand {
  let stand = emptyStand()
  for (const file of exports) {
    const result = addExport(stand, file)
    if (result.status !== 'accepted') throw new Error(`${file.name}: rejected (${result.reason})`)
    stand = result.stand
  }
  return stand
}

const allCases = (cases: readonly PcrCase[]): PcrCase[] => cases.flatMap((c) => [c, ...allCases(c.subCases)])

describe('Beispiel', () => {
  const stand = exampleStand()

  it('is read by the gewöhnlichen Import without any Diagnose or Fehlendes Objekt', () => {
    expect(stand.exports.length).toBeGreaterThan(0)
    expect(stand.diagnoses).toEqual([])
    expect(stand.missing).toEqual([])
  })

  it('has one Hauptschema, 4–5 Unterschemen and about 10 PCRs, all in the customer namespace', () => {
    expect(stand.mainSchemas).toEqual(['ZABR'])
    expect(stand.schemas.size - 1).toBeGreaterThanOrEqual(4)
    expect(stand.schemas.size - 1).toBeLessThanOrEqual(5)
    expect(stand.pcrs.size).toBeGreaterThanOrEqual(8)
    expect(stand.pcrs.size).toBeLessThanOrEqual(12)
    for (const name of [...stand.schemas.keys(), ...stand.pcrs.keys()]) expect(name).toMatch(/^[YZ]/)
  })

  it('stays within 80 columns per line', () => {
    for (const file of EXAMPLE_EXPORTS) {
      const lines = new TextDecoder().decode(file.bytes).split(/\r?\n/)
      for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(80)
    }
  })

  it('ends its lines with CRLF like a real download (docs/rpdasc00-format.md), also the Vergleichsfassung', () => {
    for (const file of [...EXAMPLE_EXPORTS, ...EXAMPLE_COMPARE_EXPORTS]) {
      const text = new TextDecoder().decode(file.bytes)
      expect(text, file.name).toContain('\r\n')
      expect(text.replaceAll('\r\n', ''), file.name).not.toMatch(/[\r\n]/)
    }
  })

  it('has a deactivated Schemazeile in the Hauptschema', () => {
    expect(stand.schemas.get('ZABR')!.lines.some((l) => l.deactivated)).toBe(true)
  })

  it('has a Lohnart found in several PCRs (Grundgehalt M100)', () => {
    const hits = stand.index.wageTypes.get('M100') ?? []
    expect(new Set(hits.map((h) => h.pcr)).size).toBeGreaterThanOrEqual(3)
  })

  it('has PCRs with decisions and Unterfälle, and one with several ESG-Zweige', () => {
    const withSubCases = [...stand.pcrs.values()].filter((pcr) =>
      pcr.branches.some((b) => b.wageTypes.some((w) => allCases(w.cases).some((c) => c.subCases.length > 0))),
    )
    expect(withSubCases.length).toBeGreaterThanOrEqual(2)
    expect([...stand.pcrs.values()].some((pcr) => pcr.branches.length > 1)).toBe(true)
  })

  it('starts with the diagram of the Hauptschema and exactly one active Unterschema-Aufruf expanded', () => {
    expect(EXAMPLE_START.root).toEqual({ kind: 'schema', name: 'ZABR' })
    expect(EXAMPLE_START.expanded.size).toBe(1)
    const subschemaCalls = stand.calls.filter(
      (c) => c.from.kind === 'schema-line' && c.from.schema === 'ZABR' && c.to.kind === 'schema' && !c.deactivated,
    )
    const keys = subschemaCalls.map((c) =>
      c.from.kind === 'schema-line'
        ? callPathKey([{ from: { kind: 'schema-line', schema: c.from.schema, lineNo: c.from.lineNo }, to: c.to }])
        : '',
    )
    expect(keys).toContain([...EXAMPLE_START.expanded][0])
  })
})

describe('Vergleichsfassung des Beispiels', () => {
  const compare = exampleStand(EXAMPLE_COMPARE_EXPORTS)
  const comparison = compareStands(exampleStand(), compare)

  it('is read by the gewöhnlichen Import without any Diagnose or Fehlendes Objekt', () => {
    expect(compare.exports.length).toBeGreaterThan(0)
    expect(compare.diagnoses).toEqual([])
    expect(compare.missing).toEqual([])
  })

  it('has another file name and stays within 80 columns per line', () => {
    const names = new Set(EXAMPLE_EXPORTS.map((file) => file.name))
    for (const file of EXAMPLE_COMPARE_EXPORTS) {
      expect(names.has(file.name)).toBe(false)
      for (const line of new TextDecoder().decode(file.bytes).split(/\r?\n/)) expect(line.length, line).toBeLessThanOrEqual(80)
    }
  })

  it('yields a changed Schemazeile, a changed PCR, a new and a removed object against the Beispiel', () => {
    expect(changeOf(comparison, 'compare', 'schema', 'ZAUS')).toBe('changed')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZA01')).toBe('changed')
    expect(changeOf(comparison, 'compare', 'pcr', 'ZZ04')).toBe('added')
    expect(changeOf(comparison, 'base', 'pcr', 'ZZ03')).toBe('removed')
  })

  it('shows its changes also with „Nur Text ausblenden“', () => {
    const list = changeList(comparison, { hideTextOnly: true })
    expect(list.identical).toBe(false)
    expect(list.schemas.map((e) => e.name)).toContain('ZAUS')
    expect(list.pcrs.map((e) => e.name)).toEqual(expect.arrayContaining(['ZA01', 'ZZ03', 'ZZ04']))
  })
})
