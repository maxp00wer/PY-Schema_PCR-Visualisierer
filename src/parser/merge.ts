import type { Diagnosis, Export, Pcr, Schema, SchemaLine, Stand } from '@/model'
import { findMissing, missingDiagnoses } from './missing'
import type { ParsedExport } from './parse-export'
import { sameLines } from './pcr-blocks'
import { buildXrefIndex } from './xref-index'

/**
 * Merges a parsed export into a Stand and returns a new Stand plus the
 * diagnoses this export added. Identity is the object name; the first
 * occurrence stays authoritative. An identical repetition only adds an
 * occurrence, a differing one also yields a conflict diagnosis.
 */
export function mergeExport(
  stand: Stand,
  parsed: ParsedExport,
  hash: string,
): { stand: Stand; diagnoses: Diagnosis[] } {
  const conflicts: Diagnosis[] = []

  const schemas = new Map(stand.schemas)
  for (const schema of parsed.schemas) {
    const existing = schemas.get(schema.name)
    if (existing && !sameSchemaLines(existing.lines, schema.lines)) {
      conflicts.push(conflict(existing, schema, schema.lines[0].raw))
    }
    schemas.set(schema.name, existing ? addOccurrence(existing, schema) : schema)
  }
  const pcrs = new Map(stand.pcrs)
  for (const pcr of parsed.pcrs) {
    const existing = pcrs.get(pcr.name)
    if (existing && !sameLines(existing.lines, pcr.lines)) {
      conflicts.push(conflict(existing, pcr, pcr.lines[0].raw))
    }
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

  const diagnoses = [...ownDiagnoses(stand, parsed), ...conflicts]
  return {
    stand: derive({
      ...stand,
      exports: [...stand.exports, exp],
      schemas,
      pcrs,
      calls: [...stand.calls, ...newCalls(stand, parsed)],
      diagnoses: [...stand.diagnoses, ...diagnoses],
    }),
    diagnoses,
  }
}

/**
 * Diagnoses of this export, without the findings about the content of objects
 * that were already in the Stand (brackets, operations): only the first
 * occurrence counts, so they were reported already or do not apply.
 */
function ownDiagnoses(stand: Stand, parsed: ParsedExport): Diagnosis[] {
  const ignoredPcrLines = new Set(
    parsed.pcrs.filter((p) => stand.pcrs.has(p.name)).flatMap((p) => p.lines.map((l) => l.source.line)),
  )
  return parsed.diagnoses.filter((d) => {
    if (d.kind === 'unclosed-bracket') return !(d.subject !== undefined && stand.schemas.has(d.subject))
    if (d.kind === 'unknown-operation') return !ignoredPcrLines.has(d.sources[0].line)
    return true
  })
}

/** Calls of this export; calls from a schema or PCR that was already in the Stand are dropped (first occurrence wins). */
function newCalls(stand: Stand, parsed: ParsedExport) {
  return parsed.calls.filter((call) =>
    call.from.kind === 'schema-line' ? !stand.schemas.has(call.from.schema) : !stand.pcrs.has(call.from.pcr),
  )
}

/** Schema content = sequence of its schema lines (fields only: raw text and Fundstelle differ between exports). */
function sameSchemaLines(a: readonly SchemaLine[], b: readonly SchemaLine[]): boolean {
  const key = (l: SchemaLine) =>
    [l.lineNo, l.function, l.par1, l.par2, l.par3, l.par4, l.deactivated, l.text].join('\u0000')
  return a.length === b.length && a.every((line, i) => key(line) === key(b[i]))
}

function conflict(existing: Schema | Pcr, next: Schema | Pcr, text: string): Diagnosis {
  return { kind: 'conflict', severity: 'warning', sources: [existing.source, next.source], text, subject: next.name }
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
