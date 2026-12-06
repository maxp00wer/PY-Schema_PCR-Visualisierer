import { describe, expect, it } from 'vitest'
import { median, percentile } from './stats'

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

describe('percentile (Nearest-Rank)', () => {
  it('takes the value at rank ⌈p/100 · n⌉ of the sorted values', () => {
    expect(percentile(range(10), 90)).toBe(9)
    expect(percentile(range(100), 99)).toBe(99)
    expect(percentile([3, 1, 2], 50)).toBe(2)
    expect(percentile([7, 1, 4, 2], 99)).toBe(7)
  })

  it('gives the single value for a single value', () => {
    expect(percentile([42], 90)).toBe(42)
    expect(percentile([42], 99)).toBe(42)
  })

  it('gives undefined without values', () => {
    expect(percentile([], 90)).toBeUndefined()
  })
})

describe('median', () => {
  it('takes the middle value, the mean of the two middle values for an even count', () => {
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeUndefined()
  })
})
