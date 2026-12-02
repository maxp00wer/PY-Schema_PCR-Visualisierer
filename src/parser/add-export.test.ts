import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

describe('addExport: tab export with a single schema', () => {
  it('yields a Stand with exactly this schema and all schema lines with their fields', () => {
    const { stand } = accepted(addExport(emptyStand(), fixture('single-schema.tab.txt')))

    expect([...stand.schemas.keys()]).toEqual(['ZT00'])
    const schema = stand.schemas.get('ZT00')!
    expect(schema.lines.map((l) => l.lineNo)).toEqual(['001', '002', '003', '004', '005', '006', '007'])
    expect(schema.lines[5]).toMatchObject({
      schema: 'ZT00',
      lineNo: '006',
      function: 'PRINT',
      par1: 'NP',
      par2: 'IT',
      par3: 'X',
      par4: '1',
      deactivated: true,
      text: 'Deaktivierte Druckausgabe',
      source: { fileName: 'single-schema.tab.txt', line: 9 },
    })
    expect(schema.lines[1]).toMatchObject({ function: 'BLOCK', par1: 'BEG', deactivated: false })
  })

  it('keeps COM lines, ** lines and lines without a function', () => {
    const { stand } = accepted(addExport(emptyStand(), fixture('single-schema.tab.txt')))
    const lines = stand.schemas.get('ZT00')!.lines

    expect(lines[0]).toMatchObject({ function: 'COM', text: 'Synthetisches Testschema für Grundbezüge' })
    expect(lines[3]).toMatchObject({ function: '**', text: 'Kommentarzeile mit Sternen' })
    expect(lines[4]).toMatchObject({ lineNo: '005', function: '', par1: '', text: '', deactivated: false })
  })

  it('reads the header line into the export metadata and creates no diagnoses for header, separators and blank lines', () => {
    const result = accepted(addExport(emptyStand(), fixture('single-schema.tab.txt')))

    expect(result.diagnoses).toEqual([])
    expect(result.stand.diagnoses).toEqual([])
    expect(result.stand.exports).toHaveLength(1)
    expect(result.stand.exports[0]).toMatchObject({
      fileName: 'single-schema.tab.txt',
      variant: 'tab',
      date: '01.12.2026',
      title: 'Schemen und Rechenregeln drucken',
      schemaNames: ['ZT00'],
      pcrNames: [],
    })
  })

  it('names the schema by its first line text and points to its first line', () => {
    const { stand } = accepted(addExport(emptyStand(), fixture('single-schema.tab.txt')))
    const schema = stand.schemas.get('ZT00')!

    expect(schema.text).toBe('Synthetisches Testschema für Grundbezüge')
    expect(schema.source).toEqual({ fileName: 'single-schema.tab.txt', line: 4 })
    expect(schema.occurrences).toEqual([{ fileName: 'single-schema.tab.txt', line: 4 }])
  })

  it('treats a schema that nobody calls as main schema', () => {
    const { stand } = accepted(addExport(emptyStand(), fixture('single-schema.tab.txt')))

    expect(stand.mainSchemas).toEqual(['ZT00'])
  })
})

describe('addExport: unknown lines', () => {
  it('reports a line that fits no pattern as unknown line with file name, 1-based line number and original text', () => {
    const result = accepted(addExport(emptyStand(), fixture('unknown-line.tab.txt')))

    const expected = {
      kind: 'unknown-line',
      severity: 'info',
      sources: [{ fileName: 'unknown-line.tab.txt', line: 4 }],
      text: 'Diese Zeile passt in kein Raster',
    }
    expect(result.diagnoses).toEqual([expected])
    expect(result.stand.diagnoses).toEqual([expected])
    expect(result.stand.schemas.get('ZT00')!.lines.map((l) => l.lineNo)).toEqual(['001', '002'])
  })
})

describe('addExport: rejection not-recognized', () => {
  const loaded = accepted(addExport(emptyStand(), fixture('single-schema.tab.txt'))).stand

  it.each(['empty.txt', 'foreign-text.txt', 'binary.bin'])('rejects %s and leaves the Stand unchanged', (name) => {
    const before = structuredClone(loaded)

    const result = addExport(loaded, fixture(name))

    expect(result).toEqual({ status: 'rejected', reason: 'not-recognized' })
    expect(loaded).toEqual(before)
  })

  it('rejects an unrecognised file on an empty Stand as well', () => {
    expect(addExport(emptyStand(), fixture('foreign-text.txt'))).toEqual({
      status: 'rejected',
      reason: 'not-recognized',
    })
  })
})

describe('addExport: purity', () => {
  it('never changes the Stand it is given', () => {
    const first = accepted(addExport(emptyStand(), fixture('single-schema.tab.txt'))).stand
    const snapshot = structuredClone(first)

    const second = accepted(addExport(first, fixture('unknown-line.tab.txt'))).stand

    expect(first).toEqual(snapshot)
    expect(second).not.toBe(first)
    expect(second.exports).toHaveLength(2)
    expect(second.diagnoses).toHaveLength(1)
  })

  it('does not change the empty Stand', () => {
    const empty = emptyStand()

    accepted(addExport(empty, fixture('single-schema.tab.txt')))

    expect(empty).toEqual(emptyStand())
  })
})
