import type { SchemaLine } from '@/model'
import type { Flow, FlowItem, FlowNode } from './flow'
import type { DiagramEdge, DiagramEdgeKind, DiagramFrame, DiagramNode } from './types'

/** Layout constants (diagram units = px at 100 % zoom), ADR 0003. */
export const LAYOUT = {
  /** Fixed width of every node. */
  nodeWidth: 520,
  /** Height of a one-line node (process node, decision node, PCR node). */
  rowHeight: 28,
  /** Height of the root node. */
  rootHeight: 40,
  /** Height per line of a comment node, plus vertical padding. */
  commentLineHeight: 18,
  commentPadding: 10,
  /** Height of a Zusammenführung (small marker with the `ENDIF` text). */
  mergeHeight: 20,
  /** Vertical gap between consecutive nodes (room for the flow edge). */
  gap: 16,
  /** Indentation of a Rahmen's content (left and right). */
  frameIndent: 16,
  /** Height of a Rahmen's title bar above its content. */
  frameHeader: 28,
  /** Space below a Rahmen's content. */
  framePadding: 12,
  /** Horizontal gap between the Ja- and the Nein-Pfad (room for the edge into the Nein-Pfad). */
  branchGap: 40,
  /** Indentation of an Aufgeklappte Gruppe below its calling node. */
  groupIndent: 32,
  /** Marker „n Zeilen entfernt“ (Vergleich): small, centred on the flow between two nodes. */
  removedWidth: 200,
  removedHeight: 20,
} as const

function nodeHeight(node: FlowNode): number {
  switch (node.kind) {
    case 'schema':
      return LAYOUT.rootHeight
    case 'comment':
      return node.lines.length * LAYOUT.commentLineHeight + LAYOUT.commentPadding
    case 'merge':
      return LAYOUT.mergeHeight
    case 'removed':
      return LAYOUT.removedHeight
    default:
      return LAYOUT.rowHeight
  }
}

export interface Layout {
  readonly nodes: readonly DiagramNode[]
  readonly frames: readonly DiagramFrame[]
  readonly edges: readonly DiagramEdge[]
  readonly width: number
  readonly height: number
}

/** An open end of the flow: the next node is joined to it by an edge of this kind. */
interface Exit {
  readonly id: string
  readonly kind: DiagramEdgeKind
  readonly line?: SchemaLine
}

/** Result of placing a sequence of items. An empty sequence passes its incoming ends through. */
interface Placed {
  readonly exits: readonly Exit[]
  /** The first node placed, if any. */
  readonly first?: DiagramNode
  readonly width: number
  readonly height: number
}

/**
 * Deterministic top-to-bottom layout: items stacked in flow order, each followed
 * by a gap; Rahmen indent their content, the paths of a Gabelung stand side by
 * side (Ja left, Nein right). An element's position depends only on what lies
 * above it and on the Klammern enclosing it.
 */
export function layoutFlow(flow: Flow): Layout {
  const nodes: DiagramNode[] = []
  const frames: DiagramFrame[] = []
  const edges: DiagramEdge[] = []

  const connect = (incoming: readonly Exit[], target: DiagramNode) => {
    for (const exit of incoming) {
      edges.push({
        id: exit.kind === 'flow' ? `${exit.id}->${target.id}` : `${exit.id}->${target.id}:${exit.kind}`,
        kind: exit.kind,
        source: exit.id,
        target: target.id,
        deactivated: target.flags.deactivated || target.flags.underDeactivated,
        ...(exit.line && { line: exit.line }),
      })
    }
  }

  const placeNode = (flowNode: FlowNode, x: number, y: number, incoming: readonly Exit[]): DiagramNode => {
    const node: DiagramNode = { ...flowNode, x, y, width: LAYOUT.nodeWidth, height: nodeHeight(flowNode) }
    nodes.push(node)
    connect(incoming, node)
    return node
  }

  const placeSequence = (items: readonly FlowItem[], x: number, y: number, incoming: readonly Exit[]): Placed => {
    let exits = incoming
    let first: DiagramNode | undefined
    let width = 0
    let bottom = y
    let top = y
    for (const item of items) {
      const placed = placeItem(item, x, top, exits)
      exits = placed.exits
      first ??= placed.first
      width = Math.max(width, placed.width)
      bottom = top + placed.height
      top = bottom + LAYOUT.gap
    }
    return { exits, first, width, height: bottom - y }
  }

  /**
   * A node and, if expanded, its Aufgeklappte Gruppe indented directly below it.
   * The exits are those of the group (the flow returns from the called object), or
   * the node's own exit if the group is empty or absent.
   */
  const placeCalling = (
    flowNode: FlowNode,
    expansion: readonly FlowItem[] | undefined,
    x: number,
    y: number,
    incoming: readonly Exit[],
    exit: Exit['kind'] = 'flow',
  ): Placed & { readonly node: DiagramNode } => {
    const node = placeNode(flowNode, x, y, incoming)
    const own: Exit[] = [{ id: node.id, kind: exit }]
    if (!expansion?.length) return { node, exits: own, first: node, width: node.width, height: node.height }
    const group = placeSequence(expansion, x + LAYOUT.groupIndent, y + node.height + LAYOUT.gap, own)
    return {
      node,
      exits: group.exits,
      first: node,
      width: Math.max(node.width, LAYOUT.groupIndent + group.width),
      height: node.height + LAYOUT.gap + group.height,
    }
  }

  /**
   * Marker „n Zeilen entfernt“: centred on the flow, without edges of its own. The flow passes it by (behind it) from
   * the node before the Lücke to the node after it.
   */
  const placeMarker = (flowNode: FlowNode, x: number, y: number, incoming: readonly Exit[]): Placed => {
    const width = LAYOUT.removedWidth
    nodes.push({ ...flowNode, x: x + (LAYOUT.nodeWidth - width) / 2, y, width, height: LAYOUT.removedHeight })
    return { exits: incoming, width: LAYOUT.nodeWidth, height: LAYOUT.removedHeight }
  }

  const placeItem = (item: FlowItem, x: number, y: number, incoming: readonly Exit[]): Placed => {
    switch (item.type) {
      case 'node':
        if (item.node.kind === 'removed') return placeMarker(item.node, x, y, incoming)
        return placeCalling(item.node, item.expansion, x, y, incoming)
      case 'frame': {
        // Reserve the place so outer Rahmen come before inner ones.
        const at = frames.length
        frames.push(undefined as unknown as DiagramFrame)
        const content = placeSequence(item.items, x + LAYOUT.frameIndent, y + LAYOUT.frameHeader, incoming)
        if (item.frame.kind === 'loop' && content.first) {
          connect(
            content.exits.map((exit) => ({ id: exit.id, kind: 'loop' })),
            content.first,
          )
        }
        const width = Math.max(LAYOUT.nodeWidth, content.width) + 2 * LAYOUT.frameIndent
        const height = LAYOUT.frameHeader + content.height + LAYOUT.framePadding
        frames[at] = { ...item.frame, x, y, width, height }
        return { exits: content.exits, first: content.first, width, height }
      }
      case 'fork': {
        // An Aufgeklappte Gruppe of the decision stands between it and its paths; the paths leave the decision itself.
        const { node: decision, height: decisionHeight, width: decisionWidth } = placeCalling(item.decision, item.expansion, x, y, incoming)
        const pathsTop = y + decisionHeight + LAYOUT.gap
        const yes = placeSequence(item.yes, x, pathsTop, [{ id: decision.id, kind: 'yes' }])
        const noX = x + Math.max(LAYOUT.nodeWidth, yes.width) + LAYOUT.branchGap
        const no = placeSequence(item.no, noX, pathsTop, [
          { id: decision.id, kind: 'no', ...(item.elseLine && { line: item.elseLine }) },
        ])
        // An empty Nein-Pfad still keeps its lane right of the Ja-Pfad.
        const width = Math.max(decisionWidth, noX - x + no.width)
        const pathsBottom = pathsTop + Math.max(yes.height, no.height)
        const ends = [...yes.exits, ...no.exits]
        if (!item.merge) return { exits: ends, first: decision, width, height: pathsBottom - y }
        const merge = placeNode(item.merge, x, pathsBottom + LAYOUT.gap, ends)
        return {
          exits: [{ id: merge.id, kind: 'flow' }],
          first: decision,
          width,
          height: merge.y + merge.height - y,
        }
      }
    }
  }

  placeSequence(flow.items, 0, 0, [])
  let width = 0
  let height = 0
  for (const e of [...nodes, ...frames]) {
    width = Math.max(width, e.x + e.width)
    height = Math.max(height, e.y + e.height)
  }
  return { nodes, frames, edges, width, height }
}
