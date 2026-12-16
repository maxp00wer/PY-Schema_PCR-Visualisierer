import { BaseEdge, Handle, Position, type EdgeProps, type NodeProps } from '@xyflow/react'
import { Ban, ChevronDown, MapPin, ChevronRight, ChevronsDown, ChevronsUp, CircleOff, CornerDownRight, Diamond, Power, PowerOff, Repeat, RotateCcw, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { TypeBadge } from '@/components/type-badge'
import { Button } from '@/components/ui/button'
import { CHANGE_TINT } from '@/features/compare/change-tint'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { NODE_FOCUS_RING, useDiagramActions, useNodeFocus } from './diagram-actions'
import {
  callTarget,
  type DiagramFlowNode,
  expandTargetName,
  type FrameFlowNode,
  frameLabel,
  frameTitle,
  HANDLE,
  nodeLabel,
  pcrSummary,
  showsDeactivated,
} from './flow-nodes'
import { LAYOUT } from './layout'
import { lineLabel } from './line-label'
import type { DiagramNode, NodeChange } from './types'

/** Invisible handles: edges attach at the top and bottom centre, nothing can be connected by hand. */
function Handles() {
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} className="invisible" />
      <Handle type="source" position={Position.Bottom} isConnectable={false} className="invisible" />
    </>
  )
}

/** Root of an Ablaufdiagramm: badge SCH (Hauptschema) or USC, name and text. */
export function SchemaNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node, text } = data
  const focus = useNodeFocus(node)
  const label = nodeLabel(node, text)
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      {...focus}
      className={cn('flex h-full w-full items-center gap-2 rounded-md border border-el-schema bg-card px-3', NODE_FOCUS_RING)}
    >
      <TypeBadge type={node.flags.main ? 'schema' : 'subSchema'} />
      <span className="font-mono text-[13px] font-semibold">{node.schema}</span>
      <span className="truncate text-sm text-muted-foreground">{text}</span>
      <Handles />
    </div>
  )
}

/**
 * PCR-Knoten (root of a PCR-Aufrufbaum or a called PCR): Aufklapp-Pfeil, badge, name,
 * „n Zweige“ and „n Aufrufe“, markers for missing and recursive PCRs.
 */
export function PcrNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const focus = useNodeFocus(node)
  const label = nodeLabel(node, '')
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      {...focus}
      className={cn(
        NODE_FOCUS_RING,
        'flex h-full w-full items-center gap-1.5 rounded-md border border-el-pcr bg-card pr-2 pl-0.5',
        node.flags.missing && 'border-warning',
        tinted(node.change),
        dimmed(node),
      )}
    >
      <ExpandToggle node={node} target={node.pcr ?? ''} />
      <TypeBadge type="pcr" />
      <span className={cn('font-mono text-[13px] font-semibold', node.flags.missing && 'text-warning')}>{node.pcr}</span>
      <span className="ml-auto flex shrink-0 items-center gap-2">
        {pcrSummary(node).map((text) => (
          <span key={text} className="text-xs text-muted-foreground">
            {text}
          </span>
        ))}
        <StatusMarkers flags={node.flags} change={node.change} />
        {node.change && <ChangeMarker change={node.change} />}
        {node.flags.changesBelow && <ChangesBelowMarker />}
        <NodeActions node={node} />
      </span>
      <Handles />
    </div>
  )
}

/** Prozessknoten: one schema line in a mono row of fixed width; long content is cut (full text in the tooltip). */
export function ProcessNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const focus = useNodeFocus(node)
  const marked = useDiagramActions().marked === node.id
  const label = markedLabel(nodeLabel(node, ''), marked)
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      aria-current={marked || undefined}
      {...focus}
      className={cn(
        NODE_FOCUS_RING,
        'flex h-full w-full items-center gap-1.5 rounded-md border bg-background pr-2 pl-0.5',
        node.flags.deactivated && 'border-dashed text-muted-foreground',
        node.flags.missing && 'border-warning',
        tinted(node.change),
        dimmed(node),
        marked && MARKED,
      )}
    >
      <LineContent node={node} marked={marked} />
      <Handles />
    </div>
  )
}

/** Symbol plus text „markiert“ of the Markierte Schemazeile. */
export function MarkedMarker() {
  return <Marker icon={MapPin} text={de.diagramView.marked} className="font-medium text-primary" />
}

/** Highlight of the Markierte Schemazeile (with the marker „markiert“, not only colour). */
export const MARKED = 'border-2 border-primary bg-accent text-accent-foreground'

/** Accessible name and tooltip of a node, with „markiert“ for the Markierte Schemazeile. */
const markedLabel = (label: string, marked: boolean) => (marked ? `${label}\n${de.diagramView.marked}` : label)

/** Gedämpft below a deactivated call. */
const dimmed = (node: { readonly flags: DiagramNode['flags'] }) =>
  node.flags.underDeactivated && 'text-muted-foreground opacity-70'

/**
 * Content of a process or decision node: Aufklapp-Pfeil (only if expandable; the slot is
 * kept so the lines stay aligned), badge of the call target, the line with the target
 * highlighted in its type colour, markers for „markiert“, missing and recursive calls.
 */
function LineContent({ node, icon, marked = false }: { node: DiagramNode; icon?: ReactNode; marked?: boolean }) {
  const target = callTarget(node)
  const text = lineLabel(node.lines[0])
  // The target is printed in the parameters, after line number and function.
  const at = target ? text.indexOf(target.name, 10) : -1
  return (
    <>
      <ExpandToggle node={node} target={expandTargetName(node)} />
      {icon}
      {target && <TypeBadge type={target.kind === 'schema' ? 'subSchema' : 'pcr'} />}
      <code className="min-w-0 flex-1 truncate font-mono text-[13px] whitespace-pre">
        {at < 0 ? (
          text
        ) : (
          <>
            {text.slice(0, at)}
            <span className={cn('font-semibold', target?.kind === 'schema' ? 'text-el-schema' : 'text-el-pcr')}>
              {target?.name}
            </span>
            {text.slice(at + (target?.name.length ?? 0))}
          </>
        )}
      </code>
      {marked && <MarkedMarker />}
      <StatusMarkers flags={node.flags} change={node.change} />
      {node.change && <ChangeMarker change={node.change} />}
      {node.flags.changesBelow && <ChangesBelowMarker />}
      <NodeActions node={node} />
    </>
  )
}

/**
 * Actions of a node with an Aufgeklappte Gruppe (an expanded call, the root of a PCR-Aufrufbaum):
 * „eine Ebene tiefer aufklappen“ and „alles darunter zuklappen“.
 */
function NodeActions({ node }: { node: DiagramNode }) {
  const { expandLevel, collapseBelow } = useDiagramActions()
  const open = node.flags.expanded || (node.kind === 'pcr' && node.path.length === 0 && node.flags.calling)
  if (!open) return null
  const actions = [
    { label: de.diagramView.expandLevel, icon: ChevronsDown, run: expandLevel },
    { label: de.diagramView.collapseBelow, icon: ChevronsUp, run: collapseBelow },
  ]
  return (
    <span className="flex shrink-0">
      {actions.map(({ label, icon: Icon, run }) => (
        <Button
          key={label}
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          title={label}
          className="nodrag nopan pointer-events-auto"
          onClick={(event) => {
            event.stopPropagation()
            run(node)
          }}
        >
          <Icon aria-hidden />
        </Button>
      ))}
    </span>
  )
}

/** Aufklapp-Pfeil: expands only via this button, never via a click on the node. */
function ExpandToggle({ node, target }: { node: DiagramNode; target: string }) {
  const { toggle } = useDiagramActions()
  const key = node.expansionKey
  if (key === undefined) return <span aria-hidden className="size-6 shrink-0" />
  const expanded = node.flags.expanded
  const label = expanded ? de.diagramView.collapse(target) : de.diagramView.expand(target)
  const Icon = expanded ? ChevronDown : ChevronRight
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      className="nodrag nopan pointer-events-auto shrink-0"
      onClick={(event) => {
        event.stopPropagation()
        toggle(key)
      }}
    >
      <Icon aria-hidden />
    </Button>
  )
}

/**
 * Status of a node beyond colour and line style: deaktiviert, fehlend and Rekursion as
 * symbol plus text, „unter deaktiviertem Aufruf“ as a symbol (name in its tooltip).
 */
export function StatusMarkers({ flags, change }: { flags: Partial<DiagramNode['flags']>; change?: NodeChange }) {
  return (
    <>
      {showsDeactivated(flags, change) && <Marker icon={CircleOff} text={de.diagramView.deactivated} />}
      {!flags.deactivated && flags.underDeactivated && <UnderDeactivatedMarker />}
      {flags.missing && <Marker icon={TriangleAlert} text={de.diagramView.missing} className="text-warning" />}
      {flags.recursive && <Marker icon={RotateCcw} text={de.diagramView.recursive} />}
    </>
  )
}

/** Symbol of everything below a deactivated call (the muted colour alone would not tell). */
function UnderDeactivatedMarker() {
  const text = de.diagramView.underDeactivated
  return (
    <span role="img" aria-label={text} title={text} className="flex shrink-0 items-center">
      <Ban aria-hidden className="size-3.5" />
    </span>
  )
}

/** Symbol plus text, so a status is not marked by colour alone. */
function Marker({ icon: Icon, text, className }: { icon: LucideIcon; text: string; className?: string }) {
  return (
    <span className={cn('flex shrink-0 items-center gap-1 text-xs', className)}>
      <Icon aria-hidden className="size-3.5" />
      {text}
    </span>
  )
}

/** Kommentarknoten: consecutive COM/** lines, muted and without border. */
export function CommentNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const focus = useNodeFocus(node)
  const label = nodeLabel(node, '')
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      {...focus}
      className={cn(
        'flex h-full w-full items-center gap-1.5 rounded-md px-2 text-muted-foreground',
        NODE_FOCUS_RING,
        tinted(node.change),
        dimmed(node),
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        {node.lines.map((line) => (
          <code key={line.lineNo} className="truncate font-mono text-[13px] leading-[18px] whitespace-pre">
            {lineLabel(line)}
          </code>
        ))}
      </span>
      <StatusMarkers flags={node.flags} change={node.change} />
      {node.change && <ChangeMarker change={node.change} />}
      <Handles />
    </div>
  )
}

/** Entscheidungsknoten: the `IF` line with its condition; the Nein-Pfad leaves on the right. */
export function DecisionNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const focus = useNodeFocus(node)
  const marked = useDiagramActions().marked === node.id
  const label = markedLabel(nodeLabel(node, ''), marked)
  const unclosed = node.flags.unclosed
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      aria-current={marked || undefined}
      {...focus}
      className={cn(
        NODE_FOCUS_RING,
        'flex h-full w-full items-center gap-1.5 rounded-md border border-el-function bg-background pr-2 pl-0.5',
        node.flags.deactivated && 'border-dashed text-muted-foreground',
        (unclosed || node.flags.missing) && 'border-warning',
        unclosed && 'border-dashed',
        tinted(node.change),
        dimmed(node),
        marked && MARKED,
      )}
    >
      <LineContent
        node={node}
        marked={marked}
        icon={<Diamond aria-hidden className="size-3.5 shrink-0 text-el-function" />}
      />
      {unclosed && <UnclosedMarker className="ml-auto" />}
      <Handle type="target" position={Position.Top} isConnectable={false} className="invisible" />
      <Handle type="source" position={Position.Bottom} isConnectable={false} className="invisible" />
      <Handle id={HANDLE.no} type="source" position={Position.Right} isConnectable={false} className="invisible" />
    </div>
  )
}

/** Zusammenführung at `ENDIF`: a small marker, the `ENDIF` text in small print left of it (the Nein-Pfad comes in from the right). */
export function MergeNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const focus = useNodeFocus(node)
  const label = nodeLabel(node, '')
  const text = node.lines[0]?.text ?? ''
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      {...focus}
      className={cn('relative h-full w-full rounded-md', NODE_FOCUS_RING, tinted(node.change), dimmed(node))}
    >
      <span
        className={cn(
          'absolute top-1/2 left-1/2 size-3 -translate-1/2 rounded-full border-2 border-muted-foreground bg-background',
          node.flags.underDeactivated && 'border-dashed',
        )}
      />
      {text && (
        <span className="absolute top-1/2 right-[calc(50%+16px)] max-w-[calc(50%-16px)] -translate-y-1/2 truncate text-xs text-muted-foreground">
          {text}
        </span>
      )}
      {node.change && (
        <span className="absolute top-1/2 left-[calc(50%+16px)] -translate-y-1/2">
          <ChangeMarker change={node.change} />
        </span>
      )}
      <Handle type="target" position={Position.Top} isConnectable={false} className="invisible" />
      {/* The Nein-Pfad comes in from the right, right next to the marker (6px = MERGE_NO_OFFSET in flow-nodes.ts). */}
      <Handle
        id={HANDLE.no}
        type="target"
        position={Position.Right}
        isConnectable={false}
        className="invisible !right-auto !left-[calc(50%+6px)]"
      />
      <Handle type="source" position={Position.Bottom} isConnectable={false} className="invisible" />
    </div>
  )
}

/** Rahmen around `BLOCK BEG`/`END` or a Schleife (`LPBEG`/`LPEND`): title bar, content shows through. */
export function FrameNode({ data }: NodeProps<FrameFlowNode>) {
  const { frame } = data
  const label = frameLabel(frame)
  const unclosed = frame.flags.unclosed
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      className={cn(
        'h-full w-full rounded-md border',
        frame.kind === 'loop' ? 'border-el-function' : 'border-border',
        unclosed && 'border-dashed border-warning',
        dimmed(frame),
      )}
    >
      {/* h-7 = LAYOUT.frameHeader */}
      <div className={cn('flex h-7 items-center gap-1.5 rounded-t-md px-2 text-xs', tinted(frame.change))}>
        {frame.kind === 'loop' && <Repeat aria-hidden className="size-3.5 shrink-0 text-el-function" />}
        <span className="truncate font-medium text-muted-foreground">{frameTitle(frame)}</span>
        {unclosed && <UnclosedMarker className="ml-auto" />}
        <span className={cn('flex shrink-0 gap-2', !unclosed && 'ml-auto')}>
          <StatusMarkers flags={frame.flags} change={frame.change} />
          {frame.change && <ChangeMarker change={frame.change} />}
        </span>
      </div>
    </div>
  )
}

/** Vergleich: Tönung of a geänderten or neuen node; text on it in the normal colour (design system, WCAG AA). */
const tinted = (change: NodeChange | undefined) => change && cn(CHANGE_TINT[change.change], 'text-foreground')

const SYMBOL_COLOUR: Record<NodeChange['change'] | 'removed', string> = {
  changed: 'text-diff-changed',
  added: 'text-diff-added',
  removed: 'text-diff-removed',
}

/**
 * Vergleich: Änderungsart of a node as symbol (~ geändert, + neu) plus text, with „nur Text“ and „aktiviert“ /
 * „deaktiviert“ as text, so it is never told by the Tönung alone.
 */
export function ChangeMarker({ change }: { change: NodeChange }) {
  const { symbol, text } = de.compare.changes[change.change]
  const Activation = change.activation === 'activated' ? Power : PowerOff
  return (
    <span data-change={change.change} className="flex shrink-0 items-center gap-1.5 text-xs text-foreground">
      <span className="flex items-center gap-1">
        <span aria-hidden className={cn('font-mono text-[13px] font-semibold', SYMBOL_COLOUR[change.change])}>
          {symbol}
        </span>
        {text}
      </span>
      {change.textOnly && <span className="font-semibold">{de.compare.textOnly}</span>}
      {change.activation && (
        <span className="flex items-center gap-1 font-semibold">
          <Activation aria-hidden className="size-3.5" />
          {de.compare[change.activation]}
        </span>
      )}
    </span>
  )
}

/**
 * Vergleich: hint „Änderungen darunter“ at a zugeklappten Aufruf, symbol in the Geändert-Farbe plus text, without
 * Tönung (the call itself is not geändert).
 */
export function ChangesBelowMarker() {
  return (
    <span data-changes-below className="flex shrink-0 items-center gap-1 text-xs font-medium text-foreground">
      <CornerDownRight aria-hidden className={cn('size-3.5', SYMBOL_COLOUR.changed)} />
      {de.diagramView.changesBelow}
    </span>
  )
}

/** Look of „n Zeilen entfernt“ (marker in the diagram and its legend example). */
export const REMOVED_MARKER =
  'flex items-center justify-center gap-1 rounded-full border border-diff-removed bg-diff-removed-tint px-2 text-xs text-foreground'

/** Symbol − of entfernten Zeilen (the text says it too). */
export function RemovedSymbol() {
  return (
    <span aria-hidden className={cn('font-mono text-[13px] font-semibold', SYMBOL_COLOUR.removed)}>
      {de.compare.changes.removed.symbol}
    </span>
  )
}

/**
 * Vergleich: marker „n Zeilen entfernt“ at a Lücke between two nodes. A button in the diagram's keyboard order;
 * click, Enter or Space opens the Gegenüberstellung of the schema at this place.
 */
export function RemovedNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const focus = useNodeFocus(node)
  const label = nodeLabel(node, '')
  return (
    <div
      role="button"
      aria-label={label}
      title={`${label}: ${de.diagramView.removedHint}`}
      {...focus}
      className={cn('h-full w-full', REMOVED_MARKER, NODE_FOCUS_RING, dimmed(node))}
    >
      <RemovedSymbol />
      <span>{label}</span>
      <Handles />
    </div>
  )
}

/** Warning symbol plus text: a Klammer without end is not marked by colour alone. */
export function UnclosedMarker({ className }: { className?: string }) {
  return <Marker icon={TriangleAlert} text={de.diagramView.unclosed} className={cn('text-warning', className)} />
}

/** Rücksprungkante of a Schleife: from the end of the content around the left back into the first node. */
export function LoopEdge({ sourceX, sourceY, targetX, targetY, markerEnd, style }: EdgeProps) {
  const left = targetX - LAYOUT.nodeWidth / 2 - LAYOUT.frameIndent / 2
  const step = LAYOUT.gap / 2
  const path = [
    `M ${sourceX} ${sourceY}`,
    `V ${sourceY + step}`,
    `H ${left}`,
    `V ${targetY - step}`,
    `H ${targetX}`,
    `V ${targetY}`,
  ].join(' ')
  return <BaseEdge path={path} markerEnd={markerEnd} style={style} />
}
