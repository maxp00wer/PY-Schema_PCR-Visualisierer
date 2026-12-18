import { type ReactNode, useEffect, useRef } from 'react'
import { Network } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { SourceRef } from '@/model'

/** Building blocks shared by the detail views: the header and the rows (raw line + Fundstelle). */

function Source({ source }: { source: SourceRef }) {
  return (
    <span className="ml-auto max-w-full shrink-0 text-right font-mono text-xs [overflow-wrap:anywhere] text-muted-foreground">
      {de.detail.sourceRef(source.fileName, source.line)}
    </span>
  )
}

/**
 * One line of the detail column: original line in mono (tabs kept), optional tag, Fundstelle. Deactivated lines are muted.
 * A line too long for the column is cut with „…“ so it never runs under the Fundstelle; the tooltip shows the full line
 * (plus `hint`, e.g. the deactivated hint). The raw line keeps a minimum width: if the Fundstelle (long file name) does
 * not fit beside it, the Fundstelle wraps to its own right-aligned line below, and breaks inside itself if it is wider
 * than the column. With `onActivate` the row is a button (Verweis).
 */
export function SourceRow({
  text,
  source,
  deactivated = false,
  tag,
  hint,
  current = false,
  onActivate,
  activateTitle,
}: {
  text: string
  source: SourceRef
  deactivated?: boolean
  tag?: string
  hint?: string
  /** The highlighted Schemazeile: marked and scrolled into view. */
  current?: boolean
  /** Makes the row a Verweis (button: mouse and Enter), e.g. a Fundstelle that opens its PCR. */
  onActivate?: () => void
  /** Tooltip line of a Verweis row, below the line itself. */
  activateTitle?: string
}) {
  const ref = useRef<HTMLLIElement>(null)
  const line = text.trimEnd()
  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: 'center' })
  }, [current])
  return (
    <li
      ref={ref}
      aria-current={current || undefined}
      className={cn(
        'flex flex-wrap items-baseline gap-x-3 py-0.5',
        deactivated && 'text-muted-foreground',
        current && '-mx-1 rounded-sm bg-accent px-1 text-accent-foreground',
      )}
      title={[line, hint, onActivate && activateTitle].filter(Boolean).join('\n')}
    >
      {onActivate ? (
        <button
          type="button"
          onClick={onActivate}
          className="-mx-1 flex w-full min-w-0 flex-1 flex-wrap items-baseline gap-x-3 rounded-sm px-1 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RowContent line={line} tag={tag} source={source} />
        </button>
      ) : (
        <RowContent line={line} tag={tag} source={source} />
      )}
    </li>
  )
}

function RowContent({ line, tag, source }: { line: string; tag?: string; source: SourceRef }) {
  return (
    <>
      <code className="min-w-[min(20ch,100%)] flex-1 truncate font-mono text-[13px] whitespace-pre [tab-size:8]">{line}</code>
      {tag && <span className="shrink-0 text-xs">{tag}</span>}
      <Source source={source} />
    </>
  )
}

export function DetailHeader({
  badge,
  name,
  text,
  meta,
  onOpen,
  actions,
}: {
  badge: ReactNode
  name: string
  text: string
  meta: string
  /** „Als Diagramm öffnen“ (schema and PCR only, never for a Fehlendes Objekt). */
  onOpen?: () => void
  /** Further buttons next to „Als Diagramm öffnen“ (e.g. „Dokumentation erstellen“). */
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1 border-b pb-3">
      <div className="flex items-center gap-2">
        {badge}
        <h2 className="font-mono text-base font-semibold">{name}</h2>
      </div>
      {text && <p className="text-sm">{text}</p>}
      <p className="text-xs text-muted-foreground">{meta}</p>
      {(onOpen || actions) && (
        <div className="mt-1 flex flex-wrap gap-2">
          {onOpen && (
            <Button variant="outline" size="sm" onClick={onOpen}>
              <Network aria-hidden />
              {de.detail.openAsDiagram}
            </Button>
          )}
          {actions}
        </div>
      )}
    </div>
  )
}
