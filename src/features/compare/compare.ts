/**
 * Baustein Vergleich (PROJ-5, ADR 0005): compares two Stände on the model, without React.
 *
 * Objects are paired over Art + Name (schema with schema, PCR with PCR). Rauschen never counts: header, date,
 * Fundstellen, print order, inhaltsgleiche Wiederholungen and the split into exports are not part of what is
 * compared. „Geändert“ means the object's own Schemazeilen or PCR-Fälle differ, not a called object.
 */
import type { Call, ObjectKind, Pcr, PcrCase, Schema, Stand } from '@/model'
import { allCases, caseLineTypes, comparePcrs, type PcrDiff } from './pcr-diff'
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
  /** Geändertes Schema: Zahl der geänderten, neuen und entfernten Zeilen; geänderte PCR: of Fällen. */
  readonly counts?: DiffCounts
  /** Geändertes Objekt: „nur Text“ (only texts of Schemazeilen resp. comments of PCR-Zeilen differ). */
  readonly textOnly?: boolean
  /** Geänderte PCR: „Entscheidung geändert“ (the Entscheidungsoperation of a Fall differs). */
  readonly decisionChanged?: boolean
}

/** Änderungsliste: groups Schemen and PCRs, without unveränderte Objekte. */
export interface ChangeList {
  readonly schemas: readonly ChangeEntry[]
  readonly pcrs: readonly ChangeEntry[]
  /** „Keine Unterschiede“: both Stände are equal. */
  readonly identical: boolean
}

/** Parameters of every query of this module (not a new Vergleich). */
export interface CompareOptions {
  /** „Nur Text ausblenden“: Nur-Text-Änderungen (Schemazeilen, PCR-Fälle) do not count and are not shown. */
  readonly hideTextOnly?: boolean
}

const objectKey = (kind: ObjectKind, name: string) => `${kind}:${name}`

/**
 * Zahlen of a Gegenüberstellung as shown: with „Nur Text ausblenden“ without the geänderten Zeilen bzw. Fälle that
 * differ only in text resp. comments.
 */
export function visibleCounts(diff: SchemaDiff | PcrDiff, { hideTextOnly = false }: CompareOptions = {}): DiffCounts {
  if (!hideTextOnly) return diff.counts
  const changes =
    'rows' in diff ? diff.rows : [...allCases(diff.branches.flatMap((b) => b.wageTypes.flatMap((wt) => wt.cases)))]
  const textOnly = changes.filter((c) => c.change === 'changed' && c.textOnly).length
  return { ...diff.counts, changed: diff.counts.changed - textOnly }
}

/** Whether a Gegenüberstellung shows any difference (see `visibleCounts`). */
export function hasVisibleChanges(diff: SchemaDiff | PcrDiff, options: CompareOptions = {}): boolean {
  const { changed, added, removed } = visibleCounts(diff, options)
  return changed + added + removed > 0
}

/** Content of a Schemazeile without Zeilennummer, Rohzeile and Fundstelle. */
function schemaContent(schema: Schema): string {
  return JSON.stringify(schema.lines.map((l) => [l.function, l.par1, l.par2, l.par3, l.par4, l.deactivated, l.text]))
}

/**
 * Content of a PCR per Fall (ESG + Lohnart + Variablenargument): Operationsfolge as raw fields and the Zeilentypen per
 * operation (so the split into Folgezeilen does not count), and the comments.
 */
function pcrContent(pcr: Pcr): string {
  const cases = new Map<string, unknown>()
  const walk = (esg: string, wageType: string, pcrCase: PcrCase) => {
    cases.set(JSON.stringify([esg, wageType, pcrCase.variableKey]), [
      pcrCase.operations.map((o) => o.raw),
      caseLineTypes(pcrCase),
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
 * are not fehlend in the other one and have a vergleichbaren caller, or no caller at all while the other Stand has no
 * Fehlenden Objekte (vollständig). A Selbstaufruf is no caller, so recursion terminates; deactivated calls count.
 * What stays outside the fixpoint is nicht vergleichbar.
 */
function markNoncomparable(stand: Stand, other: Stand, objects: Map<string, ChangeKind>, onlyIn: ChangeKind) {
  const missingInOther = new Set(other.missing.map((m) => objectKey(m.kind, m.name)))
  // A Stand with Fehlenden Objekten is a nachweislich unvollständiger Export: an object without any caller may just
  // not have been exported there, so it only starts the fixpoint if the other Stand is vollständig.
  const otherComplete = other.missing.length === 0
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
    else if (otherComplete && !missingInOther.has(key) && (callers.get(key)?.size ?? 0) === 0) reach(key)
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
const diffs = new WeakMap<Comparison, Map<string, SchemaDiff | PcrDiff>>()

function cached<T extends SchemaDiff | PcrDiff>(comparison: Comparison, key: string, compute: () => T): T {
  let cache = diffs.get(comparison)
  if (!cache) diffs.set(comparison, (cache = new Map()))
  let diff = cache.get(key)
  if (!diff) cache.set(key, (diff = compute()))
  return diff as T
}

/**
 * Gegenüberstellung of the schema `baseName` of the Ausgangsstand with the schema `compareName` of the
 * Vergleichsstand; undefined if one of them has no content in its Stand.
 */
export function schemaDiffOf(comparison: Comparison, baseName: string, compareName: string): SchemaDiff | undefined {
  const base = comparison.base.schemas.get(baseName)
  const compare = comparison.compare.schemas.get(compareName)
  if (!base || !compare) return undefined
  return cached(comparison, JSON.stringify(['schema', baseName, compareName]), () => compareSchemas(base, compare))
}

/**
 * Gegenüberstellung of the PCR `baseName` of the Ausgangsstand with the PCR `compareName` of the Vergleichsstand;
 * undefined if one of them has no content in its Stand.
 */
export function pcrDiffOf(comparison: Comparison, baseName: string, compareName: string): PcrDiff | undefined {
  const base = comparison.base.pcrs.get(baseName)
  const compare = comparison.compare.pcrs.get(compareName)
  if (!base || !compare) return undefined
  return cached(comparison, JSON.stringify(['pcr', baseName, compareName]), () => comparePcrs(base, compare))
}

/** Zahlen and Kennzeichen of a geänderten object for the Änderungsliste; undefined if nothing is left to show. */
function detailsOf(
  comparison: Comparison,
  kind: ObjectKind,
  name: string,
  options: CompareOptions,
): Partial<ChangeEntry> | undefined {
  const diff = kind === 'schema' ? schemaDiffOf(comparison, name, name) : pcrDiffOf(comparison, name, name)
  if (!diff) return {}
  if (!hasVisibleChanges(diff, options)) return undefined
  return {
    counts: visibleCounts(diff, options),
    textOnly: diff.textOnly,
    ...('decisionChanged' in diff && { decisionChanged: diff.decisionChanged }),
  }
}

const ORDER: Record<ChangeEntry['change'], number> = { changed: 0, added: 1, removed: 2, noncomparable: 3 }

function group(comparison: Comparison, kind: ObjectKind, options: CompareOptions): ChangeEntry[] {
  const entries: ChangeEntry[] = []
  const collect = (names: Iterable<string>, side: StandSide, only: ChangeKind[]) => {
    for (const name of names) {
      const change = changeOf(comparison, side, kind, name)
      if (change === undefined || change === 'unchanged' || !only.includes(change)) continue
      const details = change === 'changed' ? detailsOf(comparison, kind, name, options) : {}
      if (details) entries.push({ kind, name, change, side, ...details })
    }
  }
  const objects = (stand: Stand) => (kind === 'schema' ? stand.schemas : stand.pcrs).keys()
  collect(objects(comparison.compare), 'compare', ['changed', 'added', 'noncomparable'])
  collect(objects(comparison.base), 'base', ['removed', 'noncomparable'])
  return entries.sort((a, b) => ORDER[a.change] - ORDER[b.change] || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/**
 * Änderungsliste: Schemen and PCRs, sorted geändert, neu, entfernt, nicht vergleichbar and then by name. With
 * „Nur Text ausblenden“ Nur-Text-Objekte are left out and the Zahlen do not count Nur-Text-Änderungen.
 */
export function changeList(comparison: Comparison, options: CompareOptions = {}): ChangeList {
  const schemas = group(comparison, 'schema', options)
  const pcrs = group(comparison, 'pcr', options)
  return { schemas, pcrs, identical: schemas.length === 0 && pcrs.length === 0 }
}
