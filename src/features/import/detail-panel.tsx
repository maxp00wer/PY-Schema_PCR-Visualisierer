import type { ReactNode } from 'react'
import { TypeBadge } from '@/components/type-badge'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { sameSource, type Call, type Export, type MissingObject, type Pcr, type Schema, type SourceRef, type Stand } from '@/model'
import type { Selection } from './selection'

/** Right column: details of the selected element. */
export function DetailPanel({ stand, selection }: { stand: Stand; selection: Selection | undefined }) {
  if (selection?.kind === 'schema') {
    const schema = stand.schemas.get(selection.name)
    if (schema) return <SchemaDetail schema={schema} main={stand.mainSchemas.includes(schema.name)} />
  }
  if (selection?.kind === 'pcr') {
    const pcr = stand.pcrs.get(selection.name)
    if (pcr) return <PcrDetail pcr={pcr} />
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
    <span className="shrink-0 font-mono text-xs text-muted-foreground">
      {de.detail.sourceRef(source.fileName, source.line)}
    </span>
  )
}

/** One line of the detail column: original line in mono (tabs kept), optional tag, Fundstelle. Deactivated lines are muted. */
function SourceRow({
  text,
  source,
  deactivated = false,
  tag,
  title,
}: {
  text: string
  source: SourceRef
  deactivated?: boolean
  tag?: string
  title?: string
}) {
  return (
    <li className={cn('flex items-baseline gap-3 py-0.5', deactivated && 'text-muted-foreground')} title={title}>
      <code className="min-w-0 flex-1 font-mono text-[13px] whitespace-pre [tab-size:8]">{text.trimEnd()}</code>
      {tag && <span className="shrink-0 text-xs">{tag}</span>}
      <Source source={source} />
    </li>
  )
}

const rowKey = (source: SourceRef) => `${source.fileName}:${source.line}`

function DetailHeader({ badge, name, text, meta }: { badge: ReactNode; name: string; text: string; meta: string }) {
  return (
    <div className="flex flex-col gap-1 border-b pb-3">
      <div className="flex items-center gap-2">
        {badge}
        <h2 className="font-mono text-base font-semibold">{name}</h2>
      </div>
      {text && <p className="text-sm">{text}</p>}
      <p className="text-xs text-muted-foreground">{meta}</p>
    </div>
  )
}

function SchemaDetail({ schema, main }: { schema: Schema; main: boolean }) {
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type={main ? 'schema' : 'subSchema'} />}
        name={schema.name}
        text={schema.text}
        meta={de.detail.occurrences(schema.occurrences.length)}
      />
      <ul aria-label={de.detail.lines} className="flex flex-col overflow-auto">
        {schema.lines.map((line) => (
          <SourceRow
            key={rowKey(line.source)}
            text={line.raw}
            source={line.source}
            deactivated={line.deactivated}
            title={line.deactivated ? de.detail.deactivated : undefined}
          />
        ))}
      </ul>
    </section>
  )
}

function PcrDetail({ pcr }: { pcr: Pcr }) {
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type="pcr" />}
        name={pcr.name}
        text={pcr.text}
        meta={de.detail.occurrences(pcr.occurrences.length)}
      />
      <ul aria-label={de.detail.lines} className="flex flex-col overflow-auto">
        {pcr.lines.map((line) => (
          <SourceRow key={rowKey(line.source)} text={line.raw} source={line.source} />
        ))}
      </ul>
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
    [de.detail.export.variant, de.variants[exp.variant]],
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
