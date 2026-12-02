import type { Export, Pcr, Schema, Stand } from '@/model'
import { findMissing, missingDiagnoses } from './missing'
import type { ParsedExport } from './parse-export'
import { buildXrefIndex } from './xref-index'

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
    calls: [...stand.calls, ...newCalls(stand, parsed)],
    diagnoses: [...stand.diagnoses, ...parsed.diagnoses],
  })
}

/** Calls of this export; calls from a schema or PCR that was already in the Stand are dropped (first occurrence wins). */
function newCalls(stand: Stand, parsed: ParsedExport) {
  return parsed.calls.filter((call) =>
    call.from.kind === 'schema-line' ? !stand.schemas.has(call.from.schema) : !stand.pcrs.has(call.from.pcr),
  )
}

function addOccurrence<T extends Schema | Pcr>(existing: T, next: T): T {
  return { ...existing, occurrences: [...existing.occurrences, ...next.occurrences] }
}

/** Recomputes everything that depends on the whole Stand (main schemas, missing objects, …). */
function derive(stand: Stand): Stand {
  const called = new Set(
    stand.calls.filter((c) => c.from.kind === 'schema-line' && c.to.kind === 'schema').map((c) => c.to.name),
  )
  const missing = findMissing(stand)
  const derived: Stand = {
    ...stand,
    mainSchemas: [...stand.schemas.keys()].filter((name) => !called.has(name)),
    missing,
    // Missing-object diagnoses depend on the whole Stand: recompute them (they vanish once the object is loaded).
    diagnoses: [...stand.diagnoses.filter((d) => d.kind !== 'missing-object'), ...missingDiagnoses(stand, missing)],
  }
  return { ...derived, index: buildXrefIndex(derived) }
}
