/** Kennzahlen of the Strukturbilanz over plain numbers (shared by all its parts). */

const sorted = (values: readonly number[]) => [...values].sort((a, b) => a - b)

/** Median: the middle value, the mean of the two middle values for an even count; undefined without values. */
export function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined
  const s = sorted(values)
  const mid = s.length >> 1
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/**
 * Perzentil `p` (0 < p ≤ 100) nach Nearest-Rank: the value at rank ⌈p/100 · n⌉ of the sorted values,
 * always one of the values (p90 of 1…10 = 9, p99 of 1…100 = 99). Undefined without values.
 */
export function percentile(values: readonly number[], p: number): number | undefined {
  if (values.length === 0) return undefined
  // p · n first: (p / 100) · n can overshoot an integer (0,07 · 100 = 7,000…01) and skip a rank.
  const rank = Math.max(1, Math.ceil((p * values.length) / 100))
  return sorted(values)[rank - 1]
}
