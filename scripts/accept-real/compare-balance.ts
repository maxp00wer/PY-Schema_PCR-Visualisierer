/**
 * Vergleichsbilanz of `npm run accept:real` (PROJ-5): what the Vergleich of a Vergleichspaar finds, in numbers.
 * Pure function over the two Stände; the console lines come from `formatCompareBalance` (format.ts).
 */
import type { Stand } from '@/model'
import { changesBelowOf } from '@/features/compare/changes-below'
import { changeList, changeOf, compareStands, type ChangeEntry, type ChangeKind } from '@/features/compare/compare'
import { namePartner } from '@/features/compare/diagram-marks'
import type { DiffCounts } from '@/features/compare/schema-diff'

/** Objects of one Art (Schemen or PCRs) per Änderungsart, and the summed Zahlen of the geänderten ones. */
export interface KindBalance {
  /** Objects per Änderungsart; unverändert counts the objects of the Vergleichsstand. */
  readonly objects: Record<ChangeKind, number>
  /** Geänderte, neue and entfernte Zeilen (Schemen) bzw. Fälle (PCRs), over all geänderten objects. */
  readonly counts: DiffCounts
  /** Object names per Änderungsart except unverändert, in the order of the Änderungsliste. */
  readonly names: Record<Exclude<ChangeKind, 'unchanged'>, readonly string[]>
}

export interface CompareBalance {
  readonly schemas: KindBalance
  readonly pcrs: KindBalance
  /** „Keine Unterschiede“. */
  readonly identical: boolean
  /** Per Hauptschema of the Vergleichsstand: its Änderungsart and whether it shows „Änderungen darunter“. */
  readonly mainSchemas: readonly { readonly name: string; readonly change: ChangeKind; readonly below: boolean }[]
}

function kindBalance(entries: readonly ChangeEntry[], all: Iterable<ChangeKind>): KindBalance {
  const objects: Record<ChangeKind, number> = { unchanged: 0, changed: 0, added: 0, removed: 0, noncomparable: 0 }
  for (const change of all) if (change === 'unchanged') objects.unchanged++
  for (const e of entries) objects[e.change]++
  const counts = { changed: 0, added: 0, removed: 0 }
  for (const e of entries) {
    counts.changed += e.counts?.changed ?? 0
    counts.added += e.counts?.added ?? 0
    counts.removed += e.counts?.removed ?? 0
  }
  const names = { changed: [] as string[], added: [] as string[], removed: [] as string[], noncomparable: [] as string[] }
  for (const e of entries) names[e.change].push(e.name)
  return { objects, counts, names }
}

/** Compares `base` (Ausgangsstand) with `compare` (Vergleichsstand) as the app does and sums up the result. */
export function compareBalance(base: Stand, compare: Stand): CompareBalance {
  const comparison = compareStands(base, compare)
  const list = changeList(comparison)
  const below = changesBelowOf(comparison, namePartner(comparison))
  const changes = (prefix: string) =>
    [...comparison.compareObjects].filter(([key]) => key.startsWith(prefix)).map(([, change]) => change)
  return {
    schemas: kindBalance(list.schemas, changes('schema:')),
    pcrs: kindBalance(list.pcrs, changes('pcr:')),
    identical: list.identical,
    mainSchemas: compare.mainSchemas.map((name) => ({
      name,
      change: changeOf(comparison, 'compare', 'schema', name) ?? 'unchanged',
      below: below.below('schema', name),
    })),
  }
}
