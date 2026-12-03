import { ChevronRight, FileText } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { TypeBadge } from '@/components/type-badge'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { Stand } from '@/model'
import { overviewGroups, type GroupId, type OverviewGroup, type OverviewItem } from './overview'
import { sameSelection, type Selection } from './selection'

interface Props {
  stand: Stand
  selection: Selection | undefined
  onSelect: (selection: Selection) => void
  /** Opens the group(s) showing this entry (after „Als Diagramm öffnen“); a new object reveals again. */
  reveal?: Selection
}

const ROW = 'flex h-7 cursor-pointer items-center gap-1.5 rounded-sm px-1.5 text-sm hover:bg-accent'
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Selection made by the group row itself (only „Diagnosen“ opens a view of its own). */
const GROUP_SELECTION: Partial<Record<GroupId, Selection>> = { diagnoses: { kind: 'diagnoses' } }

/** A visible row of the tree, in display order (used for keyboard navigation). */
interface Row {
  readonly key: string
  readonly group: OverviewGroup
  readonly item?: OverviewItem
}

const groupKey = (id: GroupId) => `group:${id}`
const itemKey = (id: GroupId, item: OverviewItem) => `item:${id}:${item.key}`

/**
 * Left column: collapsible overview of the Stand with counts per group.
 * ARIA tree with one tab stop (roving tabindex): ↑/↓ move, → opens a group or
 * enters it, ← closes it or returns to the group, Home/End, Enter/Space select.
 */
export function OverviewTree({ stand, selection, onSelect, reveal }: Props) {
  const [expanded, setExpanded] = useState<ReadonlySet<GroupId>>(new Set())
  const [focused, setFocused] = useState<string>(groupKey('exports'))
  const [revealed, setRevealed] = useState(reveal)
  const elements = useRef(new Map<string, HTMLElement>())

  const groups = overviewGroups(stand)
  if (reveal !== revealed) {
    setRevealed(reveal)
    const containing = reveal
      ? groups.filter((g) => g.items.some((i) => i.selection !== undefined && sameSelection(reveal, i.selection)))
      : []
    if (containing.length > 0) setExpanded((current) => new Set([...current, ...containing.map((g) => g.id)]))
  }
  const isOpen = (group: OverviewGroup) => group.items.length > 0 && expanded.has(group.id)
  const rows: Row[] = groups.flatMap((group) => [
    { key: groupKey(group.id), group },
    ...(isOpen(group) ? group.items.map((item) => ({ key: itemKey(group.id, item), group, item })) : []),
  ])
  // The tab stop falls back to the first row if the focused row disappeared (group closed, Stand changed).
  const tabStop = rows.some((r) => r.key === focused) ? focused : rows[0]?.key

  const setOpen = (id: GroupId, open: boolean) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  const toggle = (group: OverviewGroup) => setOpen(group.id, !expanded.has(group.id))
  const focus = (key: string | undefined) => {
    if (key === undefined) return
    setFocused(key)
    elements.current.get(key)?.focus()
  }
  const activate = (row: Row) => {
    if (row.item) {
      if (row.item.selection) onSelect(row.item.selection)
      return
    }
    const own = GROUP_SELECTION[row.group.id]
    if (own) onSelect(own)
    if (row.group.items.length > 0) toggle(row.group)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const index = rows.findIndex((r) => r.key === tabStop)
    const row = rows[index]
    if (!row) return
    const handled = (() => {
      switch (event.key) {
        case 'ArrowDown':
          focus(rows[index + 1]?.key)
          return true
        case 'ArrowUp':
          focus(rows[index - 1]?.key)
          return true
        case 'Home':
          focus(rows[0].key)
          return true
        case 'End':
          focus(rows[rows.length - 1].key)
          return true
        case 'ArrowRight':
          if (row.item || row.group.items.length === 0) return true
          if (!isOpen(row.group)) setOpen(row.group.id, true)
          else focus(rows[index + 1]?.key)
          return true
        case 'ArrowLeft':
          if (row.item) focus(groupKey(row.group.id))
          else if (isOpen(row.group)) setOpen(row.group.id, false)
          return true
        case 'Enter':
        case ' ':
          activate(row)
          return true
        default:
          return false
      }
    })()
    if (handled) event.preventDefault()
  }

  const register = (key: string) => (el: HTMLElement | null) => {
    if (el) elements.current.set(key, el)
    else elements.current.delete(key)
  }

  return (
    <ul role="tree" aria-label={de.overview.label} className="flex flex-col gap-0.5" onKeyDown={onKeyDown}>
      {groups.map((group) => {
        const key = groupKey(group.id)
        const count = group.items.length
        const expandable = count > 0
        const open = isOpen(group)
        const own = GROUP_SELECTION[group.id]
        const clickable = expandable || own !== undefined
        return (
          <li
            key={group.id}
            ref={register(key)}
            role="treeitem"
            aria-level={1}
            aria-label={de.overview.groupLabel(group.label, count)}
            aria-expanded={expandable ? open : undefined}
            aria-selected={own ? sameSelection(selection, own) : undefined}
            tabIndex={key === tabStop ? 0 : -1}
            className={FOCUS + ' rounded-sm'}
            onFocus={(event) => {
              if (event.target === event.currentTarget) setFocused(key)
            }}
          >
            <div
              className={cn(
                ROW,
                'font-medium',
                own && sameSelection(selection, own) && 'bg-accent text-accent-foreground',
                !expandable && 'text-muted-foreground',
                !clickable && 'cursor-default hover:bg-transparent',
              )}
              onClick={
                clickable
                  ? () => {
                      focus(key)
                      activate({ key, group })
                    }
                  : undefined
              }
            >
              <ChevronRight
                aria-hidden
                className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90', !expandable && 'invisible')}
              />
              <span>{group.label}</span>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">{count}</span>
            </div>
            {open && (
              <ul role="group" className="flex flex-col gap-0.5 pl-4">
                {group.items.map((item) => {
                  const leafKey = itemKey(group.id, item)
                  return (
                    <TreeLeaf
                      key={item.key}
                      item={item}
                      selected={item.selection !== undefined && sameSelection(selection, item.selection)}
                      tabStop={leafKey === tabStop}
                      itemRef={register(leafKey)}
                      onFocus={() => setFocused(leafKey)}
                      onClick={() => activate({ key: leafKey, group, item })}
                    />
                  )
                })}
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
  selected,
  tabStop,
  itemRef,
  onFocus,
  onClick,
}: {
  item: OverviewItem
  selected: boolean
  tabStop: boolean
  itemRef: (el: HTMLElement | null) => void
  onFocus: () => void
  onClick: () => void
}) {
  return (
    <li
      ref={itemRef}
      role="treeitem"
      aria-level={2}
      aria-selected={selected}
      tabIndex={tabStop ? 0 : -1}
      className={cn(ROW, FOCUS, selected && 'bg-accent text-accent-foreground')}
      onFocus={onFocus}
      onClick={onClick}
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
