import { ChevronRight } from 'lucide-react'
import { SourceRow } from '@/features/import/detail-rows'
import type { Selection } from '@/features/import/selection'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { sourceKey } from '@/model'
import type { HitGroup, HitList } from './xref'

/**
 * PCR groups of a Fundstellenliste (Lohnart, Operation): each group toggles by mouse and keyboard, muted groups carry
 * their Zusatz, collapsed groups render no rows. With `onJump`, the PCR name of a group opens the PCR and a Fundstelle
 * opens the PCR with the Fall of its line marked (both jumps).
 */

export function HitSection({
  title,
  list,
  isOpen,
  onToggle,
  onJump,
}: {
  title: string
  list: HitList
  isOpen: (group: HitGroup) => boolean
  onToggle: (group: HitGroup) => void
  onJump?: (target: Selection) => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold">{title}</h3>
      {list.groups.length === 0 ? (
        <p className="text-xs text-muted-foreground">{de.xref.none}</p>
      ) : (
        <ul aria-label={title} className="flex flex-col">
          {list.groups.map((group) => (
            <HitGroupItem
              key={group.pcr}
              group={group}
              open={isOpen(group)}
              onToggle={() => onToggle(group)}
              onJump={onJump}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * One PCR group: toggle (named „PCR <name> (<n>)“), the PCR name as Verweis, the number of lines, the Zusatz of a muted
 * group, and – if open – its rows (Fundstellen as Verweise).
 */
function HitGroupItem({
  group,
  open,
  onToggle,
  onJump,
}: {
  group: HitGroup
  open: boolean
  onToggle: () => void
  onJump?: (target: Selection) => void
}) {
  const muted = group.state !== 'active'
  const label = de.xref.group(group.pcr, group.hits.length)
  return (
    <li className={cn('flex flex-col', muted && 'text-muted-foreground')}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="inline-flex items-baseline gap-1 text-sm">
          <button
            type="button"
            aria-expanded={open}
            aria-label={label}
            title={open ? de.pcrView.collapse : de.pcrView.expand}
            onClick={onToggle}
            className="inline-flex items-center gap-1 self-center rounded-sm py-0.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight aria-hidden className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
            <span aria-hidden className="font-mono text-[13px] font-medium">
              {de.xref.groupPrefix}
            </span>
          </button>
          {onJump ? (
            <button
              type="button"
              title={de.xref.openPcr}
              onClick={() => onJump({ kind: 'pcr', name: group.pcr })}
              className="rounded-sm font-mono text-[13px] font-medium underline decoration-dotted underline-offset-2 outline-none hover:decoration-solid focus-visible:ring-2 focus-visible:ring-ring"
            >
              {group.pcr}
            </button>
          ) : (
            <span className="font-mono text-[13px] font-medium">{group.pcr}</span>
          )}
          <span className="font-mono text-[13px] font-medium">{de.xref.groupCount(group.hits.length)}</span>
        </span>
        {group.state !== 'active' && <span className="text-xs">{de.xref.states[group.state]}</span>}
      </div>
      {open && (
        <ul aria-label={label} className="ml-1.5 flex flex-col border-l pl-3">
          {group.hits.map((hit) => (
            <SourceRow
              key={sourceKey(hit.source)}
              text={hit.line.raw}
              source={hit.source}
              deactivated={muted}
              activateTitle={de.xref.openHit}
              onActivate={onJump && (() => onJump({ kind: 'pcr', name: hit.pcr, source: hit.source }))}
            />
          ))}
        </ul>
      )}
    </li>
  )
}
