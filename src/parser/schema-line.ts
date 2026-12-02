import type { SchemaLine, SourceRef } from '@/model'

/** Fields of a schema line without its position (shared by both download variants). */
export type SchemaLineFields = Omit<SchemaLine, 'raw' | 'source'>

const SCHEMA_NAME = /^\S{1,4}$/
const LINE_NO = /^\d{3}$/

/**
 * Variant „Text mit Tabulatoren“: 9 fields
 * `Schema⇥Zeile⇥Funktion⇥Par1⇥Par2⇥Par3⇥Par4⇥Ausführung⇥Text`.
 * Returns undefined if the line does not fit.
 */
export function parseTabSchemaLine(line: string): SchemaLineFields | undefined {
  if (!line.includes('\t')) return undefined
  const fields = line.split('\t').map((f) => f.trimEnd())
  if (fields.length < 9) return undefined
  const [schema, lineNo, fn, par1, par2, par3, par4, exec] = fields
  if (!SCHEMA_NAME.test(schema) || !LINE_NO.test(lineNo)) return undefined
  const flag = exec.trim()
  if (flag !== '' && flag !== '*') return undefined
  return {
    schema,
    lineNo,
    function: fn.trim(),
    par1: par1.trim(),
    par2: par2.trim(),
    par3: par3.trim(),
    par4: par4.trim(),
    deactivated: flag === '*',
    text: fields.slice(8).join('\t').trim(),
  }
}

/** Fixed-width schema line starts with `XXXX NNN ` (name padded to 4, 3-digit line number). */
const FIXED_PREFIX = /^(\S{1,4}) {1,4}(\d{3})(?: |$)/
/** Columns 34–38 between Par4 and the text: blank or a single execution flag `*`. */
const FIXED_FLAG = /^ *\*? *$/

/**
 * Variant „unkonvertiert“ (fixed width, 0-based columns): Schema 0–3, line 5–7,
 * function 9–13, Par1–Par4 15/20/25/30 (4 wide), execution flag somewhere in
 * 34–38 (position not confirmed by a real export), text from 39.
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
