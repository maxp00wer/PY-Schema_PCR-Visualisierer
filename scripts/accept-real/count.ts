/** How often each key occurs among `items`, in order of first occurrence. */
export function countBy<T, K>(items: Iterable<T>, key: (item: T) => K): Map<K, number> {
  const counts = new Map<K, number>()
  for (const item of items) {
    const k = key(item)
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return counts
}

export interface Frequency {
  readonly name: string
  readonly count: number
}

/** The `n` most frequent names: highest count first, then by name. */
export function topN(counts: Iterable<readonly [string, number]>, n: number): Frequency[] {
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, n)
}
