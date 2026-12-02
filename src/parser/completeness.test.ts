import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { emptyStand, type SourceRef, type Stand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport } from './index'

const FIXTURES = readdirSync(new URL('../../fixtures/rpdasc00/', import.meta.url)).filter((f) => f.endsWith('.txt'))
const NOT_RECOGNIZED = ['empty.txt', 'foreign-text.txt']
const TAB_VARIANT = ['tab-variant-6-fields.txt']

/** Lines the spec allows to skip without a diagnosis: list header (date, title, page) and separator lines. */
const HEADER = /^\s*\d{2}\.\d{2}\.\d{4}\s+.*\s+\d+\s*$/
const SEPARATOR = /^\s*-+\s*$/

/**
 * Line numbers of an export that ended up in the Stand: schema lines, PCR lines,
 * Fundstellen of diagnoses, and the lines of every printed PCR block (a repeated
 * print is recorded as an occurrence at its first line; it extends over the
 * following lines of the same PCR, across the separator lines between its ESG blocks).
 */
function coveredLines(stand: Stand, fileName: string, lines: readonly string[]): Set<number> {
  const covered = new Set<number>()
  const add = (source: SourceRef) => {
    if (source.fileName === fileName) covered.add(source.line)
  }
  for (const schema of stand.schemas.values()) {
    schema.lines.forEach((l) => add(l.source))
    // A repeated print of a schema is recorded as an occurrence (or conflict) at its first line;
    // it extends over the following lines of that schema (interrupted by inline sub-schemas).
    const starts = schema.occurrences.filter((o) => o.fileName === fileName).map((o) => o.line)
    starts.forEach((start, i) => {
      for (let line = start; line < (starts[i + 1] ?? lines.length + 1); line++) {
        if (lines[line - 1].startsWith(schema.name)) covered.add(line)
      }
    })
  }
  for (const diagnosis of stand.diagnoses) diagnosis.sources.forEach(add)
  for (const pcr of stand.pcrs.values()) {
    pcr.lines.forEach((l) => add(l.source))
    for (const start of pcr.occurrences.filter((o) => o.fileName === fileName)) {
      for (let line = start.line; line <= lines.length; line++) {
        const text = lines[line - 1]
        if (text.startsWith(pcr.name)) covered.add(line)
        else if (!(text.trim() === '' || HEADER.test(text) || SEPARATOR.test(text))) break
      }
    }
  }
  return covered
}

describe('addExport: completeness', () => {
  it('covers every fixture of the repository', () => {
    expect(FIXTURES.length).toBeGreaterThan(18)
  })

  it.each(FIXTURES)('%s: every non-blank line lands in the model or in a diagnosis', (name) => {
    const file = fixture(name)
    const result = addExport(emptyStand(), file)
    if (NOT_RECOGNIZED.includes(name)) {
      expect(result).toEqual({ status: 'rejected', reason: 'not-recognized' })
      return
    }
    if (TAB_VARIANT.includes(name)) {
      expect(result).toEqual({ status: 'rejected', reason: 'tab-variant' })
      return
    }
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)

    const text = new TextDecoder(name.includes('windows-1252') ? 'windows-1252' : 'utf-8').decode(file.bytes)
    const lines = text.split(/\r?\n/)
    const covered = coveredLines(result.stand, name, lines)
    const lost = lines
      .map((line, index) => ({ line: index + 1, text: line }))
      .filter(({ text }) => text.trim() !== '' && !HEADER.test(text) && !SEPARATOR.test(text))
      .filter(({ line }) => !covered.has(line))

    expect(lost).toEqual([])
  })
})
