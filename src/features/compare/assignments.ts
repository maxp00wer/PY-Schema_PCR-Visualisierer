/**
 * Manuelle Zuordnung (PROJ-5, ADR 0005), part of the Baustein Vergleich, without React: pairs an object of the
 * Ausgangsstand with an object of the same Art under another name in the Vergleichsstand (e.g. `D000` ↔ `ZD00`).
 * Manual Zuordnungen come in addition to the Zuordnung over Art + Name: the Änderungsliste only uses the
 * Namenszuordnung, the wirksame Partner for diagram and Gegenüberstellung takes them into account.
 */
import type { ObjectKind } from '@/model'
import { namePartner, type PartnerLookup } from './diagram-marks'
import {
  changeList,
  compareStands,
  pcrDiffOf,
  schemaDiffOf,
  visibleCounts,
  type ChangeList,
  type CompareOptions,
  type Comparison,
  type StandSide,
} from './compare'

/** A manual Zuordnung: the object `baseName` of the Ausgangsstand with `compareName` of the Vergleichsstand. */
export interface Assignment {
  readonly kind: ObjectKind
  readonly baseName: string
  readonly compareName: string
}

/** Entry of the group „Zuordnungen“. */
export interface AssignmentEntry extends Assignment {
  /** Zahl der Abweichungen of the pair; undefined if one of them has no content in its Stand. */
  readonly differences?: number
}

/** Änderungsliste with the group „Zuordnungen“ (in the order they were made). */
export interface ChangeListWithAssignments extends ChangeList {
  readonly assignments: readonly AssignmentEntry[]
}

/**
 * Änderungsliste of `comparison` (Namenszuordnung only) plus the manual Zuordnungen. With „Nur Text ausblenden“
 * (`options`) Nur-Text-Änderungen do not count as Abweichungen.
 */
export function changeListWith(
  comparison: Comparison,
  assignments: readonly Assignment[],
  options: CompareOptions = {},
): ChangeListWithAssignments {
  return {
    ...changeList(comparison, options),
    assignments: assignments.map((a) => ({ ...a, ...differencesOf(comparison, a, options) })),
  }
}

/** Zahl der Abweichungen of a pair: geänderte, neue and entfernte Zeilen (schema) resp. Fälle (PCR). */
function differencesOf(
  comparison: Comparison,
  { kind, baseName, compareName }: Assignment,
  options: CompareOptions,
): Partial<AssignmentEntry> {
  const diff = (kind === 'schema' ? schemaDiffOf : pcrDiffOf)(comparison, baseName, compareName)
  if (!diff) return {}
  const { changed, added, removed } = visibleCounts(diff, options)
  return { differences: changed + added + removed }
}

/**
 * Wirksamer Partner for diagram, Gegenüberstellung and „Änderungen darunter“: the partner over the name, else the
 * first manual partner made. Called objects are not assigned along with their caller.
 */
export function effectivePartner(comparison: Comparison, assignments: readonly Assignment[]): PartnerLookup {
  const byName = namePartner(comparison)
  return (kind, compareName) =>
    byName(kind, compareName) ??
    assignments.find((a) => a.kind === kind && a.compareName === compareName)?.baseName
}

const samePair = (a: Assignment, b: Assignment) =>
  a.kind === b.kind && a.baseName === b.baseName && a.compareName === b.compareName

/** Zuordnen: adds the pair at the end (the order decides the wirksamen Partner); a known pair stays as it is. */
export function addAssignment(assignments: readonly Assignment[], pair: Assignment): readonly Assignment[] {
  return assignments.some((a) => samePair(a, pair)) ? assignments : [...assignments, pair]
}

/** Lösen: removes the pair. */
export function removeAssignment(assignments: readonly Assignment[], pair: Assignment): readonly Assignment[] {
  return assignments.filter((a) => !samePair(a, pair))
}

/** The object „Zuordnen …“ starts from: a neues (Vergleichsstand) or entferntes (Ausgangsstand) object. */
export interface AssignmentSource {
  readonly kind: ObjectKind
  readonly side: StandSide
  readonly name: string
}

/** Pair of `source` with the object `partner` of the other Stand. */
export const pairOf = (source: AssignmentSource, partner: string): Assignment =>
  source.side === 'compare'
    ? { kind: source.kind, baseName: partner, compareName: source.name }
    : { kind: source.kind, baseName: source.name, compareName: partner }

/** Choice of „Zuordnen …“: the objects of the same Art of the other Stand, sorted by name, without known partners. */
export function assignmentCandidates(
  comparison: Comparison,
  assignments: readonly Assignment[],
  source: AssignmentSource,
): string[] {
  const other = source.side === 'compare' ? comparison.base : comparison.compare
  return [...(source.kind === 'schema' ? other.schemas : other.pcrs).keys()]
    .filter((name) => !assignments.some((a) => samePair(a, pairOf(source, name))))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/**
 * „Tauschen“: the Vergleichsstand becomes the Ausgangsstand and vice versa, so neu and entfernt turn around. The
 * manual Zuordnungen stay, with swapped sides.
 */
export function swapComparison(
  comparison: Comparison,
  assignments: readonly Assignment[],
): { comparison: Comparison; assignments: readonly Assignment[] } {
  return {
    comparison: compareStands(comparison.compare, comparison.base),
    assignments: swapAssignments(assignments),
  }
}

/** The manual Zuordnungen after „Tauschen“: same pairs, swapped sides. */
export const swapAssignments = (assignments: readonly Assignment[]): readonly Assignment[] =>
  assignments.map(({ kind, baseName, compareName }) => ({ kind, baseName: compareName, compareName: baseName }))
