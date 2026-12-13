import { useMemo } from 'react'
import type { Selection } from '@/features/import/selection'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { Stand } from '@/model'
import { changeList, type ChangeEntry, type Comparison } from './compare'

const TINT: Record<ChangeEntry['change'], string> = {
  changed: 'bg-diff-changed-tint',
  added: 'bg-diff-added-tint',
  removed: 'bg-diff-removed-tint',
}
const SYMBOL: Record<ChangeEntry['change'], string> = {
  changed: 'text-diff-changed',
  added: 'text-diff-added',
  removed: 'text-diff-removed',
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

/** Änderungsart as symbol plus text, on its tint (never colour alone). */
function EntryContent({ entry }: { entry: ChangeEntry }) {
  const { symbol, text } = de.compare.changes[entry.change]
  const { counts } = entry
  return (
    <>
      <span aria-hidden className={cn('w-3 shrink-0 text-center font-mono font-semibold', SYMBOL[entry.change])}>
        {symbol}
      </span>
      <span className="font-mono">{entry.name}</span>
      <span className="ml-auto text-xs">{entry.textOnly ? de.compare.textOnly : text}</span>
      {counts && (
        // Zahlen of a geändertes Schema on their own line below.
        <span className="basis-full pl-5 text-xs">
          {de.compare.lineCounts(counts.changed, counts.added, counts.removed)}
        </span>
      )}
    </>
  )
}

/** Detailauswahl of an entry: the Gegenüberstellung for a geändertes Schema, else the object itself. */
const selectionOf = (entry: ChangeEntry): Selection =>
  entry.kind === 'schema' && entry.change === 'changed'
    ? { kind: 'comparison', objectKind: 'schema', baseName: entry.name, compareName: entry.name }
    : { kind: entry.kind, name: entry.name }

/** Whether the Detailauswahl shows this entry. */
const isCurrent = (selection: Selection | undefined, entry: ChangeEntry) =>
  selection?.kind === 'comparison'
    ? selection.objectKind === entry.kind && selection.compareName === entry.name
    : selection?.kind === entry.kind && selection.name === entry.name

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
              {entry.change === 'removed' ? (
                // Entfernte Objekte exist only in the Ausgangsstand; their view follows in a later step.
                <div className={row}>
                  <EntryContent entry={entry} />
                </div>
              ) : (
                <button
                  type="button"
                  aria-current={current || undefined}
                  className={cn(row, 'hover:ring-1 hover:ring-ring focus-visible:outline-2', current && 'ring-2 ring-ring')}
                  onClick={() => onSelect(selectionOf(entry))}
                >
                  <EntryContent entry={entry} />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * Änderungsliste (replaces the Übersicht during a Vergleich): both Stände with their exports, then the groups
 * Schemen and PCRs with the changed, new and removed objects, or „Keine Unterschiede“.
 */
export function ChangeList({
  comparison,
  selection,
  onSelect,
}: {
  comparison: Comparison
  selection: Selection | undefined
  onSelect: (selection: Selection) => void
}) {
  const list = useMemo(() => changeList(comparison), [comparison])
  return (
    <section aria-label={de.compare.label} className="space-y-4">
      <div className="space-y-3">
        <StandSummary label={de.compare.base} stand={comparison.base} />
        <StandSummary label={de.compare.compare} stand={comparison.compare} />
      </div>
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
