import { type Edge, type Node, type NodeHandle, Position } from '@xyflow/react'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import { lineLabel } from './line-label'
import type { Diagram, DiagramEdge, DiagramFrame, DiagramNode, NodeChange } from './types'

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
      return [node.pcr ?? '', ...pcrSummary(node), ...statusTexts(node), ...changeTexts(node.change)].join('\n')
    case 'removed':
      return de.diagramView.removed(node.removed?.count ?? 0)
    default:
      return [...node.lines.map(lineLabel), ...statusTexts(node), ...changeTexts(node.change)].join('\n')
  }
}

/** Vergleich: Änderungsart and Kennzeichen of a node as text (never colour or symbol alone). */
export function changeTexts(change: NodeChange | undefined): string[] {
  if (!change) return []
  return [
    de.compare.changes[change.change].text,
    ...(change.textOnly ? [de.compare.textOnly] : []),
    ...(change.activation ? [de.compare[change.activation]] : []),
  ]
}

/**
 * Whether the status „deaktiviert“ is named. Not for a line deaktiviert im Vergleich: its Vergleichsangabe
 * already says „deaktiviert“, which is named only once. The node still looks deactivated.
 */
export function showsDeactivated(flags: Partial<DiagramNode['flags']>, change: NodeChange | undefined): boolean {
  return Boolean(flags.deactivated) && change?.activation !== 'deactivated'
}

/** Status of a node as text (tooltip, accessible name): colour and line style never carry meaning alone. */
function statusTexts(node: DiagramNode): string[] {
  const { flags } = node
  const texts = [
    [flags.unclosed, de.diagramView.unclosed],
    [flags.missing, de.diagramView.missing],
    [flags.recursive, de.diagramView.recursive],
    [showsDeactivated(flags, node.change), de.diagramView.deactivated],
    [flags.underDeactivated, de.diagramView.underDeactivated],
    [flags.changesBelow, de.diagramView.changesBelow],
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
  return [frameTitle(frame), ...(frame.flags.unclosed ? [de.diagramView.unclosed] : []), ...changeTexts(frame.change)].join(
    '\n',
  )
}

/**
 * React Flow's handle size (`min-width`/`min-height` of `.react-flow__handle` in
 * `@xyflow/react/dist/base.css`). Handles sit centred on the border of a node; edges attach
 * at the outer side of the handle. Keep in sync with the `Handle`s in `diagram-nodes.tsx`.
 */
const HANDLE_SIZE = 5
const HALF = HANDLE_SIZE / 2

/** Offset of the Nein-Pfad target of a Zusammenführung right of its centre (= `!left-[calc(50%+6px)]` in `MergeNode`). */
const MERGE_NO_OFFSET = 6

/**
 * Handles of a node as React Flow would measure them in the DOM (see `diagram-nodes.tsx`):
 * in at the top centre, out at the bottom centre, the Nein-Pfad out on the right of a decision
 * and in next to the marker of a Zusammenführung. Known up front, so React Flow never has to
 * measure a node; the default handle of each type comes first.
 */
function nodeHandles(kind: DiagramNode['kind'], width: number, height: number): NodeHandle[] {
  const handle = (type: 'source' | 'target', position: Position, x: number, y: number, id: string | null = null) => ({
    id,
    type,
    position,
    x,
    y,
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
  })
  const top = handle('target', Position.Top, width / 2 - HALF, -HALF)
  const bottom = handle('source', Position.Bottom, width / 2 - HALF, height - HALF)
  if (kind === 'decision') return [top, bottom, handle('source', Position.Right, width - HALF, height / 2 - HALF, HANDLE.no)]
  if (kind === 'merge') {
    const no = handle('target', Position.Right, width / 2 + MERGE_NO_OFFSET + HALF, height / 2 - HALF, HANDLE.no)
    return [top, no, bottom]
  }
  return [top, bottom]
}

/**
 * React Flow nodes for the Rahmen (outer before inner, behind everything) and the positioned nodes of a diagram.
 *
 * Every node carries its size and handles, so React Flow never measures the DOM. Pass the
 * previous result as `previous`: an element whose content is unchanged keeps its object, so
 * React Flow skips it (Leistungsgrenze: after expanding, only what moved or changed is new).
 */
export function toFlowNodes(
  stand: Stand,
  diagram: Diagram,
  previous: readonly (FrameFlowNode | DiagramFlowNode)[] = [],
): (FrameFlowNode | DiagramFlowNode)[] {
  const before = new Map(previous.map((n) => [n.id, n]))
  const frames = diagram.frames.map((frame): FrameFlowNode => {
    const old = before.get(frame.id)
    if (old?.type === 'frame' && sameFrame(old.data.frame, frame)) return old
    return {
      id: frame.id,
      type: 'frame',
      position: { x: frame.x, y: frame.y },
      width: frame.width,
      height: frame.height,
      measured: { width: frame.width, height: frame.height },
      handles: [],
      data: { frame },
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
    }
  })
  const nodes = diagram.nodes.map((node): DiagramFlowNode => {
    const text = node.schema && node.kind === 'schema' ? (stand.schemas.get(node.schema)?.text ?? '') : ''
    const old = before.get(node.id)
    if (old && old.type !== 'frame' && old.data.text === text && sameNode(old.data.node, node)) return old
    return {
      id: node.id,
      type: node.kind,
      position: { x: node.x, y: node.y },
      width: node.width,
      height: node.height,
      measured: { width: node.width, height: node.height },
      handles: nodeHandles(node.kind, node.width, node.height),
      data: { node, text },
      draggable: false,
      selectable: false,
      connectable: false,
    }
  })
  return [...frames, ...nodes]
}

/** Same position, size and content (ids encode the Aufrufpfad; lines and calls are objects of the Stand). */
function sameNode(a: DiagramNode, b: DiagramNode): boolean {
  return (
    sameBox(a, b) &&
    a.kind === b.kind &&
    a.schema === b.schema &&
    a.pcr === b.pcr &&
    a.expansionKey === b.expansionKey &&
    a.path.length === b.path.length &&
    sameFlags(a.flags, b.flags) &&
    sameChange(a.change, b.change) &&
    a.removed?.count === b.removed?.count &&
    a.removed?.gapBefore === b.removed?.gapBefore &&
    a.removed?.baseSchema === b.removed?.baseSchema &&
    sameItems(a.lines, b.lines) &&
    sameItems(a.calls, b.calls) &&
    sameItems(a.callers ?? [], b.callers ?? []) &&
    (a.callers === undefined) === (b.callers === undefined)
  )
}

function sameFrame(a: DiagramFrame, b: DiagramFrame): boolean {
  return (
    sameBox(a, b) &&
    a.kind === b.kind &&
    a.path.length === b.path.length &&
    sameFlags(a.flags, b.flags) &&
    sameChange(a.change, b.change) &&
    sameItems(a.lines, b.lines)
  )
}

const sameChange = (a: NodeChange | undefined, b: NodeChange | undefined) =>
  a?.change === b?.change && a?.textOnly === b?.textOnly && a?.activation === b?.activation

type Box = { readonly id: string; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
const sameBox = (a: Box, b: Box) => a.id === b.id && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

function sameFlags(a: DiagramNode['flags'], b: DiagramNode['flags']): boolean {
  return (Object.keys(a) as (keyof DiagramNode['flags'])[]).every((key) => a[key] === b[key])
}

const sameItems = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((item, i) => item === b[i])

/**
 * React Flow edges: straight flow, Ja/Nein with labels around the Gabelung, Rücksprung of a Schleife.
 * Like `toFlowNodes`, an unchanged edge keeps its object from `previous`.
 */
export function toFlowEdges(diagram: Diagram, previous: readonly Edge[] = []): Edge[] {
  const before = new Map(previous.map((e) => [e.id, e]))
  const byId = new Map(diagram.nodes.map((n) => [n.id, n]))
  return diagram.edges.map((edge) => {
    const source = byId.get(edge.source)!
    const target = byId.get(edge.target)!
    // Into a Zusammenführung from the Nein-Pfad (or straight from the decision): enter on the right.
    const intoMergeFromRight = target.kind === 'merge' && (edge.kind === 'no' || source.x > target.x)
    const next: Edge = {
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
    const old = before.get(edge.id)
    return old && sameEdge(old, next) ? old : next
  })
}

function sameEdge(a: Edge, b: Edge): boolean {
  return (
    a.source === b.source &&
    a.target === b.target &&
    a.type === b.type &&
    a.sourceHandle === b.sourceHandle &&
    a.targetHandle === b.targetHandle &&
    a.label === b.label &&
    a.className === b.className
  )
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
