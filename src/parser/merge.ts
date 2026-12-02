import type { Export, Pcr, Schema, Stand } from '@/model'
import type { ParsedExport } from './parse-export'

/**
 * Merges a parsed export into a Stand and returns a new Stand.
 * Identity is the object name; the first occurrence stays authoritative.
 */
export function mergeExport(stand: Stand, parsed: ParsedExport, hash: string): Stand {
  const schemas = new Map(stand.schemas)
  for (const schema of parsed.schemas) {
    const existing = schemas.get(schema.name)
    schemas.set(schema.name, existing ? addOccurrence(existing, schema) : schema)
  }
  const pcrs = new Map(stand.pcrs)
  for (const pcr of parsed.pcrs) {
    const existing = pcrs.get(pcr.name)
    pcrs.set(pcr.name, existing ? addOccurrence(existing, pcr) : pcr)
  }

  const exp: Export = {
    fileName: parsed.fileName,
    variant: parsed.variant,
    date: parsed.date,
    title: parsed.title,
    hash,
    lineCount: parsed.lineCount,
    schemaNames: parsed.schemas.map((s) => s.name),
    pcrNames: parsed.pcrs.map((p) => p.name),
  }

  return derive({
    ...stand,
    exports: [...stand.exports, exp],
    schemas,
    pcrs,
    diagnoses: [...stand.diagnoses, ...parsed.diagnoses],
  })
}

function addOccurrence<T extends Schema | Pcr>(existing: T, next: T): T {
  return { ...existing, occurrences: [...existing.occurrences, ...next.occurrences] }
}

/** Recomputes everything that depends on the whole Stand (main schemas, …). */
function derive(stand: Stand): Stand {
  const called = new Set(
    stand.calls.filter((c) => c.from.kind === 'schema-line' && c.to.kind === 'schema').map((c) => c.to.name),
  )
  return { ...stand, mainSchemas: [...stand.schemas.keys()].filter((name) => !called.has(name)) }
}
