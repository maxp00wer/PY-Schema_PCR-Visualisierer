import { Monitor, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'
import { de } from '@/i18n/de'

const ICONS = { light: Sun, dark: Moon, system: Monitor } as const

export function ThemeToggle() {
  const { preference, cycle } = useTheme()
  const Icon = ICONS[preference]
  const label = `${de.theme.toggle} (${de.theme[preference]})`

  return (
    <Button variant="ghost" size="icon" onClick={cycle} aria-label={label} title={label}>
      <Icon />
    </Button>
  )
}
