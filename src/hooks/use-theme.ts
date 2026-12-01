import { useCallback, useEffect, useState } from 'react'
import {
  THEME_STORAGE_KEY,
  nextThemePreference,
  parseThemePreference,
  resolveTheme,
  type ThemePreference,
} from '@/lib/theme'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() =>
    parseThemePreference(localStorage.getItem(THEME_STORAGE_KEY)),
  )

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY)
    const apply = () => {
      const resolved = resolveTheme(preference, media.matches)
      document.documentElement.classList.toggle('dark', resolved === 'dark')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [preference])

  const cycle = useCallback(() => {
    setPreference((current) => {
      const next = nextThemePreference(current)
      localStorage.setItem(THEME_STORAGE_KEY, next)
      return next
    })
  }, [])

  return { preference, cycle }
}
