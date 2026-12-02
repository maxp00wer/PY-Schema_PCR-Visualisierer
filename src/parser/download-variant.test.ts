import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult, type ExportFile } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

function load(file: ExportFile): Stand {
  return accepted(addExport(emptyStand(), file)).stand
}

/**
 * The Stand as plain data, without what legitimately differs between two files
 * with the same content: file name, byte hash and download variant – and, when
 * comparing the two download variants, the raw line text.
 */
function comparable(stand: Stand, fileName: string, { withRaw }: { withRaw: boolean }): unknown {
  const ignored = new Set(['hash', 'variant', ...(withRaw ? [] : ['raw'])])
  const walk = (value: unknown): unknown => {
    if (value === fileName) return '<file>'
    if (value instanceof Map) return [...value].map(walk)
    if (Array.isArray(value)) return value.map(walk)
    if (value && typeof value === 'object') {
      // A diagnosis' text is the original (raw) line of its first Fundstelle.
      const isDiagnosis = 'severity' in value
      return Object.fromEntries(
        Object.entries(value)
          .filter(([key]) => !ignored.has(key) && !(isDiagnosis && !withRaw && key === 'text'))
          .map(([key, v]) => [key, walk(v)]),
      )
    }
    return value
  }
  return walk(stand)
}

function text(content: string): ExportFile {
  return { name: 'inline.fixed.txt', bytes: new TextEncoder().encode(content) }
}

const HEADER = '01.12.2026   Schemen und Rechenregeln drucken                                   1\n'

describe('addExport: download variant „unkonvertiert“ (fixed width)', () => {
  it.each(['single-schema', 'unknown-line', 'pcr-lines', 'subschema-nesting', 'missing-schema', 'two-main-schemas', 'brackets', 'pcr-calls', 'pcr-calls-more', 'merge-base', 'merge-identical', 'merge-conflict', 'missing-schema-reload', 'xref-index', 'realistic', 'schema-repeat'])('%s: both download variants yield the same model', (name) => {
    const tab = `${name}.tab.txt`
    const fixed = `${name}.fixed.txt`

    const fromFixed = load(fixture(fixed))

    expect(fromFixed.schemas.size).toBeGreaterThan(0)
    expect(comparable(fromFixed, fixed, { withRaw: false })).toEqual(
      comparable(load(fixture(tab)), tab, { withRaw: false }),
    )
  })

  it('records the detected download variant in the export metadata', () => {
    expect(load(fixture('single-schema.fixed.txt')).exports[0].variant).toBe('fixed')
    expect(load(fixture('single-schema.tab.txt')).exports[0].variant).toBe('tab')
  })

  it('reads all fields of a fixed-width schema line and recognises the deactivated line', () => {
    const lines = load(fixture('single-schema.fixed.txt')).schemas.get('ZT00')!.lines

    expect(lines[5]).toMatchObject({
      schema: 'ZT00',
      lineNo: '006',
      function: 'PRINT',
      par1: 'NP',
      par2: 'IT',
      par3: 'X',
      par4: '1',
      deactivated: true,
      text: 'Deaktivierte Druckausgabe',
      raw: 'ZT00 006 PRINT NP   IT   X    1    *   Deaktivierte Druckausgabe',
      source: { fileName: 'single-schema.fixed.txt', line: 9 },
    })
    expect(lines.filter((l) => l.deactivated).map((l) => l.lineNo)).toEqual(['006'])
  })

  it('finds the execution flag anywhere between Par4 and the text', () => {
    const stand = load(
      text(
        HEADER +
          `${'ZT00 001 PRINT NP'.padEnd(34)}*    Stern direkt nach Par4\n` +
          `${'ZT00 002 PRINT NP'.padEnd(38)}*Stern direkt vor dem Text\n` +
          `${'ZT00 003 PRINT NP'.padEnd(39)}Aktiv\n`,
      ),
    )

    expect(stand.schemas.get('ZT00')!.lines.map((l) => [l.deactivated, l.text])).toEqual([
      [true, 'Stern direkt nach Par4'],
      [true, 'Stern direkt vor dem Text'],
      [false, 'Aktiv'],
    ])
    expect(stand.diagnoses).toEqual([])
  })

  it('reports a line that fits no pattern as unknown line in the fixed-width variant', () => {
    const result = accepted(addExport(emptyStand(), fixture('unknown-line.fixed.txt')))

    expect(result.diagnoses).toEqual([
      {
        kind: 'unknown-line',
        severity: 'info',
        sources: [{ fileName: 'unknown-line.fixed.txt', line: 4 }],
        text: 'Diese Zeile passt in kein Raster',
      },
    ])
  })
})

describe('addExport: character sets and line endings', () => {
  it.each(['tab', 'fixed'])('%s: Windows-1252 yields the same umlauts and model as UTF-8', (variant) => {
    const utf8 = `single-schema.${variant}.txt`
    const cp1252 = `single-schema-windows-1252.${variant}.txt`

    const stand = load(fixture(cp1252))

    expect(stand.schemas.get('ZT00')!.text).toBe('Synthetisches Testschema für Grundbezüge')
    expect(comparable(stand, cp1252, { withRaw: true })).toEqual(
      comparable(load(fixture(utf8)), utf8, { withRaw: true }),
    )
  })

  it.each(['tab', 'fixed'])('%s: CRLF yields the same model and line numbers as LF', (variant) => {
    const lf = `single-schema.${variant}.txt`
    const crlf = `single-schema-crlf.${variant}.txt`

    const stand = load(fixture(crlf))

    expect(stand.schemas.get('ZT00')!.lines[5].source).toEqual({ fileName: crlf, line: 9 })
    expect(comparable(stand, crlf, { withRaw: true })).toEqual(comparable(load(fixture(lf)), lf, { withRaw: true }))
  })
})
