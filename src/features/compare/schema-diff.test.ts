import { describe, expect, it } from 'vitest'
import { emptyStand, type Schema, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { compareSchemas, summarizeUnchanged, type SchemaDiff, type SchemaLineDiff } from './schema-diff'

function standOf(name: string): Stand {
  const result = addExport(emptyStand(), fixture(name))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

function schemaOf(stand: Stand, name: string): Schema {
  const schema = stand.schemas.get(name)
  if (!schema) throw new Error(`no schema ${name}`)
  return schema
}

function diffOf(pair: 'pairing' | 'schema', name: string): SchemaDiff {
  return compareSchemas(
    schemaOf(standOf(`compare-${pair}-base.fixed.txt`), name),
    schemaOf(standOf(`compare-${pair}-compare.fixed.txt`), name),
  )
}

/** A row as `Änderungsart Nummer Funktion Par1`, the number of the side that has the line (Vergleichsstand first). */
const short = (row: SchemaLineDiff) => {
  const line = row.compare ?? row.base
  return `${row.change} ${line?.lineNo} ${line?.function} ${line?.par1}`.trimEnd()
}
const changes = (diff: SchemaDiff) => diff.rows.filter((row) => row.change !== 'unchanged')

describe('compareSchemas: Gegenüberstellung eines Schemas', () => {
  it('pairs in two stages: first lines equal except text and flag, then the rest with the same function', () => {
    const diff = diffOf('pairing', 'ZK00')
    expect(changes(diff).map(short)).toEqual([
      'changed 003 UPD NO',
      'added 004 COM',
      'removed 005 OPT INFT',
      'added 005 COM',
      'changed 006 OPT TIME',
    ])
    const [upd, , , , opt] = changes(diff)
    expect(upd?.base?.lineNo).toBe('003')
    expect(upd?.fields).toEqual(['par1'])
    expect(opt?.base?.par1).toBe('TIME')
    expect(opt?.fields).toEqual(['flag'])
    expect(opt?.activation).toBe('deactivated')
  })

  it('treats an inserted line as the only change, also with renumbered following lines', () => {
    const diff = diffOf('schema', 'ZS00')
    const at = diff.rows.findIndex((row) => row.compare?.function === 'P0003')
    expect(diff.rows[at]?.change).toBe('added')
    const following = diff.rows.slice(at + 1, at + 9)
    expect(following.map((row) => [row.change, row.base?.lineNo, row.compare?.lineNo])).toEqual([
      ['unchanged', '015', '016'],
      ['unchanged', '016', '017'],
      ['unchanged', '017', '018'],
      ['unchanged', '018', '019'],
      ['unchanged', '019', '020'],
      ['unchanged', '020', '021'],
      ['unchanged', '021', '022'],
      ['unchanged', '022', '023'],
    ])
  })

  it('shows a changed parameter of the same Funktion as one geänderte Zeile with its fields', () => {
    const row = diffOf('schema', 'ZS00').rows.find((r) => r.compare?.function === 'PRINT')
    expect(row).toMatchObject({ change: 'changed', fields: ['par2'], textOnly: false, activation: undefined })
    expect(row?.base?.par2).toBe('IT')
    expect(row?.compare?.par2).toBe('RT')
  })

  it('shows another Funktion at the same place as entfernt plus neu', () => {
    const diff = diffOf('schema', 'ZS00')
    const at = diff.rows.findIndex((row) => row.base?.function === 'GON')
    expect(diff.rows.slice(at, at + 2).map(short)).toEqual(['removed 006 GON', 'added 006 RAB'])
  })

  it('marks „nur Text“, aktiviert and deaktiviert', () => {
    const rows = diffOf('schema', 'ZS00').rows
    const row = (fn: string) => rows.find((r) => r.compare?.function === fn)
    expect(row('ZLIM')).toMatchObject({ change: 'changed', fields: ['text'], textOnly: true, activation: undefined })
    expect(row('CHECK')).toMatchObject({ change: 'changed', fields: ['flag'], textOnly: false, activation: 'deactivated' })
    expect(row('OPT')).toMatchObject({ change: 'changed', fields: ['flag'], textOnly: false, activation: 'activated' })
  })

  it('counts entfernte Zeilen at the start, in the middle and at the end per Lücke', () => {
    const diff = diffOf('schema', 'ZS00')
    expect(diff.removedBefore).toHaveLength(22)
    expect(
      diff.removedBefore.flatMap((count, index) => (count > 0 ? [[index, count]] : [])),
    ).toEqual([
      [0, 1],
      [4, 1],
      [10, 1],
      [21, 1],
    ])
    expect(changes(diff).filter((row) => row.change === 'removed').map(short)).toEqual([
      'removed 001 COM',
      'removed 006 GON',
      'removed 012 UPD YES',
      'removed 023 STOP',
    ])
  })

  it('gives the Änderungsart per line of the Vergleichsstand and the Zahlen', () => {
    const diff = diffOf('schema', 'ZS00')
    expect(diff.compareChanges).toEqual([
      'unchanged', 'unchanged', 'changed', 'unchanged', 'added', 'unchanged', 'changed', 'changed', 'changed',
      'unchanged', 'unchanged', 'unchanged', 'added', 'unchanged', 'unchanged', 'unchanged', 'unchanged',
      'unchanged', 'unchanged', 'unchanged', 'unchanged',
    ])
    expect(diff.counts).toEqual({ changed: 4, added: 2, removed: 4 })
    expect(diff.textOnly).toBe(false)
  })

  it('is „nur Text“ when only texts differ, and without differences for equal schemas', () => {
    expect(diffOf('schema', 'ZS10')).toMatchObject({ counts: { changed: 1, added: 0, removed: 0 }, textOnly: true })
    expect(diffOf('schema', 'ZS20')).toMatchObject({ counts: { changed: 0, added: 0, removed: 0 }, textOnly: false })
  })

  it('summarizes runs of unveränderte Zeilen, keeping two lines of context around each change', () => {
    const blocks = summarizeUnchanged(diffOf('schema', 'ZS00').rows)
    const view = blocks.map((block) =>
      block.kind === 'unchanged' ? `${block.rows.length} unchanged` : block.rows.map(short).join(' | '),
    )
    // Rows of ZS00 between the insertion P0003 and the entfernte Zeile at the end: P0002 … COM Ende (8 lines).
    expect(view.at(-2)).toBe('4 unchanged')
    expect(view.at(-1)).toBe('unchanged 022 P0017 | unchanged 023 COM | removed 023 STOP')
    // Short runs (here 2 lines between two changes) stay open.
    expect(blocks.filter((block) => block.kind === 'unchanged')).toHaveLength(1)
  })

  it('does not summarize a single unveränderte Zeile, but runs at the start and the end of an equal schema', () => {
    const rows = diffOf('schema', 'ZS20').rows
    expect(summarizeUnchanged(rows).map((block) => [block.kind, block.rows.length])).toEqual([['unchanged', 2]])
    expect(summarizeUnchanged(rows.slice(0, 1)).map((block) => [block.kind, block.rows.length])).toEqual([['rows', 1]])
  })
})
