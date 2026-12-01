import { FileText } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { de } from '@/i18n/de'

export default function App() {
  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b px-4">
        <h1 className="text-base font-semibold text-primary">{de.app.name}</h1>
        <span className="text-xs text-muted-foreground">{de.app.tagline}</span>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside aria-label={de.shell.navigation} className="w-[280px] shrink-0 border-r bg-card p-3">
          <p className="text-xs text-muted-foreground">{de.shell.emptyNavigation}</p>
        </aside>

        <main aria-label={de.shell.diagram} className="flex min-w-0 flex-1 items-center justify-center p-6">
          <div className="flex max-w-md flex-col items-center gap-3 rounded-lg border-2 border-dashed p-10 text-center">
            <FileText className="size-8 text-muted-foreground" aria-hidden />
            <h2 className="text-base font-medium">{de.emptyState.title}</h2>
            <p className="text-sm text-muted-foreground">{de.emptyState.hint}</p>
          </div>
        </main>

        <aside aria-label={de.shell.details} className="w-[400px] shrink-0 border-l bg-card p-3">
          <p className="text-xs text-muted-foreground">{de.shell.emptyDetails}</p>
        </aside>
      </div>
    </div>
  )
}
