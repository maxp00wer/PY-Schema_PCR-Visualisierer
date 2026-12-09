import type { BadgeType } from '@/components/type-badge'
import type { Selection } from '@/features/import/selection'
import { sameSource, type ObjectKind, type SourceRef, type Stand, type XrefHit } from '@/model'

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
  const called = (pcr: string) => (stand.index.calls.get(pcr) ?? []).some((call) => call.to.kind === 'pcr')
  const groups = [...byPcr].map(
    ([pcr, list]): HitGroup => ({
      pcr,
      state: !called(pcr) ? 'notCalled' : list[0].onlyViaDeactivated ? 'onlyViaDeactivated' : 'active',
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

/** Where a click on an Aufrufstelle leads: the calling Schemazeile, or the calling PCR line (its PCR with the Fall marked). */
export type CallSiteTarget =
  | { readonly kind: 'schema-line'; readonly schema: string; readonly lineNo: string }
  | { readonly kind: 'pcr-line'; readonly pcr: string; readonly source: SourceRef }

/** Aufrufstelle: the calling Schemazeile or PCR line of one call. */
export interface CallSite {
  /** Raw text of the calling line (the caller's name if the line is not in the Stand). */
  readonly text: string
  readonly source: SourceRef
  readonly deactivated: boolean
  readonly target: CallSiteTarget
}

export interface CallSites {
  /** All calls on the object, in Stand order. */
  readonly sites: readonly CallSite[]
  /** The object is a Hauptschema (a schema no Schemazeile calls). */
  readonly main: boolean
}

/** Aufrufstellen of a schema, a PCR or a Fehlendes Objekt (from the Querverweis-Index). */
export function callSites(stand: Stand, object: { readonly kind: ObjectKind; readonly name: string }): CallSites {
  const calls = (stand.index.calls.get(object.name) ?? []).filter((call) => call.to.kind === object.kind)
  const sites = calls.map((call): CallSite => {
    const from = call.from
    const { owner, fallback, target } =
      from.kind === 'pcr-line'
        ? {
            owner: stand.pcrs.get(from.pcr),
            fallback: from.pcr,
            target: { kind: 'pcr-line', pcr: from.pcr, source: call.source } as const,
          }
        : {
            owner: stand.schemas.get(from.schema),
            fallback: `${from.schema} ${from.lineNo}`,
            target: { kind: 'schema-line', schema: from.schema, lineNo: from.lineNo } as const,
          }
    const lines: readonly { raw: string; source: SourceRef }[] = owner?.lines ?? []
    const line = lines.find((l) => sameSource(l.source, call.source))
    return { text: line?.raw ?? fallback, source: call.source, deactivated: call.deactivated, target }
  })
  return { sites, main: object.kind === 'schema' && stand.mainSchemas.includes(object.name) }
}

/** Gruppen of the Suche, in their fixed order. */
export const SEARCH_GROUPS = ['schemas', 'pcrs', 'wageTypes', 'operations'] as const
export type SearchGroupId = (typeof SEARCH_GROUPS)[number]

/** A group shows at most this many hits unless shown in full („+ N weitere“). */
export const SEARCH_LIMIT = 8

/** Suchtreffer: an object of the Stand whose name (or, for a schema, Kurztext) contains the Suchtext. */
export interface SearchHit {
  readonly kind: 'schema' | 'pcr' | 'wage-type' | 'operation'
  readonly badge: BadgeType
  /** SAP identifier (raw text for an unknown operation). */
  readonly name: string
  /** Kurztext of a schema, else empty. */
  readonly text: string
  /** Fehlendes Objekt (called, but in no export). */
  readonly missing: boolean
  /** Detailauswahl the hit triggers. */
  readonly selection: Selection
}

export interface SearchGroup {
  readonly id: SearchGroupId
  /** The first `SEARCH_LIMIT` hits (all of them for a group shown in full), best first. */
  readonly hits: readonly SearchHit[]
  readonly total: number
}

/**
 * Suche: hits per group in fixed order (empty groups left out). Case-insensitive substring match on the name,
 * for schemas also on the Kurztext. Rank: exact name, name starts with, name contains, only Kurztext;
 * ties keep the order of the Stand. An empty Suchtext finds nothing.
 */
export function search(stand: Stand, text: string, showAll: ReadonlySet<SearchGroupId> = new Set()): SearchGroup[] {
  const query = text.trim().toUpperCase()
  if (query === '') return []
  const candidates = searchCandidates(stand)
  return SEARCH_GROUPS.flatMap((id) => {
    const ranked = candidates[id]
      .map((hit, index) => ({ hit, index, rank: rankOf(hit, query) }))
      .filter((entry) => entry.rank !== undefined)
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.index - b.index)
      .map((entry) => entry.hit)
    if (ranked.length === 0) return []
    const hits = showAll.has(id) ? ranked : ranked.slice(0, SEARCH_LIMIT)
    return [{ id, hits, total: ranked.length }]
  })
}

/** 0 exact name, 1 name starts with, 2 name contains, 3 only the Kurztext contains; undefined: no hit. */
function rankOf(hit: SearchHit, query: string): number | undefined {
  const name = hit.name.toUpperCase()
  if (name === query) return 0
  if (name.startsWith(query)) return 1
  if (name.includes(query)) return 2
  if (hit.text.toUpperCase().includes(query)) return 3
  return undefined
}

/** All searchable objects per group in Stand order (cached per Stand: typing does not rebuild them). */
const candidateCache = new WeakMap<Stand, Record<SearchGroupId, SearchHit[]>>()

function searchCandidates(stand: Stand): Record<SearchGroupId, SearchHit[]> {
  const cached = candidateCache.get(stand)
  if (cached) return cached
  const main = new Set(stand.mainSchemas)
  const hit = (kind: SearchHit['kind'], badge: BadgeType, name: string, selection: Selection, text = ''): SearchHit => ({
    kind,
    badge,
    name,
    text,
    missing: selection.kind === 'missing',
    selection,
  })
  const missing = (kind: 'schema' | 'pcr') =>
    stand.missing
      .filter((m) => m.kind === kind)
      .map((m) => hit(kind, kind === 'pcr' ? 'pcr' : 'subSchema', m.name, { kind: 'missing', objectKind: kind, name: m.name }))
  const candidates: Record<SearchGroupId, SearchHit[]> = {
    schemas: [
      ...[...stand.schemas.values()].map((schema) =>
        hit('schema', main.has(schema.name) ? 'schema' : 'subSchema', schema.name, { kind: 'schema', name: schema.name }, schema.text),
      ),
      ...missing('schema'),
    ],
    pcrs: [...[...stand.pcrs.keys()].map((name) => hit('pcr', 'pcr', name, { kind: 'pcr', name })), ...missing('pcr')],
    wageTypes: [...stand.index.wageTypes.keys()].map((name) => hit('wage-type', 'wageType', name, { kind: 'wage-type', name })),
    operations: [...stand.index.operations.keys()].map((name) => hit('operation', 'operation', name, { kind: 'operation', name })),
  }
  candidateCache.set(stand, candidates)
  return candidates
}
