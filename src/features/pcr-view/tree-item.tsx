import { type ReactNode, useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * One entry of the PCR-Ansicht (ESG header, wage-type header or Fall): its row (which names the entry) and,
 * below it, its children as an indented group. Hook for #48: chevron, `aria-expanded` and roving focus go here.
 */
export function TreeItem({
  level,
  row,
  title,
  className,
  children,
}: {
  /** 1-based depth in the PCR-Ansicht. */
  level: number
  row: ReactNode
  /** Tooltip of the row. */
  title?: string
  className?: string
  children?: ReactNode
}) {
  const id = useId()
  return (
    <li role="treeitem" aria-level={level} aria-labelledby={id} aria-selected={false} className="min-w-0">
      <div id={id} title={title} className={cn('flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 py-0.5', className)}>
        {row}
      </div>
      {children && (
        <ul role="group" className="ml-1 border-l pl-2.5">
          {children}
        </ul>
      )}
    </li>
  )
}
