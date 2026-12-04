import { type ReactNode, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Network } from 'lucide-react'
import { TypeBadge } from '@/components/type-badge'
import { Button } from '@/components/ui/button'
import { ModeToggle, type PcrMode, PcrRefsProvider, PcrView } from '@/features/pcr-view'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import {
  sameSource,
  type Call,
  type Export,
  type MissingObject,
  type Pcr,
  type PcrLine,
  type Schema,
  type SourceRef,
  type Stand,
} from '@/model'
import type { Selection } from './selection'

/** What „Als Diagramm öffnen“ makes the new Diagrammwurzel. */
export type OpenAsDiagram = (root: { readonly kind: 'schema' | 'pcr'; readonly name: string }) => void

/**
 * Right column: details of the shown selection (the Detailauswahl, or where jumps to called PCRs led). „Zurück“ is
 * only there with `onBack` (a Verlauf exists); it stays outside the shown content so it keeps the focus.
 */
export function DetailPanel({
  stand,
  selection,
  navigationCount = 0,
  onOpenAsDiagram,
  onJump,
  onBack,
}: {
  stand: Stand
  selection: Selection | undefined
  /** Changes with every jump and „Zurück“: a PCR shown that way starts aufgeklappt and „Lesbar“. */
  navigationCount?: number
  onOpenAsDiagram: OpenAsDiagram
  /** Jump to a called PCR (or its fehlendes Objekt); not called for a Selbstaufruf. */
  onJump?: (target: Selection) => void
  onBack?: () => void
}) {
  return (
    <>
      {onBack && (
        <Button variant="ghost" size="sm" className="mb-2 -ml-2" onClick={onBack}>
          <ArrowLeft aria-hidden />
          {de.detail.back}
        </Button>
      )}
      <DetailContent
        stand={stand}
        selection={selection}
        navigationCount={navigationCount}
        onOpenAsDiagram={onOpenAsDiagram}
        onJump={onJump}
      />
    </>
  )
}

function DetailContent({
  stand,
  selection,
  navigationCount,
  onOpenAsDiagram,
  onJump,
}: {
  stand: Stand
  selection: Selection | undefined
  navigationCount: number
  onOpenAsDiagram: OpenAsDiagram
  onJump?: (target: Selection) => void
}) {
  if (selection?.kind === 'schema' || selection?.kind === 'schema-line') {
    const name = selection.kind === 'schema' ? selection.name : selection.schema
    const schema = stand.schemas.get(name)
    if (schema)
      return (
        <SchemaDetail
          schema={schema}
          main={stand.mainSchemas.includes(schema.name)}
          lineNo={selection.kind === 'schema-line' ? selection.lineNo : undefined}
          onOpen={() => onOpenAsDiagram({ kind: 'schema', name: schema.name })}
        />
      )
  }
  if (selection?.kind === 'pcr') {
    const pcr = stand.pcrs.get(selection.name)
    if (pcr)
      return (
        <PcrDetail
          // Every newly shown PCR (also after a jump or „Zurück“) starts aufgeklappt and with „Lesbar“.
          key={`${pcr.name}:${navigationCount}`}
          pcr={pcr}
          isMissing={(name) => !stand.pcrs.has(name)}
          callers={selection.callers}
          onOpen={() => onOpenAsDiagram({ kind: 'pcr', name: pcr.name })}
          onJump={
            onJump &&
            ((name) =>
              onJump(stand.pcrs.has(name) ? { kind: 'pcr', name } : { kind: 'missing', objectKind: 'pcr', name }))
          }
        />
      )
  }
  if (selection?.kind === 'missing') {
    const missing = stand.missing.find((m) => m.kind === selection.objectKind && m.name === selection.name)
    if (missing) return <MissingDetail stand={stand} missing={missing} />
  }
  if (selection?.kind === 'export') {
    const exp = stand.exports[selection.index]
    if (exp) return <ExportDetail exp={exp} />
  }
  return <p className="text-xs text-muted-foreground">{de.shell.emptyDetails}</p>
}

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
 * than the column.
 */
function SourceRow({
  text,
  source,
  deactivated = false,
  tag,
  hint,
  current = false,
}: {
  text: string
  source: SourceRef
  deactivated?: boolean
  tag?: string
  hint?: string
  /** The highlighted Schemazeile: marked and scrolled into view. */
  current?: boolean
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
      title={hint ? `${line}\n${hint}` : line}
    >
      <code className="min-w-[min(20ch,100%)] flex-1 truncate font-mono text-[13px] whitespace-pre [tab-size:8]">{line}</code>
      {tag && <span className="shrink-0 text-xs">{tag}</span>}
      <Source source={source} />
    </li>
  )
}

const rowKey = (source: SourceRef) => `${source.fileName}:${source.line}`

function DetailHeader({
  badge,
  name,
  text,
  meta,
  onOpen,
}: {
  badge: ReactNode
  name: string
  text: string
  meta: string
  /** „Als Diagramm öffnen“ (schema and PCR only, never for a Fehlendes Objekt). */
  onOpen?: () => void
}) {
  return (
    <div className="flex flex-col gap-1 border-b pb-3">
      <div className="flex items-center gap-2">
        {badge}
        <h2 className="font-mono text-base font-semibold">{name}</h2>
      </div>
      {text && <p className="text-sm">{text}</p>}
      <p className="text-xs text-muted-foreground">{meta}</p>
      {onOpen && (
        <Button variant="outline" size="sm" className="mt-1 self-start" onClick={onOpen}>
          <Network aria-hidden />
          {de.detail.openAsDiagram}
        </Button>
      )}
    </div>
  )
}

function SchemaDetail({
  schema,
  main,
  lineNo,
  onOpen,
}: {
  schema: Schema
  main: boolean
  /** Schemazeile to highlight. */
  lineNo?: string
  onOpen: () => void
}) {
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type={main ? 'schema' : 'subSchema'} />}
        name={schema.name}
        text={schema.text}
        meta={de.detail.occurrences(schema.occurrences.length)}
        onOpen={onOpen}
      />
      <ul aria-label={de.detail.lines} className="flex flex-col overflow-auto">
        {schema.lines.map((line) => (
          <SourceRow
            key={rowKey(line.source)}
            text={line.raw}
            source={line.source}
            deactivated={line.deactivated}
            hint={line.deactivated ? de.detail.deactivated : undefined}
            current={line.lineNo === lineNo}
          />
        ))}
      </ul>
    </section>
  )
}

/**
 * PCR detail: header, „aufgerufen aus“ (both modes) and the PCR-Ansicht or – after „Rohzeilen“ – the raw lines.
 * `callers`: for a PCR-Knoten called by a PCR, the lines of the calling PCR that call it.
 */
function PcrDetail({
  pcr,
  isMissing,
  callers,
  onOpen,
  onJump,
}: {
  pcr: Pcr
  /** Whether a called PCR is missing in the Stand (Verweise in the PCR-Ansicht). */
  isMissing: (name: string) => boolean
  callers?: readonly PcrLine[]
  onOpen: () => void
  /** Click on a Verweis to another PCR. */
  onJump?: (name: string) => void
}) {
  const [mode, setMode] = useState<PcrMode>('readable')
  const view = useRef<HTMLDivElement>(null)
  const caller = callers?.[0]?.pcr
  // Selbstaufruf: no jump, only back to the start of the PCR-Ansicht (its first entry gets the focus).
  const openRef = (name: string) => {
    if (name !== pcr.name) return onJump?.(name)
    view.current?.firstElementChild?.scrollIntoView({ block: 'start' })
    view.current?.querySelector<HTMLElement>('[role="treeitem"]')?.focus({ preventScroll: true })
  }
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type="pcr" />}
        name={pcr.name}
        text={pcr.text}
        meta={de.detail.occurrences(pcr.occurrences.length)}
        onOpen={onOpen}
      />
      {caller && callers && (
        <div className="flex flex-col gap-1 border-b pb-3">
          <h3 className="text-xs font-medium text-muted-foreground">{de.detail.calledFrom(caller)}</h3>
          <ul aria-label={de.detail.calledFrom(caller)} className="flex flex-col overflow-auto">
            {callers.map((line) => (
              <SourceRow key={rowKey(line.source)} text={line.raw} source={line.source} />
            ))}
          </ul>
        </div>
      )}
      <ModeToggle mode={mode} onChange={setMode} />
      {mode === 'readable' ? (
        <div ref={view} className="contents">
          <PcrRefsProvider value={{ isMissing, onOpen: openRef }}>
            <PcrView pcr={pcr} />
          </PcrRefsProvider>
        </div>
      ) : (
        <ul aria-label={de.detail.lines} className="flex flex-col overflow-auto">
          {pcr.lines.map((line) => (
            <SourceRow key={rowKey(line.source)} text={line.raw} source={line.source} />
          ))}
        </ul>
      )}
    </section>
  )
}

function MissingDetail({ stand, missing }: { stand: Stand; missing: MissingObject }) {
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type={missing.kind === 'pcr' ? 'pcr' : 'subSchema'} />}
        name={missing.name}
        text={de.detail.missing.status}
        meta={de.detail.missing.callerCount(missing.callers.length)}
      />
      <ul aria-label={de.detail.missing.callers} className="flex flex-col overflow-auto">
        {missing.callers.map((call) => (
          <SourceRow
            key={rowKey(call.source)}
            text={callerText(stand, call)}
            source={call.source}
            deactivated={call.deactivated}
            tag={call.deactivated ? de.detail.deactivated : undefined}
          />
        ))}
      </ul>
    </section>
  )
}

/** Calling line as printed in the detail column: its raw line (schema or PCR line), else the caller's name. */
function callerText(stand: Stand, call: Call): string {
  const owner = call.from.kind === 'pcr-line' ? stand.pcrs.get(call.from.pcr) : stand.schemas.get(call.from.schema)
  const lines: readonly { raw: string; source: SourceRef }[] = owner?.lines ?? []
  const line = lines.find((l) => sameSource(l.source, call.source))
  if (line) return line.raw
  return call.from.kind === 'pcr-line' ? call.from.pcr : `${call.from.schema} ${call.from.lineNo}`
}

function ExportDetail({ exp }: { exp: Export }) {
  const rows: [string, string][] = [
    [de.detail.export.date, exp.date || de.detail.export.none],
    [de.detail.export.title, exp.title || de.detail.export.none],
    [de.detail.export.objects, de.detail.export.objectCount(exp.schemaNames.length, exp.pcrNames.length)],
  ]
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-mono text-base font-semibold break-all">{exp.fileName}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
