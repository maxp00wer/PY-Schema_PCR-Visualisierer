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

export function toSchemaLine(fields: SchemaLineFields, raw: string, source: SourceRef): SchemaLine {
  return { ...fields, raw, source }
}
