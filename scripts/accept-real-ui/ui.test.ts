import { describe, expect, test } from 'vitest'
import { hitOptionName } from './ui'

describe('hitOptionName', () => {
  test('matches the hit „badge name text“ of exactly this name', () => {
    const name = hitOptionName('ZX20')
    expect(name.test('USC ZX20 Bruttofindung')).toBe(true)
    expect(name.test('PCR ZX20 Fehlend')).toBe(true)
    expect(name.test('OP ZX20')).toBe(true)
    expect(name.test('PCR ZX201')).toBe(false)
    expect(name.test('PCR AZX20')).toBe(false)
  })

  test('takes regex special characters in the name literally', () => {
    const name = hitOptionName('A.B+')
    expect(name.test('OP A.B+')).toBe(true)
    expect(name.test('OP AXBB')).toBe(false)
  })

  test('a raw-text name matches the accessible name, whose white space is collapsed and trimmed', () => {
    expect(hitOptionName('GCYGD005B ').test('OP GCYGD005B')).toBe(true)
    expect(hitOptionName('AB  CD').test('OP AB CD')).toBe(true)
    expect(hitOptionName('AB  CD').test('OP AB')).toBe(false)
  })
})
