import { useMemo } from 'react'
import type { Selection } from '@/features/import/selection'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { Stand } from '@/model'
import { changeList, type ChangeEntry, type Comparison, type StandSide } from './compare'

const TINT: Record<ChangeEntry['change'], string> = {
  changed: 'bg-diff-changed-tint',
  added: 'bg-diff-added-tint',
  removed: 'bg-diff-removed-tint',
  noncomparable: 'bg-muted',
}
const SYMBOL: Record<ChangeEntry['change'], string> = {
  changed: 'text-diff-changed',
  added: 'text-diff-added',
  removed: 'text-diff-removed',
  noncomparable: 'text-muted-foreground',
}

/** One Stand of the Vergleich: its exports and numbers. */
function StandSummary({ label, stand }: { label: string; stand: Stand }) {
  return (
    <div role="group" aria-label={label} className="space-y-0.5">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <ul aria-label={de.compare.exports} className="space-y-0.5">
        {stand.exports.map((exp) => (
          <li key={exp.hash} className="truncate font-mono text-xs" title={exp.fileName}>
            {exp.fileName}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{de.compare.counts(stand.schemas.size, stand.pcrs.size)}</p>
    </div>
  )
}

/** Änderungsart symbol in its colour (the text always stands beside it, never colour alone). */
function ChangeSymbol({ change }: { change: ChangeEntry['change'] }) {
  return (
    <span aria-hidden className={cn('w-3 shrink-0 text-center font-mono font-semibold', SYMBOL[change])}>
      {de.compare.changes[change].symbol}
    </span>
  )
}

function EntryContent({ entry }: { entry: ChangeEntry }) {
  const { text } = de.compare.changes[entry.change]
  const { counts } = entry
  return (
    <>
      <ChangeSymbol change={entry.change} />
      <span className="font-mono">{entry.name}</span>
      <span className="ml-auto text-xs">
        {entry.textOnly ? de.compare.textOnly : text}
        {entry.decisionChanged && ` ${de.compare.decisionChangedSuffix}`}
      </span>
      {counts && (
        // Zahlen of a geändertes Objekt on their own line below.
        <span className="basis-full pl-5 text-xs">
          {de.compare.lineCounts(counts.changed, counts.added, counts.removed)}
        </span>
      )}
    </>
  )
}

/**
 * Kennzeichen above the view of a neuen, entfernten or nicht vergleichbaren object (symbol plus text on its tint),
 * with the Grund for „nicht vergleichbar“: the other Stand lacks it in its export.
 */
export function ChangeMark({ change, side }: { change: Exclude<ChangeEntry['change'], 'changed'>; side: StandSide }) {
  return (
    <div role="status" aria-label={de.compare.mark} className={cn('mb-3 rounded-sm px-2 py-1 text-sm', TINT[change])}>
      <p className="flex items-center gap-2">
        <ChangeSymbol change={change} />
        <span className="font-medium">{de.compare.changes[change].text}</span>
      </p>
      {change === 'noncomparable' && (
        <p className="pl-5 text-xs">{de.compare.noncomparableReason(side === 'base' ? 'compare' : 'base')}</p>
      )}
    </div>
  )
}

/** Detailauswahl of an entry: the Gegenüberstellung for a geändertes Objekt, else the object itself from its Stand. */
const selectionOf = (entry: ChangeEntry): Selection =>
  entry.change === 'changed'
    ? { kind: 'comparison', objectKind: entry.kind, baseName: entry.name, compareName: entry.name }
    : { kind: entry.kind, name: entry.name, side: entry.side }

/** Whether the Detailauswahl shows this entry. */
const isCurrent = (selection: Selection | undefined, entry: ChangeEntry) =>
  selection?.kind === 'comparison'
    ? selection.objectKind === entry.kind && selection.compareName === entry.name
    : selection?.kind === entry.kind && selection.name === entry.name && (selection.side ?? 'compare') === entry.side

function Group({
  label,
  entries,
  selection,
  onSelect,
}: {
  label: string
  entries: readonly ChangeEntry[]
  selection: Selection | undefined
  onSelect: (selection: Selection) => void
}) {
  if (entries.length === 0) return null
  const id = `change-group-${label}`
  return (
    <div className="space-y-1">
      <h3 id={id} className="text-xs font-semibold">
        {label}
      </h3>
      <ul aria-labelledby={id} className="space-y-0.5">
        {entries.map((entry) => {
          const row = cn('flex w-full flex-wrap items-center gap-x-2 rounded-sm px-2 py-1 text-left text-sm', TINT[entry.change])
          const current = isCurrent(selection, entry)
          return (
            <li key={entry.name}>
              <button
                type="button"
                aria-current={current || undefined}
                className={cn(row, 'hover:ring-1 hover:ring-ring focus-visible:outline-2', current && 'ring-2 ring-ring')}
                onClick={() => onSelect(selectionOf(entry))}
              >
                <EntryContent entry={entry} />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * Änderungsliste (replaces the Übersicht during a Vergleich): both Stände with their exports, then the groups
 * Schemen and PCRs with the changed, new, removed and nicht vergleichbaren objects, or „Keine Unterschiede“.
 */
export function ChangeList({
  comparison,
  selection,
  onSelect,
  hideTextOnly,
  onHideTextOnlyChange,
}: {
  comparison: Comparison
  selection: Selection | undefined
  onSelect: (selection: Selection) => void
  /** „Nur Text ausblenden“: Nur-Text-Änderungen leave the list and its Zahlen. */
  hideTextOnly: boolean
  onHideTextOnlyChange: (hide: boolean) => void
}) {
  const list = useMemo(() => changeList(comparison, { hideTextOnly }), [comparison, hideTextOnly])
  return (
    <section aria-label={de.compare.label} className="space-y-4">
      <div className="space-y-3">
        <StandSummary label={de.compare.base} stand={comparison.base} />
        <StandSummary label={de.compare.compare} stand={comparison.compare} />
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          role="switch"
          aria-checked={hideTextOnly}
          checked={hideTextOnly}
          onChange={(event) => onHideTextOnlyChange(event.target.checked)}
          className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-ring"
        />
        {de.compare.hideTextOnly}
      </label>
      {list.identical ? (
        <p className="text-sm text-muted-foreground">{de.compare.identical}</p>
      ) : (
        <>
          <Group label={de.compare.groups.schemas} entries={list.schemas} selection={selection} onSelect={onSelect} />
          <Group label={de.compare.groups.pcrs} entries={list.pcrs} selection={selection} onSelect={onSelect} />
        </>
      )}
    </section>
  )
}
