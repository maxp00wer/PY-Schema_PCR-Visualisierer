import type { Diagnosis, Export, Pcr, Schema, Stand } from '@/model'
import { findMissing, missingDiagnoses } from './missing'
import type { ParsedExport } from './parse-export'
import { mergePcr } from './pcr-blocks'
import { sameSchemaLines } from './schema-blocks'
import { buildXrefIndex } from './xref-index'

/**
 * Merges a parsed export into a Stand and returns a new Stand plus the
 * diagnoses this export added. Identity is the object name; the first
 * occurrence stays authoritative. An identical repetition only adds an
 * occurrence, a differing one also yields a conflict diagnosis. PCRs are
 * compared per ESG branch: a new ESG of a known PCR is added to it.
 */
export function mergeExport(
  stand: Stand,
  parsed: ParsedExport,
  hash: string,
): { stand: Stand; diagnoses: Diagnosis[] } {
  const conflicts: Diagnosis[] = []
  const schemas = mergeSchemas(stand.schemas, parsed.schemas, conflicts)
  const { pcrs, addedLines } = mergePcrs(stand.pcrs, parsed.pcrs, conflicts)

  const exp: Export = {
    fileName: parsed.fileName,
    date: parsed.date,
    title: parsed.title,
    hash,
    lineCount: parsed.lineCount,
    schemaNames: parsed.schemas.map((s) => s.name),
    pcrNames: parsed.pcrs.map((p) => p.name),
  }

  const diagnoses = [...ownDiagnoses(stand, parsed, addedLines), ...conflicts]
  return {
    stand: derive({
      ...stand,
      exports: [...stand.exports, exp],
      schemas,
      pcrs,
      calls: [...stand.calls, ...newCalls(stand, parsed, addedLines)],
      diagnoses: [...stand.diagnoses, ...diagnoses],
    }),
    diagnoses,
  }
}

/**
 * Diagnoses of this export, without the findings about the content of objects
 * that were already in the Stand (brackets, operations): only the first
 * occurrence counts, so they were reported already or do not apply. For PCRs
 * this holds per ESG branch: findings in lines of a new branch are kept.
 */
function ownDiagnoses(stand: Stand, parsed: ParsedExport, addedLines: ReadonlySet<number>): Diagnosis[] {
  return parsed.diagnoses.filter((d) => {
    if (d.kind === 'unclosed-bracket') return !(d.subject !== undefined && stand.schemas.has(d.subject))
    if (d.kind === 'unknown-operation') return addedLines.has(d.sources[0].line)
    return true
  })
}

/**
 * Calls of this export; calls from a schema that was already in the Stand are
 * dropped (first occurrence wins), PCR calls only from lines that were added.
 */
function newCalls(stand: Stand, parsed: ParsedExport, addedLines: ReadonlySet<number>) {
  return parsed.calls.filter((call) =>
    call.from.kind === 'schema-line' ? !stand.schemas.has(call.from.schema) : addedLines.has(call.source.line),
  )
}

/**
 * Adds the PCRs of an export branch by branch (ESG). Returns the merged PCRs and
 * the line numbers (in this export) of the PCR lines that became part of the Stand.
 */
function mergePcrs(
  existing: ReadonlyMap<string, Pcr>,
  added: readonly Pcr[],
  conflicts: Diagnosis[],
): { pcrs: Map<string, Pcr>; addedLines: Set<number> } {
  const pcrs = new Map(existing)
  const addedLines = new Set<number>()
  for (const next of added) {
    const merged = mergePcr(pcrs.get(next.name), next)
    pcrs.set(next.name, merged.pcr)
    conflicts.push(...merged.conflicts)
    for (const line of merged.addedLines) addedLines.add(line.source.line)
  }
  return { pcrs, addedLines }
}

/** Adds schemas by name: the first occurrence stays, a differing repetition is reported in `conflicts`. */
function mergeSchemas(
  existing: ReadonlyMap<string, Schema>,
  added: readonly Schema[],
  conflicts: Diagnosis[],
): Map<string, Schema> {
  const merged = new Map(existing)
  for (const next of added) {
    const first = merged.get(next.name)
    if (first && !sameSchemaLines(first.lines, next.lines)) conflicts.push(conflict(first, next))
    merged.set(next.name, first ? { ...first, occurrences: [...first.occurrences, ...next.occurrences] } : next)
  }
  return merged
}

function conflict(existing: Schema, next: Schema): Diagnosis {
  return {
    kind: 'conflict',
    severity: 'warning',
    sources: [existing.source, next.source],
    text: next.lines[0].raw,
    subject: next.name,
  }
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
