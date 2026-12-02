import { ChevronRight, FileText } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { TypeBadge } from '@/components/type-badge'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { Stand } from '@/model'
import { overviewGroups, type GroupId, type OverviewItem } from './overview'
import { sameSelection, type Selection } from './selection'

interface Props {
  stand: Stand
  selection: Selection | undefined
  onSelect: (selection: Selection) => void
}

const ROW = 'flex h-7 cursor-pointer items-center gap-1.5 rounded-sm px-1.5 text-sm hover:bg-accent'
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring'

function onActivate(handler: () => void) {
  return (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handler()
    }
  }
}

/** Left column: collapsible overview of the Stand with counts per group. */
export function OverviewTree({ stand, selection, onSelect }: Props) {
  const [expanded, setExpanded] = useState<ReadonlySet<GroupId>>(new Set())
  const toggle = (id: GroupId) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <ul role="tree" aria-label={de.overview.label} className="flex flex-col gap-0.5">
      {overviewGroups(stand).map((group) => {
        const count = group.items.length
        const expandable = count > 0
        const isOpen = expandable && expanded.has(group.id)
        return (
          <li
            key={group.id}
            role="treeitem"
            aria-level={1}
            aria-label={`${group.label} (${count})`}
            aria-expanded={expandable ? isOpen : undefined}
            tabIndex={0}
            className={FOCUS + ' rounded-sm'}
            onKeyDown={expandable ? onActivate(() => toggle(group.id)) : undefined}
          >
            <div
              className={cn(ROW, 'font-medium', !expandable && 'cursor-default text-muted-foreground hover:bg-transparent')}
              onClick={expandable ? () => toggle(group.id) : undefined}
            >
              <ChevronRight
                aria-hidden
                className={cn('size-3.5 shrink-0 transition-transform', isOpen && 'rotate-90', !expandable && 'invisible')}
              />
              <span>{group.label}</span>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">{count}</span>
            </div>
            {isOpen && (
              <ul role="group" className="flex flex-col gap-0.5 pl-4">
                {group.items.map((item) => (
                  <TreeLeaf key={item.key} item={item} selection={selection} onSelect={onSelect} />
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function TreeLeaf({
  item,
  selection,
  onSelect,
}: {
  item: OverviewItem
  selection: Selection | undefined
  onSelect: (selection: Selection) => void
}) {
  const target = item.selection
  const selected = target !== undefined && sameSelection(selection, target)
  const select = target ? () => onSelect(target) : undefined
  return (
    <li
      role="treeitem"
      aria-level={2}
      aria-selected={selected}
      tabIndex={0}
      className={cn(ROW, FOCUS, selected && 'bg-accent text-accent-foreground')}
      onClick={select}
      onKeyDown={select ? onActivate(select) : undefined}
    >
      {item.badge ? (
        <TypeBadge type={item.badge} />
      ) : (
        <FileText aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      )}
      <span className="shrink-0 font-mono text-[13px]">{item.name}</span>
      <span className="truncate text-xs text-muted-foreground">{item.text}</span>
    </li>
  )
}
