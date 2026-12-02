import { useState } from 'react'
import { ThemeToggle } from '@/components/theme-toggle'
import { Toaster } from '@/components/ui/sonner'
import { DetailPanel } from '@/features/import/detail-panel'
import { EmptyState } from '@/features/import/empty-state'
import { OverviewTree } from '@/features/import/overview-tree'
import type { Selection } from '@/features/import/selection'
import { useImport } from '@/features/import/use-import'
import { de } from '@/i18n/de'
import { isEmptyStand } from '@/model'

export default function App() {
  const { stand, addFiles } = useImport()
  const [selection, setSelection] = useState<Selection>()
  const empty = isEmptyStand(stand)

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
        <aside aria-label={de.shell.navigation} className="w-[280px] shrink-0 overflow-auto border-r bg-card p-3">
          {empty ? (
            <p className="text-xs text-muted-foreground">{de.shell.emptyNavigation}</p>
          ) : (
            <OverviewTree stand={stand} selection={selection} onSelect={setSelection} />
          )}
        </aside>

        <main aria-label={de.shell.diagram} className="flex min-w-0 flex-1 items-center justify-center p-6">
          {empty ? (
            <EmptyState onFiles={addFiles} />
          ) : (
            <p className="max-w-md text-center text-sm text-muted-foreground">{de.diagramPlaceholder}</p>
          )}
        </main>

        <aside aria-label={de.shell.details} className="w-[400px] shrink-0 overflow-auto border-l bg-card p-3">
          <DetailPanel stand={stand} selection={selection} />
        </aside>
      </div>
      <Toaster position="bottom-right" />
    </div>
  )
}
