import { describe, expect, it } from 'vitest'
import { nextThemePreference, parseThemePreference, resolveTheme } from './theme'

describe('theme', () => {
  it('falls back to system for unknown stored values', () => {
    expect(parseThemePreference(null)).toBe('system')
    expect(parseThemePreference('blue')).toBe('system')
    expect(parseThemePreference('dark')).toBe('dark')
  })

  it('follows the OS setting when preference is system', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
  })

  it('cycles system → light → dark → system', () => {
    expect(nextThemePreference('system')).toBe('light')
    expect(nextThemePreference('light')).toBe('dark')
    expect(nextThemePreference('dark')).toBe('system')
  })
})
