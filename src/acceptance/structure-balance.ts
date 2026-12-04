import type { Bracket, Stand } from '@/model'

/**
 * Strukturbilanz, part Schemastruktur (US 1–5 of #34): pure numbers over a Stand for
 * `npm run accept:real`. Reads only the Stand (ADR 0001), parses nothing itself.
 */
export interface StructureBalance {
  /** One entry per Hauptschema, in the order of `Stand.mainSchemas`. */
  readonly mainSchemas: readonly MainSchemaStructure[]
  /** Zeilen je Schema (all schemas of the Stand); undefined without schemas. */
  readonly linesPerSchema: Spread | undefined
  /** Maximale Klammertiefe over all schemas (Klammern of the model; 0 = none). */
  readonly maxBracketDepth: number
  /**
   * Unterschemen called from more than one schema line (deactivated calls and Fehlende Objekte
   * included), top 10: most calling lines first, then by name.
   */
  readonly multiCalledSchemas: readonly MultiCalledSchema[]
}

export interface MultiCalledSchema {
  readonly name: string
  /** Number of distinct schema lines (schema + line number) calling it. */
  readonly callingLines: number
}

/** Min, median (mean of the two middle values for an even count) and max. */
export interface Spread {
  readonly min: number
  readonly median: number
  readonly max: number
}

export interface MainSchemaStructure {
  readonly name: string
  /** Maximale Aufruftiefe Schema → Schema (COPY-Tiefe): 0 = calls no existing schema. */
  readonly copyDepth: number
  /** Schemazeilen of the completely expanded Ablaufdiagramm (all schema lines of every shown schema occurrence). */
  readonly expandedLines: number
}

export function structureBalance(stand: Stand): StructureBalance {
  const subSchemas = schemaCallsByLine(stand)
  return {
    mainSchemas: stand.mainSchemas.map((name) => ({ name, ...expandFully(stand, subSchemas, name) })),
    linesPerSchema: spread([...stand.schemas.values()].map((s) => s.lines.length)),
    maxBracketDepth: Math.max(0, ...[...stand.schemas.values()].map((s) => bracketDepth(s.brackets))),
    multiCalledSchemas: multiCalledSchemas(stand),
  }
}

const TOP_MULTI_CALLED = 10

function multiCalledSchemas(stand: Stand): MultiCalledSchema[] {
  const lines = new Map<string, Set<string>>()
  for (const call of stand.calls) {
    if (call.from.kind !== 'schema-line' || call.to.kind !== 'schema') continue
    const set = lines.get(call.to.name) ?? new Set()
    set.add(`${call.from.schema}:${call.from.lineNo}`)
    lines.set(call.to.name, set)
  }
  return [...lines]
    .map(([name, set]) => ({ name, callingLines: set.size }))
    .filter((s) => s.callingLines > 1)
    .sort((a, b) => b.callingLines - a.callingLines || a.name.localeCompare(b.name))
    .slice(0, TOP_MULTI_CALLED)
}

function spread(values: readonly number[]): Spread | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  return { min: sorted[0], median, max: sorted[sorted.length - 1] }
}

function bracketDepth(brackets: readonly Bracket[]): number {
  return brackets.reduce((max, b) => Math.max(max, 1 + bracketDepth(b.children)), 0)
}

/**
 * The schema each schema line expands into, as in the Ablaufdiagramm (PROJ-2): the first
 * schema call of the line (a schema printed several times yields its calls several times).
 */
function schemaCallsByLine(stand: Stand): ReadonlyMap<string, string> {
  const byLine = new Map<string, string>()
  for (const call of stand.calls) {
    if (call.from.kind !== 'schema-line' || call.to.kind !== 'schema') continue
    const key = `${call.from.schema}:${call.from.lineNo}`
    if (!byLine.has(key)) byLine.set(key, call.to.name)
  }
  return byLine
}

/**
 * Walks the completely expanded Ablaufdiagramm of `root` like the view does: every call of an
 * existing schema is expanded (deactivated ones too); a Rekursiver Aufruf (target already on the
 * Aufrufpfad) and a Fehlendes Objekt are shown but not expanded.
 */
function expandFully(
  stand: Stand,
  subSchemas: ReadonlyMap<string, string>,
  root: string,
): { copyDepth: number; expandedLines: number } {
  let expandedLines = 0
  let copyDepth = 0
  const onPath = new Set<string>()
  const visit = (name: string, depth: number) => {
    const schema = stand.schemas.get(name)
    if (!schema) return
    expandedLines += schema.lines.length
    copyDepth = Math.max(copyDepth, depth)
    onPath.add(name)
    for (const line of schema.lines) {
      const target = subSchemas.get(`${line.schema}:${line.lineNo}`)
      if (target !== undefined && !onPath.has(target)) visit(target, depth + 1)
    }
    onPath.delete(name)
  }
  visit(root, 0)
  return { copyDepth, expandedLines }
}
