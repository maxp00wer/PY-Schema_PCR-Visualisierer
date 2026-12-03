import { BaseEdge, Handle, Position, type EdgeProps, type NodeProps } from '@xyflow/react'
import { Diamond, Repeat, TriangleAlert } from 'lucide-react'
import { TypeBadge } from '@/components/type-badge'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { type DiagramFlowNode, type FrameFlowNode, frameLabel, frameTitle, HANDLE, nodeLabel } from './flow-nodes'
import { LAYOUT } from './layout'
import { lineLabel } from './line-label'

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
  const label = nodeLabel(node, text)
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      className="flex h-full w-full items-center gap-2 rounded-md border border-el-schema bg-card px-3"
    >
      <TypeBadge type={node.flags.main ? 'schema' : 'subSchema'} />
      <span className="font-mono text-[13px] font-semibold">{node.schema}</span>
      <span className="truncate text-sm text-muted-foreground">{text}</span>
      <Handles />
    </div>
  )
}

/** Root of a PCR-Aufrufbaum. */
export function PcrNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const label = nodeLabel(node, '')
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      className="flex h-full w-full items-center gap-2 rounded-md border border-el-pcr bg-card px-3"
    >
      <TypeBadge type="pcr" />
      <span className="font-mono text-[13px] font-semibold">{node.pcr}</span>
      <Handles />
    </div>
  )
}

/** Prozessknoten: one schema line in a mono row of fixed width; long content is cut (full text in the tooltip). */
export function ProcessNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const label = nodeLabel(node, '')
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      className={cn(
        'flex h-full w-full items-center rounded-md border bg-background px-2',
        node.flags.deactivated && 'border-dashed text-muted-foreground',
      )}
    >
      <code className="min-w-0 flex-1 truncate font-mono text-[13px] whitespace-pre">{label}</code>
      <Handles />
    </div>
  )
}

/** Kommentarknoten: consecutive COM/** lines, muted and without border. */
export function CommentNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const label = nodeLabel(node, '')
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      className="flex h-full w-full flex-col justify-center px-2 text-muted-foreground"
    >
      {node.lines.map((line) => (
        <code key={line.lineNo} className="truncate font-mono text-[13px] leading-[18px] whitespace-pre">
          {lineLabel(line)}
        </code>
      ))}
      <Handles />
    </div>
  )
}

/** Entscheidungsknoten: the `IF` line with its condition; the Nein-Pfad leaves on the right. */
export function DecisionNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const label = nodeLabel(node, '')
  const unclosed = node.flags.unclosed
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      className={cn(
        'flex h-full w-full items-center gap-2 rounded-md border border-el-function bg-background px-2',
        node.flags.deactivated && 'border-dashed text-muted-foreground',
        unclosed && 'border-dashed border-warning',
      )}
    >
      <Diamond aria-hidden className="size-3.5 shrink-0 text-el-function" />
      <code className="min-w-0 flex-1 truncate font-mono text-[13px] whitespace-pre">{lineLabel(node.lines[0])}</code>
      {unclosed && <UnclosedMarker />}
      <Handle type="target" position={Position.Top} isConnectable={false} className="invisible" />
      <Handle type="source" position={Position.Bottom} isConnectable={false} className="invisible" />
      <Handle id={HANDLE.no} type="source" position={Position.Right} isConnectable={false} className="invisible" />
    </div>
  )
}

/** Zusammenführung at `ENDIF`: a small marker, the `ENDIF` text in small print left of it (the Nein-Pfad comes in from the right). */
export function MergeNode({ data }: NodeProps<DiagramFlowNode>) {
  const { node } = data
  const label = nodeLabel(node, '')
  const text = node.lines[0]?.text ?? ''
  return (
    <div role="group" aria-label={label} title={label} className="relative h-full w-full">
      <span className="absolute top-1/2 left-1/2 size-3 -translate-1/2 rounded-full border-2 border-muted-foreground bg-background" />
      {text && (
        <span className="absolute top-1/2 right-[calc(50%+16px)] max-w-[calc(50%-16px)] -translate-y-1/2 truncate text-xs text-muted-foreground">
          {text}
        </span>
      )}
      <Handle type="target" position={Position.Top} isConnectable={false} className="invisible" />
      {/* The Nein-Pfad comes in from the right, right next to the marker. */}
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
      )}
    >
      {/* h-7 = LAYOUT.frameHeader */}
      <div className="flex h-7 items-center gap-1.5 px-2 text-xs">
        {frame.kind === 'loop' && <Repeat aria-hidden className="size-3.5 shrink-0 text-el-function" />}
        <span className="truncate font-medium text-muted-foreground">{frameTitle(frame)}</span>
        {unclosed && <UnclosedMarker />}
      </div>
    </div>
  )
}

/** Warning symbol plus text: a Klammer without end is not marked by colour alone. */
function UnclosedMarker() {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-warning">
      <TriangleAlert aria-hidden className="size-3.5" />
      {de.diagramView.unclosed}
    </span>
  )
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
