import type { SchemaLine, SourceRef } from '@/model'

/** Fields of a schema line without its position. */
export type SchemaLineFields = Omit<SchemaLine, 'raw' | 'source'>

const SCHEMA_NAME = /^\S{1,4}$/
const LINE_NO = /^\d{3}$/

/**
 * Variant „Text mit Tabulatoren“ (ADR 0002): a line whose first two tab-separated
 * fields are a schema name and a 3-digit line number. The number of fields varies
 * (empty columns and trailing empty fields are dropped), so only the start is checked.
 * Such lines are recognised only to reject the export, never read as schema lines.
 */
export function isTabSchemaLine(line: string): boolean {
  if (!line.includes('\t')) return false
  const [schema, lineNo] = line.split('\t').map((f) => f.trim())
  return SCHEMA_NAME.test(schema) && lineNo !== undefined && LINE_NO.test(lineNo)
}

/** Fixed-width schema line starts with `XXXX NNN ` (name padded to 4, 3-digit line number). */
const FIXED_PREFIX = /^(\S{1,4}) {1,4}(\d{3})(?: |$)/
/** Columns 34–38 between Par4 and the text: blank or a single execution flag `*`. */
const FIXED_FLAG = /^ *\*? *$/

/**
 * Variant „unkonvertiert“ (fixed width, 0-based columns): Schema 0–3, line 5–7,
 * function 9–13, Par1–Par4 15/20/25/30 (4 wide), execution flag in 35 (confirmed
 * by a real export, see docs/rpdasc00-format.md; accepted anywhere in 34–38), text from 39.
 * Returns undefined if the line does not fit.
 */
export function parseFixedSchemaLine(line: string): SchemaLineFields | undefined {
  if (line.includes('\t')) return undefined
  const prefix = FIXED_PREFIX.exec(line)
  if (!prefix || prefix[0].trimEnd().length !== 8) return undefined
  const col = (from: number, to: number) => line.slice(from, to).trim()
  const flag = line.slice(34, 39)
  if (!FIXED_FLAG.test(flag)) return undefined
  return {
    schema: prefix[1],
    lineNo: prefix[2],
    function: col(9, 14),
    par1: col(15, 19),
    par2: col(20, 24),
    par3: col(25, 29),
    par4: col(30, 34),
    deactivated: flag.includes('*'),
    text: col(39, line.length),
  }
}

export function toSchemaLine(fields: SchemaLineFields, raw: string, source: SourceRef): SchemaLine {
  return { ...fields, raw, source }
}
