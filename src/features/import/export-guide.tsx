import { ChevronRight } from 'lucide-react'
import { useId } from 'react'
import { de } from '@/i18n/de'

/** Zugeklappter Abschnitt „Wie erzeuge ich den Export?“ of the start page (native disclosure, keyboard-operable). */
export function ExportGuide() {
  const titleId = useId()
  const t = de.exportGuide
  return (
    <details aria-labelledby={titleId} className="group w-full text-left text-sm">
      <summary
        id={titleId}
        className="flex cursor-pointer list-none items-center gap-1 rounded-md font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden"
      >
        <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
        {t.title}
      </summary>
      <ol className="mt-2 list-decimal space-y-1 pl-9 text-muted-foreground">
        <li>{t.runReport}</li>
        <li>{t.includeSubobjects}</li>
        <li>
          {t.saveBefore}
          <span className="font-medium text-foreground">{t.savePath}</span>
          {t.saveAfter}
        </li>
        <li>{t.loadFile}</li>
      </ol>
    </details>
  )
}

/** Feedback-Satz of the start page: address as mailto link, selectable and copyable as text. */
export function FeedbackNote() {
  const t = de.feedback
  return (
    <p className="text-sm text-muted-foreground">
      {t.before}
      <a
        href={`mailto:${t.address}`}
        className="rounded-sm font-medium break-all text-primary underline underline-offset-2 outline-none select-text focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {t.address}
      </a>
      {t.after}
    </p>
  )
}
