import { type ReactNode, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { TypeBadge } from '@/components/type-badge'
import { pcrDiffOf, schemaDiffOf, type Comparison, type StandSide } from '@/features/compare/compare'
import { PcrComparison, type SideRefs } from '@/features/compare/pcr-comparison'
import { SchemaComparison } from '@/features/compare/schema-comparison'
import { Button } from '@/components/ui/button'
import { ModeToggle, type PcrMode, PcrRefsProvider, PcrView } from '@/features/pcr-view'
import { de } from '@/i18n/de'
import { sourceKey, type Export, type MissingObject, type Pcr, type Schema, type SourceRef, type Stand } from '@/model'
import { CallSitesSection, type SchemaLineRef } from '@/features/xref/call-sites'
import { OperationDetail } from '@/features/xref/operation-detail'
import { WageTypeDetail } from '@/features/xref/wage-type-detail'
import { DocumentationButton } from '@/features/documentation/documentation-dialog'
import { DetailHeader, SourceRow } from './detail-rows'
import type { Selection } from './selection'

/** What „Als Diagramm öffnen“ makes the new Diagrammwurzel. */
export type OpenAsDiagram = (root: { readonly kind: 'schema' | 'pcr'; readonly name: string }) => void

/**
 * Right column: details of the shown selection (the Detailauswahl, or where jumps to called PCRs led). „Zurück“ is
 * only there with `onBack` (a Verlauf exists); it stays outside the shown content so it keeps the focus.
 */
export function DetailPanel({
  stand,
  comparison,
  selection,
  navigationCount = 0,
  onOpenAsDiagram,
  onJump,
  onOpenSchemaLine,
  onMarkLine,
  onBack,
  mark,
  documentation = false,
  example = false,
}: {
  stand: Stand
  /** The Vergleich, if any: source of the Gegenüberstellung. */
  comparison?: Comparison
  selection: Selection | undefined
  /** Changes with every jump and „Zurück“: a PCR shown that way starts aufgeklappt and „Lesbar“. */
  navigationCount?: number
  /** „Als Diagramm öffnen“; without it the views offer no such button (an object of the Ausgangsstand in a Vergleich). */
  onOpenAsDiagram?: OpenAsDiagram
  /** Jump to a called PCR (or its fehlendes Objekt); not called for a Selbstaufruf. */
  onJump?: (target: Selection) => void
  /** Click on a calling Schemazeile: its schema becomes Diagrammwurzel with the line marked (from outside). */
  onOpenSchemaLine?: (line: SchemaLineRef) => void
  /** Gegenüberstellung: click on a line of the Vergleichsstand marks it in the diagram (if its schema is the root). */
  onMarkLine?: (line: SchemaLineRef) => void
  onBack?: () => void
  /** Kennzeichen above the view (Vergleich: neu, entfernt, nicht vergleichbar). */
  mark?: ReactNode
  /** Offers „Dokumentation erstellen“ for a shown schema of the Stand (never in a Vergleich). */
  documentation?: boolean
  /** The Stand is the Beispiel (PROJ-11): its Dokumentation says „Beispieldaten“. */
  example?: boolean
}) {
  return (
    <>
      {onBack && (
        <Button variant="ghost" size="sm" className="mb-2 -ml-2" onClick={onBack}>
          <ArrowLeft aria-hidden />
          {de.detail.back}
        </Button>
      )}
      {mark}
      <DetailContent
        stand={stand}
        comparison={comparison}
        selection={selection}
        navigationCount={navigationCount}
        onOpenAsDiagram={onOpenAsDiagram}
        onJump={onJump}
        onOpenSchemaLine={onOpenSchemaLine}
        onMarkLine={onMarkLine}
        documentation={documentation}
        example={example}
      />
    </>
  )
}

function DetailContent({
  stand,
  comparison,
  selection,
  navigationCount,
  onOpenAsDiagram,
  onJump,
  onOpenSchemaLine,
  onMarkLine,
  documentation,
  example,
}: {
  stand: Stand
  comparison?: Comparison
  selection: Selection | undefined
  navigationCount: number
  onOpenAsDiagram?: OpenAsDiagram
  onJump?: (target: Selection) => void
  onOpenSchemaLine?: (line: SchemaLineRef) => void
  onMarkLine?: (line: SchemaLineRef) => void
  documentation: boolean
  example: boolean
}) {
  if (selection?.kind === 'comparison' && selection.objectKind === 'schema' && comparison) {
    const diff = schemaDiffOf(comparison, selection.baseName, selection.compareName)
    if (diff)
      return (
        <SchemaComparison
          key={`${selection.baseName}:${selection.compareName}`}
          baseName={selection.baseName}
          compareName={selection.compareName}
          diff={diff}
          gapBefore={selection.gapBefore}
          onMarkLine={onMarkLine}
        />
      )
  }
  if (selection?.kind === 'comparison' && selection.objectKind === 'pcr' && comparison) {
    const diff = pcrDiffOf(comparison, selection.baseName, selection.compareName)
    const base = comparison.base.pcrs.get(selection.baseName)
    const compare = comparison.compare.pcrs.get(selection.compareName)
    if (diff && base && compare)
      return (
        <PcrComparison
          key={`${selection.baseName}:${selection.compareName}:${navigationCount}`}
          base={base}
          compare={compare}
          diff={diff}
          refs={sideRefs(comparison, onJump)}
        />
      )
  }
  if (selection?.kind === 'schema' || selection?.kind === 'schema-line') {
    const name = selection.kind === 'schema' ? selection.name : selection.schema
    const schema = stand.schemas.get(name)
    if (schema)
      return (
        <SchemaDetail
          schema={schema}
          main={stand.mainSchemas.includes(schema.name)}
          lineNo={selection.kind === 'schema-line' ? selection.lineNo : undefined}
          callSites={<CallSitesSection stand={stand} object={{ kind: 'schema', name: schema.name }} onJump={onJump} onOpenSchemaLine={onOpenSchemaLine} />}
          onOpen={onOpenAsDiagram && (() => onOpenAsDiagram({ kind: 'schema', name: schema.name }))}
          actions={documentation && <DocumentationButton stand={stand} start={{ kind: 'schema', name: schema.name }} example={example} />}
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
          callSites={
            <CallSitesSection
              stand={stand}
              object={{ kind: 'pcr', name: pcr.name }}
              marked={selection.callers?.map((line) => line.source)}
              onJump={onJump}
              onOpenSchemaLine={onOpenSchemaLine}
            />
          }
          marked={selection.source}
          onOpen={onOpenAsDiagram && (() => onOpenAsDiagram({ kind: 'pcr', name: pcr.name }))}
          actions={documentation && <DocumentationButton stand={stand} start={{ kind: 'pcr', name: pcr.name }} example={example} />}
          onJump={
            onJump &&
            ((name) =>
              onJump(stand.pcrs.has(name) ? { kind: 'pcr', name } : { kind: 'missing', objectKind: 'pcr', name }))
          }
          onJumpToWageType={onJump && ((name) => onJump({ kind: 'wage-type', name }))}
          onJumpToOperation={onJump && ((name) => onJump({ kind: 'operation', name }))}
        />
      )
  }
  if (selection?.kind === 'wage-type')
    return (
      <WageTypeDetail key={`${selection.name}:${navigationCount}`} stand={stand} wageType={selection.name} onJump={onJump} />
    )
  if (selection?.kind === 'operation')
    return (
      <OperationDetail key={`${selection.name}:${navigationCount}`} stand={stand} operation={selection.name} onJump={onJump} />
    )
  if (selection?.kind === 'missing') {
    const missing = stand.missing.find((m) => m.kind === selection.objectKind && m.name === selection.name)
    if (missing) return <MissingDetail stand={stand} missing={missing} onJump={onJump} onOpenSchemaLine={onOpenSchemaLine} />
  }
  if (selection?.kind === 'export') {
    const exp = stand.exports[selection.index]
    if (exp) return <ExportDetail exp={exp} />
  }
  return <p className="text-xs text-muted-foreground">{de.shell.emptyDetails}</p>
}

/**
 * Verweis-Kontext of both sides of a PCR-Gegenüberstellung: a Verweis lands in the Stand of its side (the Ausgangsstand
 * with `side: 'base'`).
 */
function sideRefs(comparison: Comparison, onJump?: (target: Selection) => void): SideRefs {
  const refsOf = (side: StandSide) => {
    const stand = side === 'base' ? comparison.base : comparison.compare
    const go = onJump && ((target: Selection) => onJump(side === 'base' ? { ...target, side } : target))
    return {
      isMissing: (name: string) => !stand.pcrs.has(name),
      onOpen:
        go && ((name: string) => go(stand.pcrs.has(name) ? { kind: 'pcr', name } : { kind: 'missing', objectKind: 'pcr', name })),
      onOpenWageType: go && ((name: string) => go({ kind: 'wage-type', name })),
      onOpenOperation: go && ((name: string) => go({ kind: 'operation', name })),
    }
  }
  return { base: refsOf('base'), compare: refsOf('compare') }
}

function SchemaDetail({
  schema,
  main,
  lineNo,
  callSites,
  onOpen,
  actions,
}: {
  schema: Schema
  main: boolean
  /** Schemazeile to highlight. */
  lineNo?: string
  /** Abschnitt „Aufgerufen aus“, above the lines. */
  callSites: ReactNode
  onOpen?: () => void
  /** Further buttons in the header („Dokumentation erstellen“). */
  actions?: ReactNode
}) {
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type={main ? 'schema' : 'subSchema'} />}
        name={schema.name}
        text={schema.text}
        meta={de.detail.occurrences(schema.occurrences.length)}
        onOpen={onOpen}
        actions={actions}
      />
      {callSites}
      <ul aria-label={de.detail.lines} className="flex flex-col overflow-auto">
        {schema.lines.map((line) => (
          <SourceRow
            key={sourceKey(line.source)}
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

/** PCR detail: header, „Aufgerufen aus“ (both modes) and the PCR-Ansicht or – after „Rohzeilen“ – the raw lines. */
function PcrDetail({
  pcr,
  isMissing,
  callSites,
  marked,
  onOpen,
  actions,
  onJump,
  onJumpToWageType,
  onJumpToOperation,
}: {
  pcr: Pcr
  /** Whether a called PCR is missing in the Stand (Verweise in the PCR-Ansicht). */
  isMissing: (name: string) => boolean
  /** Abschnitt „Aufgerufen aus“ (Aufrufstellen of the current Diagrammzusammenhang marked). */
  callSites: ReactNode
  /** Fundstelle of a line: its Fall is marked in the PCR-Ansicht (shown „Lesbar“ first). */
  marked?: SourceRef
  onOpen?: () => void
  /** Further buttons in the header („Dokumentation erstellen“). */
  actions?: ReactNode
  /** Click on a Verweis to another PCR. */
  onJump?: (name: string) => void
  /** Click on a Lohnart in the PCR-Ansicht. */
  onJumpToWageType?: (wageType: string) => void
  /** Click on an Operationsname in the PCR-Ansicht. */
  onJumpToOperation?: (operation: string) => void
}) {
  const [mode, setMode] = useState<PcrMode>('readable')
  const view = useRef<HTMLDivElement>(null)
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
        actions={actions}
      />
      {callSites}
      <ModeToggle mode={mode} onChange={setMode} />
      {mode === 'readable' ? (
        <div ref={view} className="contents">
          <PcrRefsProvider value={{ isMissing, onOpen: openRef, onOpenWageType: onJumpToWageType, onOpenOperation: onJumpToOperation }}>
            <PcrView pcr={pcr} marked={marked} />
          </PcrRefsProvider>
        </div>
      ) : (
        <ul aria-label={de.detail.lines} className="flex flex-col overflow-auto">
          {pcr.lines.map((line) => (
            <SourceRow key={sourceKey(line.source)} text={line.raw} source={line.source} />
          ))}
        </ul>
      )}
    </section>
  )
}

function MissingDetail({
  stand,
  missing,
  onJump,
  onOpenSchemaLine,
}: {
  stand: Stand
  missing: MissingObject
  onJump?: (target: Selection) => void
  onOpenSchemaLine?: (line: SchemaLineRef) => void
}) {
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type={missing.kind === 'pcr' ? 'pcr' : 'subSchema'} />}
        name={missing.name}
        text={de.detail.missing.status}
        meta={de.detail.missing.callerCount(missing.callers.length)}
      />
      <CallSitesSection stand={stand} object={missing} onJump={onJump} onOpenSchemaLine={onOpenSchemaLine} />
    </section>
  )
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
