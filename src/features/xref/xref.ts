import type { Stand, XrefHit } from '@/model'

/**
 * Baustein „Querverweise“: queries over the Stand for the detail column (no React, like the overview groups).
 * Everything comes from the Querverweis-Index and the Stand (ADR 0001); nothing is computed from the export.
 */

/**
 * Zustand of a PCR group: `active`, reachable only via deactivated calls, or „nicht aufgerufen“
 * (no Aufrufstelle in the index – a direct query, no reachability of its own).
 */
export type HitGroupState = 'active' | 'onlyViaDeactivated' | 'notCalled'

/** The Fundstellen of one PCR, in print order. */
export interface HitGroup {
  readonly pcr: string
  readonly state: HitGroupState
  readonly hits: readonly XrefHit[]
}

/** Fundstellenliste: groups per PCR – active ones in Stand order, then „nur über deaktivierte Aufrufe“, then „nicht aufgerufen“. */
export interface HitList {
  readonly groups: readonly HitGroup[]
  /** Kopfzahlen: number of PCRs and of lines. */
  readonly pcrCount: number
  readonly lineCount: number
}

/** Fundstellenliste of a Lohnart, one list per Rolle. A line with both roles is in both lists. */
export interface WageTypeHits {
  readonly processed: HitList
  readonly generated: HitList
  /** Startzustand of all groups: expanded with at most `EXPANDED_LIMIT` lines over both roles. */
  readonly expanded: boolean
}

/** A list with at most this many lines starts with all groups expanded, a longer one collapsed. */
export const EXPANDED_LIMIT = 50

export function wageTypeHits(stand: Stand, wageType: string): WageTypeHits {
  const hits = stand.index.wageTypes.get(wageType) ?? []
  const processed = hitList(stand, hits.filter((hit) => hit.role === 'processed'))
  const generated = hitList(stand, hits.filter((hit) => hit.role === 'generated'))
  return { processed, generated, expanded: processed.lineCount + generated.lineCount <= EXPANDED_LIMIT }
}

const STATE_ORDER: readonly HitGroupState[] = ['active', 'onlyViaDeactivated', 'notCalled']

/** Groups hits per PCR (Stand order, then by state) with the lines of each PCR in print order. */
export function hitList(stand: Stand, hits: readonly XrefHit[]): HitList {
  const byPcr = new Map<string, XrefHit[]>()
  for (const hit of hits) {
    const list = byPcr.get(hit.pcr)
    if (list) list.push(hit)
    else byPcr.set(hit.pcr, [hit])
  }
  const standOrder = new Map([...stand.pcrs.keys()].map((name, index) => [name, index]))
  const groups = [...byPcr].map(
    ([pcr, list]): HitGroup => ({
      pcr,
      state: !stand.index.calls.has(pcr) ? 'notCalled' : list[0].onlyViaDeactivated ? 'onlyViaDeactivated' : 'active',
      hits: list,
    }),
  )
  groups.sort(
    (a, b) =>
      STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) ||
      (standOrder.get(a.pcr) ?? 0) - (standOrder.get(b.pcr) ?? 0),
  )
  return { groups, pcrCount: groups.length, lineCount: hits.length }
}

/** Fundstellenliste of an Operation: its PCR lines grouped per PCR. */
export interface OperationHits {
  readonly list: HitList
  /** Startzustand of all groups: expanded with at most `EXPANDED_LIMIT` lines. */
  readonly expanded: boolean
  /** The Schema-Lupe does not know the operation (its key in the index is the raw text). */
  readonly unknown: boolean
}

export function operationHits(stand: Stand, operation: string): OperationHits {
  const hits = stand.index.operations.get(operation) ?? []
  const list = hitList(stand, hits)
  const unknown = hits.some((hit) => hit.line.operations.some((o) => !o.known && o.name === operation))
  return { list, expanded: list.lineCount <= EXPANDED_LIMIT, unknown }
}
