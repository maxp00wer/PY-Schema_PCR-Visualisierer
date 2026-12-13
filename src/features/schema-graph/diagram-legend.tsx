import { Panel } from '@xyflow/react'
import { ChevronDown, ChevronUp, Diamond, Info, Repeat } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { type BadgeType, TypeBadge } from '@/components/type-badge'
import { Button } from '@/components/ui/button'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import {
  ChangeMarker,
  ChangesBelowMarker,
  MARKED,
  MarkedMarker,
  REMOVED_MARKER,
  RemovedSymbol,
  StatusMarkers,
  UnclosedMarker,
} from './diagram-nodes'
import type { NodeChange } from './types'

const BADGES: readonly [BadgeType, string][] = [
  ['schema', de.legend.mainSchema],
  ['subSchema', de.legend.subSchema],
  ['pcr', de.legend.pcr],
  ['function', de.legend.function],
]

/**
 * Legende top right of the diagram, collapsed at the start. Explains the Kürzel-Badges and
 * how states and Klammern look, with the same badges, symbols and line styles as the nodes.
 * During a Vergleich (`comparing`) a section explains the Vergleichsmarkierungen.
 * Escape closes it and returns the focus to its button.
 */
export function DiagramLegend({ comparing = false }: { comparing?: boolean }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const close = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return
    event.stopPropagation()
    setOpen(false)
    button.current?.focus()
  }
  const Chevron = open ? ChevronUp : ChevronDown
  return (
    <Panel position="top-right" className="nowheel nopan nodrag flex flex-col items-end gap-1" onKeyDown={close}>
      <Button
        ref={button}
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <Info aria-hidden />
        {de.legend.toggle}
        <Chevron aria-hidden />
      </Button>
      {open && (
        <ul
          id={id}
          aria-label={de.legend.toggle}
          className="flex max-h-[70vh] w-80 flex-col gap-1.5 overflow-auto rounded-md border bg-card p-3 text-xs text-card-foreground shadow-sm"
        >
          {BADGES.map(([type, text]) => (
            <Item key={type} example={<TypeBadge type={type} />}>
              {text}
            </Item>
          ))}
          <Item example={<Sample className="border-dashed text-muted-foreground" />}>
            <StatusMarkers flags={{ deactivated: true }} />
            <Hint>{de.legend.deactivated}</Hint>
          </Item>
          <Item example={<Sample className="text-muted-foreground opacity-70" />}>
            <span className="flex items-center gap-1 text-muted-foreground">
              <StatusMarkers flags={{ underDeactivated: true }} />
              {de.diagramView.underDeactivated}
            </span>
            <Hint>{de.legend.underDeactivated}</Hint>
          </Item>
          <Item example={<Sample className="border-warning" />}>
            <StatusMarkers flags={{ missing: true }} />
            <Hint>{de.legend.missing}</Hint>
          </Item>
          <Item example={<Sample className="border-dashed border-warning" />}>
            <UnclosedMarker />
            <Hint>{de.legend.unclosed}</Hint>
          </Item>
          <Item example={<Sample />}>
            <StatusMarkers flags={{ recursive: true }} />
            <Hint>{de.legend.recursive}</Hint>
          </Item>
          <Item example={<Sample className={MARKED} />}>
            <MarkedMarker />
            <Hint>{de.legend.marked}</Hint>
          </Item>
          <Item example={<Sample className="h-5 rounded-md border-border bg-transparent" />}>
            {de.legend.frame}
            <Hint>{de.legend.frameHint}</Hint>
          </Item>
          <Item
            example={
              <Sample className="flex h-5 items-center rounded-md border-el-function bg-transparent px-1">
                <Repeat aria-hidden className="size-3.5 text-el-function" />
              </Sample>
            }
          >
            {de.diagramView.loop}
            <Hint>{de.legend.loopHint}</Hint>
          </Item>
          <Item
            example={
              <Sample className="flex items-center border-el-function px-1">
                <Diamond aria-hidden className="size-3.5 text-el-function" />
              </Sample>
            }
          >
            {de.legend.decision}
            <Hint>{de.legend.decisionHint}</Hint>
          </Item>
          {comparing && <CompareItems />}
        </ul>
      )}
    </Panel>
  )
}

const CHANGES: readonly [NodeChange, string][] = [
  [{ change: 'changed', textOnly: false }, de.legend.changes.changed],
  [{ change: 'added', textOnly: false }, de.legend.changes.added],
  [{ change: 'changed', textOnly: true }, de.legend.changes.textOnly],
  [{ change: 'changed', textOnly: false, activation: 'activated' }, de.legend.changes.activated],
  [{ change: 'changed', textOnly: false, activation: 'deactivated' }, de.legend.changes.deactivated],
]

const TINT_SAMPLE: Record<NodeChange['change'], string> = {
  changed: 'bg-diff-changed-tint',
  added: 'bg-diff-added-tint',
}

/** Section „Vergleich“: Tönung, symbol and text of the Änderungsarten and the marker „n Zeilen entfernt“. */
function CompareItems() {
  return (
    <>
      <li className="mt-1 border-t pt-1.5 font-medium">
        <h3>{de.legend.compare}</h3>
      </li>
      {CHANGES.map(([change, hint]) => (
        <Item key={hint} example={<Sample className={TINT_SAMPLE[change.change]} />}>
          <ChangeMarker change={change} />
          <Hint>{hint}</Hint>
        </Item>
      ))}
      <Item
        example={
          <span className={cn('h-4 w-10', REMOVED_MARKER)}>
            <RemovedSymbol />
          </span>
        }
      >
        {de.diagramView.removed(2)}
        <Hint>{de.legend.changes.removed}</Hint>
      </Item>
      <Item example={<Sample />}>
        <ChangesBelowMarker />
        <Hint>{de.legend.changes.below}</Hint>
      </Item>
    </>
  )
}

/** One row: example on the left, name and explanation on the right. */
function Item({ example, children }: { example: ReactNode; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[3rem_1fr] items-start gap-2">
      <span className="flex h-4 items-center">{example}</span>
      <span className="flex min-w-0 flex-col gap-0.5">{children}</span>
    </li>
  )
}

function Hint({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>
}

/** A miniature node with the border of the state it explains. */
function Sample({ className, children }: { className?: string; children?: ReactNode }) {
  return <span className={cn('h-4 w-10 rounded-sm border bg-background', className)}>{children}</span>
}
