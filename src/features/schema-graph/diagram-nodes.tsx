import { Handle, Position, type NodeProps } from '@xyflow/react'
import { TypeBadge } from '@/components/type-badge'
import { cn } from '@/lib/utils'
import { type DiagramFlowNode, nodeLabel } from './flow-nodes'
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
