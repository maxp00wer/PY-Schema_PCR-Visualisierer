import type { Edge, Node } from '@xyflow/react'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import { lineLabel } from './line-label'
import type { Diagram, DiagramEdge, DiagramFrame, DiagramNode } from './types'

/** Data of a React Flow node: the positioned node of the Diagramm-Modell plus what it shows. */
export type FlowNodeData = { readonly node: DiagramNode; readonly text: string }
export type DiagramFlowNode = Node<FlowNodeData, DiagramNode['kind']>
/** A Rahmen, drawn as a React Flow node behind the nodes it encloses. */
export type FrameFlowNode = Node<{ readonly frame: DiagramFrame }, 'frame'>

/** Handle ids of decision and merge nodes: the Nein-Pfad leaves and returns on the right. */
export const HANDLE = { no: 'no' } as const

/** Accessible name and tooltip of a node (full content; the node itself cuts long lines). */
export function nodeLabel(node: DiagramNode, text: string): string {
  switch (node.kind) {
    case 'schema':
      return [node.schema, text].filter(Boolean).join(' ')
    case 'pcr':
      return [node.pcr ?? '', ...pcrSummary(node), ...statusTexts(node)].join('\n')
    default:
      return [...node.lines.map(lineLabel), ...statusTexts(node)].join('\n')
  }
}

/** Status of a node as text (tooltip, accessible name): colour and line style never carry meaning alone. */
function statusTexts(node: DiagramNode): string[] {
  const { flags } = node
  const texts = [
    [flags.unclosed, de.diagramView.unclosed],
    [flags.missing, de.diagramView.missing],
    [flags.recursive, de.diagramView.recursive],
    [flags.deactivated, de.diagramView.deactivated],
    [flags.underDeactivated, de.diagramView.underDeactivated],
  ] as const
  return texts.filter(([on]) => on).map(([, text]) => text)
}

/** Summary of a PCR node: „n Zweige“ only for more than one ESG, „n Aufrufe“ only for more than one calling line. */
export function pcrSummary(node: DiagramNode): string[] {
  const { branchCount, callCount } = node.flags
  return [
    ...(branchCount > 1 ? [de.diagramView.branches(branchCount)] : []),
    ...(callCount > 1 ? [de.diagramView.calls(callCount)] : []),
  ]
}

/** Name(s) of what a calling node expands to (all PCRs of a line with several PCR calls). */
export function expandTargetName(node: DiagramNode): string {
  if (node.kind === 'pcr') return node.pcr ?? ''
  if (node.calls.some((c) => c.to.kind === 'schema')) return callTarget(node)?.name ?? ''
  return node.calls.map((c) => c.to.name).join(', ')
}

/** The schema or PCR a calling node expands to, or the first one it calls (for the badge and the Aufklapp-Pfeil). */
export function callTarget(node: DiagramNode): DiagramNode['calls'][number]['to'] | undefined {
  return (node.calls.find((c) => c.to.kind === 'schema') ?? node.calls[0])?.to
}

/** Title of a Rahmen: the `BLOCK BEG` text, or „Schleife“ with Par1–Par4 and text of the `LPBEG` line. */
export function frameTitle(frame: DiagramFrame): string {
  const start = frame.lines[0]
  if (frame.kind === 'block') return start.text
  const params = [start.par1, start.par2, start.par3, start.par4].filter(Boolean)
  return [de.diagramView.loop, ...params, start.text].filter(Boolean).join(' ')
}

/** Accessible name and tooltip of a Rahmen. */
export function frameLabel(frame: DiagramFrame): string {
  return [frameTitle(frame), ...(frame.flags.unclosed ? [de.diagramView.unclosed] : [])].join('\n')
}

/** React Flow nodes for the Rahmen (outer before inner, behind everything) and the positioned nodes of a diagram. */
export function toFlowNodes(stand: Stand, diagram: Diagram): (FrameFlowNode | DiagramFlowNode)[] {
  const frames = diagram.frames.map(
    (frame): FrameFlowNode => ({
      id: frame.id,
      type: 'frame',
      position: { x: frame.x, y: frame.y },
      width: frame.width,
      height: frame.height,
      data: { frame },
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
    }),
  )
  const nodes = diagram.nodes.map(
    (node): DiagramFlowNode => ({
      id: node.id,
      type: node.kind,
      position: { x: node.x, y: node.y },
      width: node.width,
      height: node.height,
      data: { node, text: node.schema && node.kind === 'schema' ? (stand.schemas.get(node.schema)?.text ?? '') : '' },
      draggable: false,
      selectable: false,
      connectable: false,
    }),
  )
  return [...frames, ...nodes]
}

/** React Flow edges: straight flow, Ja/Nein with labels around the Gabelung, Rücksprung of a Schleife. */
export function toFlowEdges(diagram: Diagram): Edge[] {
  const byId = new Map(diagram.nodes.map((n) => [n.id, n]))
  return diagram.edges.map((edge) => {
    const source = byId.get(edge.source)!
    const target = byId.get(edge.target)!
    // Into a Zusammenführung from the Nein-Pfad (or straight from the decision): enter on the right.
    const intoMergeFromRight = target.kind === 'merge' && (edge.kind === 'no' || source.x > target.x)
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: edgeType(edge, intoMergeFromRight || source.x !== target.x),
      sourceHandle: edge.kind === 'no' ? HANDLE.no : undefined,
      targetHandle: intoMergeFromRight ? HANDLE.no : undefined,
      label: edgeLabel(edge),
      selectable: false,
      focusable: false,
      className: edge.deactivated ? 'diagram-edge-deactivated' : undefined,
    }
  })
}

/** Straight down within a column; right-angled where the flow changes column (Rahmen, Nein-Pfad). */
function edgeType(edge: DiagramEdge, changesColumn: boolean): string {
  if (edge.kind === 'loop') return 'loop'
  return edge.kind === 'no' || changesColumn ? 'smoothstep' : 'straight'
}

function edgeLabel(edge: DiagramEdge): string | undefined {
  if (edge.kind === 'yes') return de.diagramView.yes
  if (edge.kind === 'no') return [de.diagramView.no, edge.line?.text].filter(Boolean).join(' · ')
  return undefined
}
