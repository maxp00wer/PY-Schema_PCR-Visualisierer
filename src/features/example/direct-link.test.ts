import { describe, expect, it } from 'vitest'
import { asksForExample, withoutExample } from './direct-link'

describe('asksForExample', () => {
  it('is true when the address has the parameter beispiel, with or without a value', () => {
    expect(asksForExample('?beispiel')).toBe(true)
    expect(asksForExample('?beispiel=')).toBe(true)
    expect(asksForExample('?beispiel=nein')).toBe(true)
    expect(asksForExample('?quelle=dsag&beispiel')).toBe(true)
  })

  it('is false without the parameter', () => {
    expect(asksForExample('')).toBe(false)
    expect(asksForExample('?')).toBe(false)
    expect(asksForExample('?beispiele')).toBe(false)
    expect(asksForExample('?quelle=beispiel')).toBe(false)
  })
})

describe('withoutExample', () => {
  it('drops beispiel and keeps the path, the other parameters as written and the hash', () => {
    expect(withoutExample('https://x.github.io/Schema-Lupe/?beispiel')).toBe('https://x.github.io/Schema-Lupe/')
    expect(withoutExample('https://x.github.io/sub/index.html?a=1&beispiel=ja&b=%20c#oben')).toBe(
      'https://x.github.io/sub/index.html?a=1&b=%20c#oben',
    )
    expect(withoutExample('http://h/?beispiel&beispiel=2#x')).toBe('http://h/#x')
  })

  it('leaves an address without beispiel unchanged', () => {
    expect(withoutExample('http://h/p/?a=1&beispiele=2#x')).toBe('http://h/p/?a=1&beispiele=2#x')
  })
})
