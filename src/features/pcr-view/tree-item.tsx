import { ChevronRight } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, createContext, useContext, useId, useState } from 'react'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'

/**
 * Klappzustand and roving focus of one PCR-Ansicht. Lives as long as the view: every newly shown PCR remounts
 * the view (`key={pcr.name}` on `PcrDetail`) and so starts fully expanded with the tab stop on its first entry.
 */
interface TreeState {
  /** Entry holding the single tab stop (`undefined` = the first entry). */
  readonly tabStop: string | undefined
  readonly isCollapsed: (path: string) => boolean
  readonly setCollapsed: (path: string, collapsed: boolean) => void
  readonly setFocused: (path: string) => void
}

const TreeContext = createContext<TreeState | undefined>(undefined)

const TREEITEM = '[role="treeitem"]'

/**
 * The `role="tree"` list of a PCR-Ansicht with its Klappzustand (nothing collapsed at first, nothing persisted)
 * and keyboard behaviour like the Ablaufdiagramm: one tab stop, ↑/↓ visible entries, Home/End, → expands or moves
 * to the first child, ← collapses or moves to the parent. Keys on controls inside an entry (e.g. PCR-Verweise)
 * are left to those controls.
 */
export function Tree({
  label,
  first,
  className,
  children,
}: {
  label: string
  /** Path of the first entry: the tab stop until another entry got the focus. */
  first: string | undefined
  className?: string
  children: ReactNode
}) {
  const [collapsed, setCollapsedSet] = useState<ReadonlySet<string>>(new Set())
  const [focused, setFocused] = useState<string>()

  const isCollapsed = (path: string) => collapsed.has(path)
  const setCollapsed = (path: string, value: boolean) => {
    setCollapsedSet((current) => {
      const next = new Set(current)
      if (value) next.add(path)
      else next.delete(path)
      return next
    })
    // Collapsing by mouse may hide the focused entry: the tab stop moves to the collapsed entry.
    if (value && focused?.startsWith(`${path}/`)) setFocused(path)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const entry = event.target as HTMLElement
    // Only keys on an entry itself; inner controls keep theirs.
    if (entry.getAttribute('role') !== 'treeitem') return
    const path = entry.dataset.path ?? ''
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(TREEITEM)]
    const index = items.indexOf(entry)
    const expandable = entry.hasAttribute('aria-expanded')
    const open = entry.getAttribute('aria-expanded') === 'true'
    const move = (target: HTMLElement | null | undefined) => target?.focus()
    switch (event.key) {
      case 'ArrowDown':
        move(items[index + 1])
        break
      case 'ArrowUp':
        move(items[index - 1])
        break
      case 'Home':
        move(items[0])
        break
      case 'End':
        move(items.at(-1))
        break
      case 'ArrowRight':
        if (expandable && !open) setCollapsed(path, false)
        else if (open) move(entry.querySelector<HTMLElement>(`:scope > [role="group"] > ${TREEITEM}`))
        break
      case 'ArrowLeft':
        if (open) setCollapsed(path, true)
        else move(entry.parentElement?.closest<HTMLElement>(TREEITEM))
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <TreeContext.Provider value={{ tabStop: focused ?? first, isCollapsed, setCollapsed, setFocused }}>
      <ul role="tree" aria-label={label} className={className} onKeyDown={onKeyDown}>
        {children}
      </ul>
    </TreeContext.Provider>
  )
}

/**
 * One entry of the PCR-Ansicht (ESG header, wage-type header or Fall): its row (which names the entry) and,
 * below it, its children as an indented group. An entry with children has an arrow (▾/▸) and `aria-expanded`;
 * collapsing hides only the children, the row stays.
 */
export function TreeItem({
  path,
  level,
  row,
  title,
  className,
  children,
}: {
  /** Unique within the PCR-Ansicht, see `childPath` in `arrange.ts`. */
  path: string
  /** 1-based depth in the PCR-Ansicht. */
  level: number
  row: ReactNode
  /** Tooltip of the row. */
  title?: string
  className?: string
  children?: ReactNode
}) {
  const id = useId()
  const tree = useContext(TreeContext)
  const expandable = Boolean(children) && (!Array.isArray(children) || children.length > 0)
  const open = expandable && !tree?.isCollapsed(path)
  const arrowTitle = open ? de.pcrView.collapse : de.pcrView.expand
  return (
    <li
      role="treeitem"
      aria-level={level}
      aria-labelledby={id}
      aria-selected={false}
      aria-expanded={expandable ? open : undefined}
      data-path={path}
      tabIndex={tree?.tabStop === path ? 0 : -1}
      className="min-w-0 outline-none [&:focus-visible>[data-row]]:ring-2 [&:focus-visible>[data-row]]:ring-ring"
      onFocus={(event) => {
        if (event.target !== event.currentTarget) return
        tree?.setFocused(path)
        event.currentTarget.querySelector(':scope > [data-row]')?.scrollIntoView?.({ block: 'nearest' })
      }}
    >
      <div
        id={id}
        data-row
        title={title}
        className={cn('flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 rounded-sm py-0.5', className)}
      >
        {expandable ? (
          <span
            aria-hidden
            title={arrowTitle}
            className="-mr-1 flex size-4 shrink-0 cursor-pointer items-center justify-center self-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => tree?.setCollapsed(path, open)}
          >
            <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
          </span>
        ) : (
          <span aria-hidden className="-mr-1 size-4 shrink-0" />
        )}
        {row}
      </div>
      {open && (
        <ul role="group" className="ml-1 border-l pl-2.5">
          {children}
        </ul>
      )}
    </li>
  )
}
