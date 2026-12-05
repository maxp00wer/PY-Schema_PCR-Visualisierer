/** Kennzahlen of the Strukturbilanz over plain numbers (shared by all its parts). */

/** Median and maximum of a Kennzahl, the shape several parts of the Strukturbilanz report. */
export interface MedianMax {
  readonly median: number
  readonly max: number
}

/**
 * All Kennzahlen of one set of values, sorted once. Min and max are the ends of the sorted values,
 * not `Math.min(...values)`: a D000 has over 100.000 Fälle, too many arguments for a call.
 */
export interface Summary extends MedianMax {
  readonly min: number
  /** Perzentil `p` (0 < p ≤ 100) nach Nearest-Rank, see `percentile`. */
  percentile(p: number): number
}

/** The Kennzahlen of the values; undefined without values. */
export function summarize(values: readonly number[]): Summary | undefined {
  if (values.length === 0) return undefined
  const s = sorted(values)
  return { min: s[0], median: sortedMedian(s), max: s[s.length - 1], percentile: (p) => sortedPercentile(s, p) }
}

/** Median: the middle value, the mean of the two middle values for an even count; undefined without values. */
export function median(values: readonly number[]): number | undefined {
  return summarize(values)?.median
}

/**
 * Perzentil `p` (0 < p ≤ 100) nach Nearest-Rank: the value at rank ⌈p/100 · n⌉ of the sorted values,
 * always one of the values (p90 of 1…10 = 9, p99 of 1…100 = 99). Undefined without values.
 */
export function percentile(values: readonly number[], p: number): number | undefined {
  return summarize(values)?.percentile(p)
}

const sorted = (values: readonly number[]) => [...values].sort((a, b) => a - b)

function sortedMedian(s: readonly number[]): number {
  const mid = s.length >> 1
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

function sortedPercentile(s: readonly number[], p: number): number {
  // p · n first: (p / 100) · n can overshoot an integer (0,07 · 100 = 7,000…01) and skip a rank.
  const rank = Math.max(1, Math.ceil((p * s.length) / 100))
  return s[rank - 1]
}
