import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { SchemaLine } from '@/model'
import type { SchemaLineRef } from '@/features/xref/call-sites'
import { summarizeUnchanged, type DiffBlock, type LineChange, type SchemaDiff, type SchemaLineDiff, type SchemaLineField } from './schema-diff'

/**
 * Gegenüberstellung of a schema pair in the detail column. From `xl` two columns (Ausgangsstand | Vergleichsstand),
 * below one column: entfernt struck through with −, neu with +, geändert as vorher/nachher. Abweichende Felder are
 * marked (not only by colour) and named as text, Kennzeichen „nur Text“, „aktiviert“, „deaktiviert“ are text.
 * Runs of unveränderte Zeilen are summarized and open by mouse or keyboard. With `onMarkLine`, a click on a line of the
 * Vergleichsstand (or its Zeilennummer, a button) marks it in the diagram.
 */
export function SchemaComparison({
  baseName,
  compareName,
  diff,
  gapBefore,
  onMarkLine,
}: {
  baseName: string
  compareName: string
  diff: SchemaDiff
  /** Lücke to scroll to: entfernte Zeilen before this line of the Vergleichsstand (`lines.length`: at the end). */
  gapBefore?: number
  /** Marks a line of the Vergleichsstand in the diagram. */
  onMarkLine?: (line: SchemaLineRef) => void
}) {
  const blocks = useMemo(() => summarizeUnchanged(diff.rows), [diff])
  /** Indices of the opened summaries (shared by both layouts). */
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set())
  const toggle = (index: number) =>
    setOpened((current) => {
      const next = new Set(current)
      if (!next.delete(index)) next.add(index)
      return next
    })
  const anchor = useMemo(() => (gapBefore === undefined ? undefined : anchorRow(diff.rows, gapBefore)), [diff, gapBefore])
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    // Both layouts carry the anchor; only the visible one has a layout box.
    const targets = section.current?.querySelectorAll<HTMLElement>('[data-anchor]') ?? []
    for (const target of targets) if (target.getClientRects().length > 0) target.scrollIntoView({ block: 'center' })
  }, [anchor])
  const { changed, added, removed } = diff.counts

  return (
    <section ref={section} aria-label={de.compare.juxtaposition.label} className="flex min-h-0 flex-col gap-3">
      <header className="space-y-0.5">
        <h2 className="font-mono text-base font-semibold break-all">
          {de.compare.juxtaposition.title(baseName, compareName)}
        </h2>
        <p className="font-mono text-xs text-muted-foreground">{de.compare.juxtaposition.base(baseName)}</p>
        <p className="font-mono text-xs text-muted-foreground">{de.compare.juxtaposition.compare(compareName)}</p>
        <p className="text-sm">
          <span>{de.compare.juxtaposition.differences(changed + added + removed)}</span>
          {changed + added + removed > 0 && (
            <span className="text-muted-foreground"> · {de.compare.lineCounts(changed, added, removed)}</span>
          )}
        </p>
      </header>
      <TwoColumns blocks={blocks} opened={opened} onToggle={toggle} anchor={anchor} onMark={onMarkLine} />
      <OneColumn blocks={blocks} opened={opened} onToggle={toggle} anchor={anchor} onMark={onMarkLine} />
    </section>
  )
}

/** First entfernte Zeile of the Lücke before line `gapBefore` of the Vergleichsstand. */
function anchorRow(rows: readonly SchemaLineDiff[], gapBefore: number): SchemaLineDiff | undefined {
  let seen = 0
  for (const row of rows) {
    if (row.change === 'removed' && seen === gapBefore) return row
    if (row.compare) seen++
  }
  return undefined
}

const TINT: Record<LineChange, string> = {
  unchanged: '',
  changed: 'bg-diff-changed-tint',
  added: 'bg-diff-added-tint',
  removed: 'bg-diff-removed-tint',
}
const SYMBOL_COLOUR: Record<LineChange, string> = {
  unchanged: '',
  changed: 'text-diff-changed',
  added: 'text-diff-added',
  removed: 'text-diff-removed',
}

/** Änderungsart as symbol (visible) plus text (for screen readers). */
export function ChangeSymbol({ change }: { change: LineChange }) {
  if (change === 'unchanged') return null
  const { symbol, text } = de.compare.changes[change]
  return (
    <>
      <span aria-hidden className={cn('font-mono font-semibold', SYMBOL_COLOUR[change])}>
        {symbol}
      </span>
      <span className="sr-only">{text}</span>
    </>
  )
}

/** Abweichendes Feld: bold and underlined, not only coloured. */
function Field({ value, marked }: { value: string; marked: boolean }) {
  if (!marked) return <span>{value}</span>
  return (
    <mark className="rounded-sm bg-transparent font-semibold text-foreground underline decoration-2 underline-offset-2">
      {value || (
        // An empty abweichendes Feld: a dash, named for screen readers.
        <>
          <span aria-hidden>{de.compare.juxtaposition.emptySymbol}</span>
          <span className="sr-only">{de.compare.juxtaposition.empty}</span>
        </>
      )}
    </mark>
  )
}

const PARAMS = ['par1', 'par2', 'par3', 'par4'] as const

/** Hints of a geänderte Zeile as text: the abweichenden Felder and „nur Text“ / „aktiviert“ / „deaktiviert“. */
function Hints({ row }: { row: SchemaLineDiff }) {
  if (row.change !== 'changed') return null
  const tags: string[] = []
  if (row.textOnly) tags.push(de.compare.textOnly)
  if (row.activation) tags.push(de.compare[row.activation])
  return (
    <span className="flex flex-wrap gap-x-2 font-sans text-xs">
      {tags.map((tag) => (
        <span key={tag} className="font-semibold">
          {tag}
        </span>
      ))}
      {!row.textOnly && !(row.fields.length === 1 && row.activation) && (
        <span>
          {de.compare.juxtaposition.changedFields(row.fields.map((f) => de.compare.juxtaposition.fields[f]).join(', '))}
        </span>
      )}
    </span>
  )
}

interface LayoutProps {
  blocks: readonly DiffBlock[]
  opened: ReadonlySet<number>
  onToggle: (index: number) => void
  anchor: SchemaLineDiff | undefined
  onMark?: (line: SchemaLineRef) => void
}

/**
 * Zeilennummer of a line of the Vergleichsstand: with `onMark` a button that marks the line in the diagram (the
 * keyboard way to what a click on the row does).
 */
function LineNo({ line, muted, onMark }: { line: SchemaLine; muted: boolean; onMark?: (line: SchemaLineRef) => void }) {
  if (!onMark) return <span className={cn(muted && 'text-muted-foreground')}>{line.lineNo}</span>
  const label = de.compare.juxtaposition.markLine(line.lineNo)
  return (
    <button
      type="button"
      // The name stays the Zeilennummer (cells are named by it); what it does is the description.
      title={label}
      onClick={(event) => {
        event.stopPropagation()
        onMark({ schema: line.schema, lineNo: line.lineNo })
      }}
      className={cn(
        'rounded-sm underline decoration-dotted underline-offset-2 hover:decoration-solid focus-visible:outline-2 focus-visible:outline-ring',
        muted && 'text-muted-foreground',
      )}
    >
      {line.lineNo}
    </button>
  )
}

/** Mouse: a click on a row with a line of the Vergleichsstand marks that line in the diagram. */
const markOnClick = (row: SchemaLineDiff, onMark?: (line: SchemaLineRef) => void) =>
  onMark && row.compare
    ? {
        onClick: () => onMark({ schema: row.compare!.schema, lineNo: row.compare!.lineNo }),
        className: 'cursor-pointer',
      }
    : { className: '' }

/** Button of a summarized run of unveränderte Zeilen, with the Zeilennummern of the Vergleichsstand. */
function Summary({ block, open, onToggle }: { block: DiffBlock; open: boolean; onToggle: () => void }) {
  const first = block.rows[0]?.compare?.lineNo ?? ''
  const last = block.rows.at(-1)?.compare?.lineNo ?? ''
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex w-full items-center gap-1 rounded-sm px-1 py-0.5 text-left text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <ChevronRight aria-hidden className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90')} />
      {de.compare.juxtaposition.unchanged(block.rows.length, first, last)}
    </button>
  )
}

/** Cells of one side of the wide table: Nr., Funktion, Parameter, Kennzeichen, Text (plus hints on the Vergleichsstand). */
function SideCells({
  line,
  row,
  hints,
  onMark,
}: {
  line: SchemaLine | undefined
  row: SchemaLineDiff
  hints?: ReactNode
  onMark?: (line: SchemaLineRef) => void
}) {
  const cell = 'px-1 py-0.5 align-top'
  if (!line) return <td colSpan={5} className={cell} />
  const marked = (field: SchemaLineField) => row.fields.includes(field)
  const removed = row.change === 'removed'
  return (
    <>
      <td className={cell}>
        <LineNo line={line} muted={row.change === 'unchanged'} onMark={onMark} />
      </td>
      <td className={cell}>
        <Field value={line.function} marked={marked('function')} />
      </td>
      <td className={cn(cell, 'whitespace-pre')}>
        {PARAMS.map((param, index) => (
          <span key={param}>
            {index > 0 && ' '}
            <Field value={line[param]} marked={marked(param)} />
            {' '.repeat(Math.max(0, 4 - line[param].length))}
          </span>
        ))}
      </td>
      <td className={cell}>
        <Field value={line.deactivated ? '*' : ''} marked={marked('flag')} />
      </td>
      <td className={cn(cell, 'break-words', removed && 'line-through')}>
        <Field value={line.text} marked={marked('text')} />
        {hints}
      </td>
    </>
  )
}

function TwoColumns({ blocks, opened, onToggle, anchor, onMark }: LayoutProps) {
  const t = de.compare.juxtaposition
  const head = 'px-1 py-0.5 text-left font-sans text-xs font-medium text-muted-foreground'
  const subHeads = [t.lineNo, t.function, t.params, t.flag, t.text]
  return (
    <table className="hidden w-full table-fixed border-collapse font-mono text-xs xl:table">
      <colgroup>
        <col className="w-5" />
        {[0, 1].map((side) => (
          <ColGroup key={side} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <th rowSpan={2} className={head}>
            <span className="sr-only">{t.change}</span>
          </th>
          <th colSpan={5} scope="colgroup" className={cn(head, 'text-foreground')}>
            {de.compare.base}
          </th>
          <th colSpan={5} scope="colgroup" className={cn(head, 'border-l text-foreground')}>
            {de.compare.compare}
          </th>
        </tr>
        <tr>
          {[0, 1].map((side) =>
            subHeads.map((label, index) => (
              <th key={`${side}:${label}`} scope="col" className={cn(head, side === 1 && index === 0 && 'border-l')}>
                {label}
              </th>
            )),
          )}
        </tr>
      </thead>
      <tbody>
        {blocks.map((block, index) =>
          block.kind === 'unchanged' && !opened.has(index) ? (
            <tr key={index}>
              <td colSpan={11} className="py-0.5">
                <Summary block={block} open={false} onToggle={() => onToggle(index)} />
              </td>
            </tr>
          ) : (
            <BlockRows
              key={index}
              block={block}
              open={opened.has(index)}
              onToggle={() => onToggle(index)}
              anchor={anchor}
              onMark={onMark}
            />
          ),
        )}
      </tbody>
    </table>
  )
}

/** Column widths of one side: Nr., Funktion, Parameter, Kennzeichen, Text. */
function ColGroup() {
  return (
    <>
      <col className="w-[4ch]" />
      <col className="w-[6.5ch]" />
      <col className="w-[20.5ch]" />
      <col className="w-[4.5ch]" />
      <col />
    </>
  )
}

function BlockRows({
  block,
  open,
  onToggle,
  anchor,
  onMark,
}: {
  block: DiffBlock
  open: boolean
  onToggle: () => void
  anchor: SchemaLineDiff | undefined
  onMark?: (line: SchemaLineRef) => void
}) {
  return (
    <>
      {block.kind === 'unchanged' && (
        <tr>
          <td colSpan={11} className="py-0.5">
            <Summary block={block} open={open} onToggle={onToggle} />
          </td>
        </tr>
      )}
      {block.rows.map((row) => {
        const click = markOnClick(row, onMark)
        return (
          <tr
            key={key(row)}
            data-anchor={row === anchor || undefined}
            onClick={click.onClick}
            className={cn(TINT[row.change], click.className)}
          >
            <td className="px-1 py-0.5 text-center align-top">
              <ChangeSymbol change={row.change} />
            </td>
            <SideCells line={row.base} row={row} />
            <SideCells line={row.compare} row={row} hints={<Hints row={row} />} onMark={onMark} />
          </tr>
        )
      })}
    </>
  )
}

const key = (row: SchemaLineDiff) => `${row.base?.source.line ?? ''}:${row.compare?.source.line ?? ''}`

/** One side of a row in the one-column layout: Nr., Funktion, Parameter, Kennzeichen and Text, wrapping. */
function LineFields({
  line,
  row,
  onMark,
}: {
  line: SchemaLine
  row: SchemaLineDiff
  onMark?: (line: SchemaLineRef) => void
}) {
  const marked = (field: SchemaLineField) => row.fields.includes(field)
  const shown = (field: SchemaLineField, value: string) => value !== '' || marked(field)
  return (
    <span className="flex min-w-0 flex-wrap gap-x-2">
      <LineNo line={line} muted={row.change === 'unchanged'} onMark={onMark} />
      {shown('function', line.function) && <Field value={line.function} marked={marked('function')} />}
      {PARAMS.filter((param) => shown(param, line[param])).map((param) => (
        <Field key={param} value={line[param]} marked={marked(param)} />
      ))}
      {shown('flag', line.deactivated ? '*' : '') && <Field value={line.deactivated ? '*' : ''} marked={marked('flag')} />}
      {shown('text', line.text) && (
        <span className="min-w-0 break-words">
          <Field value={line.text} marked={marked('text')} />
        </span>
      )}
    </span>
  )
}

function OneColumn({ blocks, opened, onToggle, anchor, onMark }: LayoutProps) {
  const t = de.compare.juxtaposition
  return (
    <ul aria-label={t.lines} className="flex flex-col font-mono text-xs xl:hidden">
      {blocks.map((block, index) => (
        <OneColumnBlock
          key={index}
          block={block}
          open={opened.has(index)}
          onToggle={() => onToggle(index)}
          anchor={anchor}
          onMark={onMark}
        />
      ))}
    </ul>
  )
}

function OneColumnBlock({
  block,
  open,
  onToggle,
  anchor,
  onMark,
}: {
  block: DiffBlock
  open: boolean
  onToggle: () => void
  anchor: SchemaLineDiff | undefined
  onMark?: (line: SchemaLineRef) => void
}) {
  const t = de.compare.juxtaposition
  if (block.kind === 'unchanged' && !open)
    return (
      <li>
        <Summary block={block} open={false} onToggle={onToggle} />
      </li>
    )
  return (
    <>
      {block.kind === 'unchanged' && (
        <li>
          <Summary block={block} open onToggle={onToggle} />
        </li>
      )}
      {block.rows.map((row) => {
        const click = markOnClick(row, onMark)
        return (
          <li
            key={key(row)}
            data-anchor={row === anchor || undefined}
            onClick={click.onClick}
            className={cn('flex gap-2 rounded-sm px-1 py-0.5', TINT[row.change], click.className)}
          >
            <span className="w-3 shrink-0 text-center">
              <ChangeSymbol change={row.change} />
            </span>
            {row.change === 'changed' && row.base && row.compare ? (
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex gap-2">
                  <span className="w-12 shrink-0 font-sans">{t.before}</span>
                  <LineFields line={row.base} row={row} />
                </span>
                <span className="flex gap-2">
                  <span className="w-12 shrink-0 font-sans">{t.after}</span>
                  <LineFields line={row.compare} row={row} onMark={onMark} />
                </span>
                <Hints row={row} />
              </span>
            ) : row.change === 'removed' && row.base ? (
              <del className="min-w-0 flex-1">
                <LineFields line={row.base} row={row} />
              </del>
            ) : row.compare ? (
              <span className="min-w-0 flex-1">
                <LineFields line={row.compare} row={row} onMark={onMark} />
              </span>
            ) : null}
          </li>
        )
      })}
    </>
  )
}
