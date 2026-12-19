import { FlaskConical, GitCompareArrows } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { de } from '@/i18n/de'

/**
 * Kennzeichnung „Beispieldaten“ at the top of the app, while the Beispiel is the loaded Stand. With `onCompare` it
 * offers „Beispiel vergleichen“.
 */
export function ExampleMark({ onCompare }: { readonly onCompare?: () => void }) {
  return (
    <div
      role="note"
      aria-label={de.example.mark}
      className="flex shrink-0 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-b border-b-warning bg-card px-3 py-1 text-xs"
    >
      <span className="inline-flex items-center gap-1.5 font-semibold text-warning">
        <FlaskConical className="size-3.5" aria-hidden />
        {de.example.mark}
      </span>
      <span className="text-muted-foreground">{de.example.note}</span>
      {onCompare && (
        <Button variant="outline" size="xs" onClick={onCompare}>
          <GitCompareArrows aria-hidden />
          {de.example.compare}
        </Button>
      )}
    </div>
  )
}
