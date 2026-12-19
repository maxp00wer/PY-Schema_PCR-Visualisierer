import { FlaskConical } from 'lucide-react'
import { de } from '@/i18n/de'

/** Kennzeichnung „Beispieldaten“ at the top of the app, while the Beispiel is the loaded Stand. */
export function ExampleMark() {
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
    </div>
  )
}
