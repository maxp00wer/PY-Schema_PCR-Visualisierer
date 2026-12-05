import type { Stand } from '@/model'
import { topN, type Frequency } from './count'
import { median, percentile } from './stats'

/**
 * Strukturbilanz, part Querverweis-Index (#60): pure numbers over a Stand for `npm run accept:real`.
 * Reads only the Querverweis-Index of the Stand (`Stand.index`), parses nothing itself.
 * A Fundstelle of a Lohnart is one hit in the index.
 */
export interface XrefBalance {
  readonly wageTypes: WageTypeRoles
  /** Fundstellen je Lohnart; undefined without wage types. */
  readonly hitsPerWageType: HitsPerWageType | undefined
  /** The 10 wage types with the most Fundstellen: most first, then by name. */
  readonly mostHitWageTypes: readonly Frequency[]
  /** Distinct Operationen im Index. */
  readonly operations: number
  /** PCRs je Operation (a PCR counts once, however many of its lines use the operation); undefined without operations. */
  readonly pcrsPerOperation: MedianMax | undefined
  /** The 10 operations in the most PCRs: most first, then by name. */
  readonly mostUsedOperations: readonly Frequency[]
  /** Hits flagged „nur über deaktivierte Aufrufe erreichbar“, per index part (unreachable objects are not flagged). */
  readonly onlyViaDeactivated: OnlyViaDeactivated
}

/** Distinct Lohnarten im Index, each in exactly one group by the roles of its hits. */
export interface WageTypeRoles {
  readonly count: number
  readonly onlyProcessed: number
  readonly onlyGenerated: number
  readonly both: number
}

/** Median as in the Schemastruktur (mean of the two middle values), p90 nach Nearest-Rank. */
export interface HitsPerWageType {
  readonly median: number
  readonly p90: number
  readonly max: number
}

export interface MedianMax {
  readonly median: number
  readonly max: number
}

export interface OnlyViaDeactivated {
  readonly calls: number
  readonly operations: number
  readonly wageTypes: number
}

const TOP = 10

export function xrefBalance(stand: Stand): XrefBalance {
  const { calls, operations, wageTypes } = stand.index
  const roles = [...wageTypes.values()].map((hits) => new Set(hits.map((h) => h.role)))
  const hitsPerWageType = [...wageTypes.values()].map((hits) => hits.length)
  const pcrsByOperation = [...operations].map(([name, hits]) => [name, new Set(hits.map((h) => h.pcr)).size] as const)
  const pcrsPerOperation = pcrsByOperation.map(([, pcrs]) => pcrs)
  return {
    wageTypes: {
      count: wageTypes.size,
      onlyProcessed: roles.filter((r) => r.size === 1 && r.has('processed')).length,
      onlyGenerated: roles.filter((r) => r.size === 1 && r.has('generated')).length,
      both: roles.filter((r) => r.size === 2).length,
    },
    hitsPerWageType:
      hitsPerWageType.length === 0
        ? undefined
        : { median: median(hitsPerWageType)!, p90: percentile(hitsPerWageType, 90)!, max: max(hitsPerWageType) },
    mostHitWageTypes: topN(
      [...wageTypes].map(([name, hits]) => [name, hits.length] as const),
      TOP,
    ),
    operations: operations.size,
    pcrsPerOperation:
      pcrsPerOperation.length === 0 ? undefined : { median: median(pcrsPerOperation)!, max: max(pcrsPerOperation) },
    mostUsedOperations: topN(pcrsByOperation, TOP),
    onlyViaDeactivated: { calls: flagged(calls), operations: flagged(operations), wageTypes: flagged(wageTypes) },
  }
}

/** Hits of one index part with the flag „nur über deaktivierte Aufrufe erreichbar“. */
const flagged = (part: ReadonlyMap<string, readonly { readonly onlyViaDeactivated: boolean }[]>) =>
  [...part.values()].reduce((n, hits) => n + hits.filter((h) => h.onlyViaDeactivated).length, 0)

// reduce instead of Math.max(...values): a D000 has thousands of wage types, too many arguments for a call.
const max = (values: readonly number[]) => values.reduce((a, b) => Math.max(a, b))
