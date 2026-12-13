/**
 * Baustein Vergleich (PROJ-5, ADR 0005): compares two Stände on the model, without React.
 *
 * Objects are paired over Art + Name (schema with schema, PCR with PCR). Rauschen never counts: header, date,
 * Fundstellen, print order, inhaltsgleiche Wiederholungen and the split into exports are not part of what is
 * compared. „Geändert“ means the object's own Schemazeilen or PCR-Fälle differ, not a called object.
 */
import type { Call, ObjectKind, Pcr, PcrCase, Schema, Stand } from '@/model'
import { compareSchemas, type DiffCounts, type SchemaDiff } from './schema-diff'

/**
 * Änderungsart of an object. `noncomparable` (nicht vergleichbar): the object has content in only one Stand, but the
 * other Stand only lacks it because less was exported.
 */
export type ChangeKind = 'unchanged' | 'changed' | 'added' | 'removed' | 'noncomparable'

/** The Stand an object comes from: Ausgangsstand (`base`) or Vergleichsstand (`compare`). */
export type StandSide = 'base' | 'compare'

/** Result of a Vergleich, input of every query of this module. */
export interface Comparison {
  /** Ausgangsstand. */
  readonly base: Stand
  /** Vergleichsstand. */
  readonly compare: Stand
  /** Änderungsart per object of the Ausgangsstand (key `kind:name`). */
  readonly baseObjects: ReadonlyMap<string, ChangeKind>
  /** Änderungsart per object of the Vergleichsstand (key `kind:name`). */
  readonly compareObjects: ReadonlyMap<string, ChangeKind>
}

/** Entry of the Änderungsliste. */
export interface ChangeEntry {
  readonly kind: ObjectKind
  readonly name: string
  readonly change: Exclude<ChangeKind, 'unchanged'>
  /** The Stand the entry's object comes from (geändert: the Vergleichsstand). */
  readonly side: StandSide
  /** Geändertes Schema: Zahl der geänderten, neuen und entfernten Zeilen. */
  readonly counts?: DiffCounts
  /** Geändertes Schema: „nur Text“ (only texts of Schemazeilen differ). */
  readonly textOnly?: boolean
}

/** Änderungsliste: groups Schemen and PCRs, without unveränderte Objekte. */
export interface ChangeList {
  readonly schemas: readonly ChangeEntry[]
  readonly pcrs: readonly ChangeEntry[]
  /** „Keine Unterschiede“: both Stände are equal. */
  readonly identical: boolean
}

const objectKey = (kind: ObjectKind, name: string) => `${kind}:${name}`

/** Content of a Schemazeile without Zeilennummer, Rohzeile and Fundstelle. */
function schemaContent(schema: Schema): string {
  return JSON.stringify(schema.lines.map((l) => [l.function, l.par1, l.par2, l.par3, l.par4, l.deactivated, l.text]))
}

/**
 * Content of a PCR per Fall (ESG + Lohnart + Variablenargument): Operationsfolge as raw fields (so the split into
 * Folgezeilen does not count), the Zeilentypen and the comments.
 */
function pcrContent(pcr: Pcr): string {
  const cases = new Map<string, unknown>()
  const walk = (esg: string, wageType: string, pcrCase: PcrCase) => {
    cases.set(JSON.stringify([esg, wageType, pcrCase.variableKey]), [
      pcrCase.operations.map((o) => o.raw),
      [...new Set(pcrCase.lines.map((l) => l.lineType))],
      pcrCase.comments,
    ])
    pcrCase.subCases.forEach((sub) => walk(esg, wageType, sub))
  }
  for (const branch of pcr.branches)
    for (const wageType of branch.wageTypes) wageType.cases.forEach((c) => walk(branch.esg, wageType.wageType, c))
  return JSON.stringify([...cases].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

function compareKind<T>(
  kind: ObjectKind,
  base: ReadonlyMap<string, T>,
  compare: ReadonlyMap<string, T>,
  content: (object: T) => string,
  baseObjects: Map<string, ChangeKind>,
  compareObjects: Map<string, ChangeKind>,
) {
  for (const [name, object] of base) {
    const partner = compare.get(name)
    const change: ChangeKind =
      partner === undefined ? 'removed' : content(object) === content(partner) ? 'unchanged' : 'changed'
    baseObjects.set(objectKey(kind, name), change)
  }
  for (const name of compare.keys()) {
    compareObjects.set(objectKey(kind, name), baseObjects.get(objectKey(kind, name)) ?? 'added')
  }
}

/** Key of the schema or PCR a call comes from. */
const callerKey = (call: Call) =>
  call.from.kind === 'schema-line' ? objectKey('schema', call.from.schema) : objectKey('pcr', call.from.pcr)

/**
 * Nicht vergleichbar (GLOSSARY): an object `onlyIn` (neu bzw. entfernt so far) of `stand` is nicht vergleichbar if it
 * is a Fehlendes Objekt of the `other` Stand, or if every caller in its Stand is nicht vergleichbar. Computed as the
 * least fixpoint of the vergleichbare objects: everything in both Stände, then the objects only in this Stand that
 * are not fehlend in the other one and have no caller or a vergleichbaren caller. A Selbstaufruf is no caller, so
 * recursion terminates; deactivated calls count. What stays outside the fixpoint is nicht vergleichbar.
 */
function markNoncomparable(stand: Stand, other: Stand, objects: Map<string, ChangeKind>, onlyIn: ChangeKind) {
  const missingInOther = new Set(other.missing.map((m) => objectKey(m.kind, m.name)))
  const callers = new Map<string, Set<string>>()
  const callees = new Map<string, Set<string>>()
  for (const call of stand.calls) {
    const from = callerKey(call)
    const to = objectKey(call.to.kind, call.to.name)
    if (from === to) continue
    if (!callers.has(to)) callers.set(to, new Set())
    callers.get(to)!.add(from)
    if (!callees.has(from)) callees.set(from, new Set())
    callees.get(from)!.add(to)
  }
  const candidates = new Set([...objects].filter(([, change]) => change === onlyIn).map(([key]) => key))
  const comparable = new Set<string>()
  const queue: string[] = []
  const reach = (key: string) => {
    if (comparable.has(key)) return
    comparable.add(key)
    queue.push(key)
  }
  for (const key of objects.keys()) {
    if (!candidates.has(key)) reach(key)
    else if (!missingInOther.has(key) && (callers.get(key)?.size ?? 0) === 0) reach(key)
  }
  while (queue.length > 0) {
    for (const callee of callees.get(queue.pop()!) ?? []) {
      if (candidates.has(callee) && !missingInOther.has(callee)) reach(callee)
    }
  }
  for (const key of candidates) if (!comparable.has(key)) objects.set(key, 'noncomparable')
}

/** Compares the Ausgangsstand with the Vergleichsstand (Zuordnung over Art + Name). */
export function compareStands(base: Stand, compare: Stand): Comparison {
  const baseObjects = new Map<string, ChangeKind>()
  const compareObjects = new Map<string, ChangeKind>()
  compareKind('schema', base.schemas, compare.schemas, schemaContent, baseObjects, compareObjects)
  compareKind('pcr', base.pcrs, compare.pcrs, pcrContent, baseObjects, compareObjects)
  markNoncomparable(base, compare, baseObjects, 'removed')
  markNoncomparable(compare, base, compareObjects, 'added')
  return { base, compare, baseObjects, compareObjects }
}

/** Änderungsart of an object of the given Stand; undefined if the Stand has no such object. */
export function changeOf(comparison: Comparison, side: StandSide, kind: ObjectKind, name: string): ChangeKind | undefined {
  const objects = side === 'base' ? comparison.baseObjects : comparison.compareObjects
  return objects.get(objectKey(kind, name))
}

/** Gegenüberstellungen per Vergleich and pair, computed on demand (once per pair). */
const schemaDiffs = new WeakMap<Comparison, Map<string, SchemaDiff>>()

/**
 * Gegenüberstellung of the schema `baseName` of the Ausgangsstand with the schema `compareName` of the
 * Vergleichsstand; undefined if one of them has no content in its Stand.
 */
export function schemaDiffOf(comparison: Comparison, baseName: string, compareName: string): SchemaDiff | undefined {
  const base = comparison.base.schemas.get(baseName)
  const compare = comparison.compare.schemas.get(compareName)
  if (!base || !compare) return undefined
  let diffs = schemaDiffs.get(comparison)
  if (!diffs) schemaDiffs.set(comparison, (diffs = new Map()))
  const key = JSON.stringify([baseName, compareName])
  let diff = diffs.get(key)
  if (!diff) diffs.set(key, (diff = compareSchemas(base, compare)))
  return diff
}

const ORDER: Record<ChangeEntry['change'], number> = { changed: 0, added: 1, removed: 2, noncomparable: 3 }

function group(comparison: Comparison, kind: ObjectKind): ChangeEntry[] {
  const entries: ChangeEntry[] = []
  const collect = (names: Iterable<string>, side: StandSide, only: ChangeKind[]) => {
    for (const name of names) {
      const change = changeOf(comparison, side, kind, name)
      if (change === undefined || change === 'unchanged' || !only.includes(change)) continue
      const diff = kind === 'schema' && change === 'changed' ? schemaDiffOf(comparison, name, name) : undefined
      entries.push(diff ? { kind, name, change, side, counts: diff.counts, textOnly: diff.textOnly } : { kind, name, change, side })
    }
  }
  const objects = (stand: Stand) => (kind === 'schema' ? stand.schemas : stand.pcrs).keys()
  collect(objects(comparison.compare), 'compare', ['changed', 'added', 'noncomparable'])
  collect(objects(comparison.base), 'base', ['removed', 'noncomparable'])
  return entries.sort((a, b) => ORDER[a.change] - ORDER[b.change] || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** Änderungsliste: Schemen and PCRs, sorted geändert, neu, entfernt, nicht vergleichbar and then by name. */
export function changeList(comparison: Comparison): ChangeList {
  const schemas = group(comparison, 'schema')
  const pcrs = group(comparison, 'pcr')
  return { schemas, pcrs, identical: schemas.length === 0 && pcrs.length === 0 }
}
