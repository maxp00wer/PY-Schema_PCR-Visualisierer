import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Input } from '@/components/ui/input'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { assignmentCandidates, type Assignment, type AssignmentSource } from './assignments'
import type { Comparison } from './compare'

/** At most this many options are shown; typing narrows the rest down (494 PCRs in a real Stand). */
const LIMIT = 50

/**
 * Auswahl of „Zuordnen …“ (after the Suchfeld): a combobox with a listbox of the objects of the same Art of the other
 * Stand below it. Typing filters by name or text, ↑/↓ move, Enter chooses, Esc closes.
 */
export function AssignPicker({
  comparison,
  assignments,
  source,
  onChoose,
  onClose,
}: {
  comparison: Comparison
  assignments: readonly Assignment[]
  source: AssignmentSource
  onChoose: (partner: string) => void
  /** `restoreFocus`: closed with Esc, focus goes back to „Zuordnen …“. */
  onClose: (restoreFocus: boolean) => void
}) {
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const listId = `${id}-list`
  const optionId = (index: number) => `${id}-option-${index}`

  const other = source.side === 'compare' ? comparison.base : comparison.compare
  const objects = source.kind === 'schema' ? other.schemas : other.pcrs
  const textOf = (name: string) => objects.get(name)?.text ?? ''
  const query = text.trim().toLowerCase()
  const matches = assignmentCandidates(comparison, assignments, source).filter(
    (name) => query === '' || name.toLowerCase().includes(query) || textOf(name).toLowerCase().includes(query),
  )
  const shown = matches.slice(0, LIMIT)
  const current = Math.min(active, shown.length - 1)

  useEffect(() => input.current?.focus(), [])
  useEffect(() => {
    if (current >= 0) document.getElementById(optionId(current))?.scrollIntoView({ block: 'nearest' })
  })

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        setActive(Math.min(current + 1, shown.length - 1))
        break
      case 'ArrowUp':
        setActive(Math.max(current - 1, 0))
        break
      case 'Enter': {
        const chosen = shown[current]
        if (chosen !== undefined) onChoose(chosen)
        break
      }
      case 'Escape':
        onClose(true)
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <div
      className="mt-1 rounded-md border bg-popover p-1 text-popover-foreground shadow-sm"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onClose(false)
      }}
    >
      <Input
        ref={input}
        type="text"
        role="combobox"
        aria-label={de.compare.assignment.picker(source.name, source.side === 'compare' ? 'base' : 'compare')}
        aria-autocomplete="list"
        aria-expanded={shown.length > 0}
        aria-controls={shown.length > 0 ? listId : undefined}
        aria-activedescendant={current >= 0 ? optionId(current) : undefined}
        placeholder={de.compare.assignment.placeholder}
        autoComplete="off"
        spellCheck={false}
        value={text}
        className="h-8 font-mono text-sm"
        onChange={(event) => {
          setText(event.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      {shown.length === 0 ? (
        <p role="status" className="px-2 py-1.5 text-sm text-muted-foreground">
          {de.compare.assignment.none}
        </p>
      ) : (
        <ul id={listId} role="listbox" aria-label={de.compare.assignment.options} className="mt-1 max-h-60 overflow-auto">
          {shown.map((name, index) => (
            <li
              key={name}
              id={optionId(index)}
              role="option"
              aria-selected={index === current}
              className={cn(
                'flex h-7 cursor-pointer items-center gap-2 rounded-sm px-2 text-sm',
                index === current && 'bg-accent text-accent-foreground',
              )}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActive(index)}
              onClick={() => onChoose(name)}
            >
              <span className="shrink-0 font-mono">{name}</span>
              <span className="truncate text-xs text-muted-foreground">{textOf(name)}</span>
            </li>
          ))}
        </ul>
      )}
      {matches.length > shown.length && (
        <p className="px-2 py-1 text-xs text-muted-foreground">{de.compare.assignment.more(matches.length - shown.length)}</p>
      )}
    </div>
  )
}
