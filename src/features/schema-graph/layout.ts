import type { Flow, FlowNode } from './flow'
import type { DiagramEdge, DiagramFrame, DiagramNode } from './types'

/** Layout constants (diagram units = px at 100 % zoom), ADR 0003. */
export const LAYOUT = {
  /** Fixed width of every node. */
  nodeWidth: 520,
  /** Height of a one-line node (process node, PCR node). */
  rowHeight: 28,
  /** Height of the root node. */
  rootHeight: 40,
  /** Height per line of a comment node, plus vertical padding. */
  commentLineHeight: 18,
  commentPadding: 10,
  /** Vertical gap between consecutive nodes (room for the flow edge). */
  gap: 16,
} as const

function nodeHeight(node: FlowNode): number {
  switch (node.kind) {
    case 'schema':
      return LAYOUT.rootHeight
    case 'comment':
      return node.lines.length * LAYOUT.commentLineHeight + LAYOUT.commentPadding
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

/**
 * Deterministic top-to-bottom layout: nodes stacked in flow order at x = 0,
 * each followed by a gap; consecutive nodes are joined by a flow edge.
 * A node's position depends only on what lies above it.
 */
export function layoutFlow(flow: Flow): Layout {
  const nodes: DiagramNode[] = []
  const edges: DiagramEdge[] = []
  let y = 0
  let previous: DiagramNode | undefined
  for (const item of flow.items) {
    const node: DiagramNode = { ...item.node, x: 0, y, width: LAYOUT.nodeWidth, height: nodeHeight(item.node) }
    nodes.push(node)
    if (previous) {
      edges.push({
        id: `${previous.id}->${node.id}`,
        kind: 'flow',
        source: previous.id,
        target: node.id,
        deactivated: node.flags.deactivated || node.flags.underDeactivated,
      })
    }
    previous = node
    y += node.height + LAYOUT.gap
  }
  return {
    nodes,
    frames: [],
    edges,
    width: nodes.length > 0 ? LAYOUT.nodeWidth : 0,
    height: nodes.length > 0 ? y - LAYOUT.gap : 0,
  }
}
