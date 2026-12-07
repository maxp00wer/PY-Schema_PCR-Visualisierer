import { Search } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { TypeBadge } from '@/components/type-badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Selection } from '@/features/import/selection'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { Stand } from '@/model'
import { search, type SearchGroupId, type SearchHit } from './xref'

interface Props {
  stand: Stand
  disabled: boolean
  /** A chosen hit: its Detailauswahl (a selection from outside). */
  onSelect: (selection: Selection) => void
}

/** An entry of the hit list: a hit or „+ N weitere“ of a group. */
type Option =
  | { readonly type: 'hit'; readonly group: SearchGroupId; readonly hit: SearchHit }
  | { readonly type: 'more'; readonly group: SearchGroupId; readonly count: number }

/** True if a key typed here is text input (`/` stays a character there). */
function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

const hitLabel = (hit: SearchHit) =>
  [de.badges[hit.badge].short, hit.name, hit.text, hit.missing ? de.search.missing : ''].filter(Boolean).join(' ')

/**
 * Suchfeld in der Kopfzeile: combobox with a grouped listbox below it (↑/↓, Enter, Esc).
 * `/` (outside inputs) and Strg+K focus it. Below 640 px a Lupen-Schaltfläche opens it over the full width.
 */
export function SearchBox({ stand, disabled, onSelect }: Props) {
  const [text, setText] = useState('')
  const [listOpen, setListOpen] = useState(false)
  const [showAll, setShowAll] = useState<ReadonlySet<SearchGroupId>>(new Set())
  const [active, setActive] = useState(0)
  /** Only below 640 px: the field is open over the header. */
  const [narrowOpen, setNarrowOpen] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const listId = `${id}-list`
  const optionId = useCallback((index: number) => `${id}-option-${index}`, [id])

  const groups = useMemo(() => search(stand, text, showAll), [stand, text, showAll])
  const options: Option[] = groups.flatMap((g) => [
    ...g.hits.map((hit): Option => ({ type: 'hit', group: g.id, hit })),
    ...(g.total > g.hits.length ? [{ type: 'more', group: g.id, count: g.total - g.hits.length } as const] : []),
  ])
  const popupOpen = listOpen && text.trim() !== ''
  const current = Math.min(active, options.length - 1)

  // `/` outside inputs and Strg+K focus the field (it is rendered first in a narrow window).
  useEffect(() => {
    if (disabled) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented) return
      const ctrlK = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k'
      const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !isEditable(event.target)
      if (!ctrlK && !slash) return
      event.preventDefault()
      setNarrowOpen(true)
      setFocusRequest((n) => n + 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [disabled])

  useEffect(() => {
    if (focusRequest > 0) input.current?.focus()
  }, [focusRequest])

  useEffect(() => {
    if (popupOpen && current >= 0) document.getElementById(optionId(current))?.scrollIntoView({ block: 'nearest' })
  }, [optionId, popupOpen, current])

  const close = () => {
    setListOpen(false)
    setNarrowOpen(false)
  }

  const activate = (option: Option | undefined) => {
    if (!option) return
    if (option.type === 'more') {
      setShowAll((all) => new Set([...all, option.group]))
      return
    }
    close()
    onSelect(option.hit.selection)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        if (!popupOpen) {
          setListOpen(true)
          setActive(0)
        } else setActive(Math.min(current + 1, options.length - 1))
        break
      case 'ArrowUp':
        if (popupOpen) setActive(Math.max(current - 1, 0))
        break
      case 'Enter':
        if (!popupOpen) return
        activate(options[current])
        break
      case 'Escape':
        if (popupOpen) setListOpen(false)
        else if (narrowOpen) setNarrowOpen(false)
        else return
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className={cn('sm:hidden', narrowOpen && 'hidden')}
        aria-label={de.search.open}
        title={de.search.open}
        disabled={disabled}
        onClick={() => {
          setNarrowOpen(true)
          setFocusRequest((n) => n + 1)
        }}
      >
        <Search aria-hidden />
      </Button>
      <div
        className={cn(
          'sm:relative sm:block sm:w-full sm:max-w-md',
          narrowOpen ? 'max-sm:absolute max-sm:inset-x-0 max-sm:top-0 max-sm:z-40 max-sm:flex max-sm:h-12 max-sm:items-center max-sm:bg-background max-sm:px-3' : 'max-sm:hidden',
        )}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) close()
        }}
      >
        <div className="relative w-full">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={input}
            type="text"
            role="combobox"
            aria-label={de.search.label}
            aria-autocomplete="list"
            aria-expanded={popupOpen && options.length > 0}
            aria-controls={popupOpen && options.length > 0 ? listId : undefined}
            aria-activedescendant={popupOpen && current >= 0 ? optionId(current) : undefined}
            placeholder={de.search.placeholder}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={text}
            className="pl-8"
            onChange={(event) => {
              setText(event.target.value)
              setListOpen(true)
              setActive(0)
              setShowAll(new Set())
            }}
            onKeyDown={onKeyDown}
          />
          {popupOpen && (
            <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-[70vh] overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
              {options.length === 0 ? (
                <p role="status" className="px-2 py-1.5 text-sm text-muted-foreground">
                  {de.search.none}
                </p>
              ) : (
                <ul id={listId} role="listbox" aria-label={de.search.results}>
                  {groups.map((group) => {
                    const headingId = `${id}-group-${group.id}`
                    return (
                      <li key={group.id} role="presentation">
                        <ul role="group" aria-labelledby={headingId}>
                          <li role="presentation" id={headingId} className="px-2 pt-1.5 pb-0.5 text-xs font-medium text-muted-foreground">
                            {de.search.groups[group.id]}
                          </li>
                          {options.map((option, index) =>
                            option.group !== group.id ? null : (
                              <li
                                key={option.type === 'hit' ? `hit:${option.hit.name}:${option.hit.missing}` : 'more'}
                                id={optionId(index)}
                                role="option"
                                aria-selected={index === current}
                                aria-label={option.type === 'hit' ? hitLabel(option.hit) : de.search.more(option.count)}
                                className={cn(
                                  'flex h-7 cursor-pointer items-center gap-1.5 rounded-sm px-2 text-sm',
                                  index === current && 'bg-accent text-accent-foreground',
                                )}
                                onMouseDown={(event) => event.preventDefault()}
                                onMouseMove={() => setActive(index)}
                                onClick={() => activate(option)}
                              >
                                {option.type === 'hit' ? (
                                  <>
                                    <TypeBadge type={option.hit.badge} />
                                    <span className="shrink-0 font-mono text-[13px]">{option.hit.name}</span>
                                    <span className="truncate text-xs text-muted-foreground">{option.hit.text}</span>
                                    {option.hit.missing && (
                                      <span className="ml-auto shrink-0 text-xs text-warning">{de.search.missing}</span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-xs text-muted-foreground">{de.search.more(option.count)}</span>
                                )}
                              </li>
                            ),
                          )}
                        </ul>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
