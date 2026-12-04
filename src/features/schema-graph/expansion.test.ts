import { describe, expect, it } from 'vitest'
import { NOTHING_EXPANDED, rootKey, toggleExpansion } from './expansion'

describe('toggleExpansion', () => {
  it('expands a collapsed occurrence and collapses an expanded one, leaving the others and the input alone', () => {
    const one = toggleExpansion(NOTHING_EXPANDED, 'A:001>schema:B')
    expect([...one]).toEqual(['A:001>schema:B'])
    expect(NOTHING_EXPANDED.size).toBe(0)

    const two = toggleExpansion(one, 'A:002>schema:C')
    expect([...toggleExpansion(two, 'A:001>schema:B')]).toEqual(['A:002>schema:C'])
    expect([...two]).toEqual(['A:001>schema:B', 'A:002>schema:C'])
  })
})

describe('rootKey', () => {
  it('tells a schema and a PCR of the same name apart', () => {
    expect(rootKey({ kind: 'schema', name: 'X' })).not.toBe(rootKey({ kind: 'pcr', name: 'X' }))
  })
})
