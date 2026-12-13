/**
 * Baustein Vergleich (PROJ-5, ADR 0005): compares two Stände on the model, without React.
 *
 * Objects are paired over Art + Name (schema with schema, PCR with PCR). Rauschen never counts: header, date,
 * Fundstellen, print order, inhaltsgleiche Wiederholungen and the split into exports are not part of what is
 * compared. „Geändert“ means the object's own Schemazeilen or PCR-Fälle differ, not a called object.
 */
import type { ObjectKind, Pcr, PcrCase, Schema, Stand } from '@/model'
import { compareSchemas, type DiffCounts, type SchemaDiff } from './schema-diff'

/** Änderungsart of an object. */
export type ChangeKind = 'unchanged' | 'changed' | 'added' | 'removed'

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

/** Compares the Ausgangsstand with the Vergleichsstand (Zuordnung over Art + Name). */
export function compareStands(base: Stand, compare: Stand): Comparison {
  const baseObjects = new Map<string, ChangeKind>()
  const compareObjects = new Map<string, ChangeKind>()
  compareKind('schema', base.schemas, compare.schemas, schemaContent, baseObjects, compareObjects)
  compareKind('pcr', base.pcrs, compare.pcrs, pcrContent, baseObjects, compareObjects)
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

const ORDER: Record<ChangeEntry['change'], number> = { changed: 0, added: 1, removed: 2 }

function group(comparison: Comparison, kind: ObjectKind): ChangeEntry[] {
  const entries: ChangeEntry[] = []
  const collect = (names: Iterable<string>, side: StandSide, only: ChangeKind[]) => {
    for (const name of names) {
      const change = changeOf(comparison, side, kind, name)
      if (change === undefined || change === 'unchanged' || !only.includes(change)) continue
      const diff = kind === 'schema' && change === 'changed' ? schemaDiffOf(comparison, name, name) : undefined
      entries.push(diff ? { kind, name, change, counts: diff.counts, textOnly: diff.textOnly } : { kind, name, change })
    }
  }
  const objects = (stand: Stand) => (kind === 'schema' ? stand.schemas : stand.pcrs).keys()
  collect(objects(comparison.compare), 'compare', ['changed', 'added'])
  collect(objects(comparison.base), 'base', ['removed'])
  return entries.sort((a, b) => ORDER[a.change] - ORDER[b.change] || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** Änderungsliste: Schemen and PCRs, sorted geändert, neu, entfernt and then by name. */
export function changeList(comparison: Comparison): ChangeList {
  const schemas = group(comparison, 'schema')
  const pcrs = group(comparison, 'pcr')
  return { schemas, pcrs, identical: schemas.length === 0 && pcrs.length === 0 }
}
