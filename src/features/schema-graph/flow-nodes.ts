import type { Node } from '@xyflow/react'
import type { Stand } from '@/model'
import { lineLabel } from './line-label'
import type { DiagramNode } from './types'

/** Data of a React Flow node: the positioned node of the Diagramm-Modell plus what it shows. */
export type FlowNodeData = { readonly node: DiagramNode; readonly text: string }
export type DiagramFlowNode = Node<FlowNodeData, DiagramNode['kind']>

/** Accessible name and tooltip of a node (full content; the node itself cuts long lines). */
export function nodeLabel(node: DiagramNode, text: string): string {
  switch (node.kind) {
    case 'schema':
      return [node.schema, text].filter(Boolean).join(' ')
    case 'pcr':
      return node.pcr ?? ''
    default:
      return node.lines.map(lineLabel).join('\n')
  }
}

/** React Flow nodes for the positioned nodes of a diagram. */
export function toFlowNodes(stand: Stand, nodes: readonly DiagramNode[]): DiagramFlowNode[] {
  return nodes.map((node) => ({
    id: node.id,
    type: node.kind,
    position: { x: node.x, y: node.y },
    width: node.width,
    height: node.height,
    data: { node, text: node.schema && node.kind === 'schema' ? (stand.schemas.get(node.schema)?.text ?? '') : '' },
    draggable: false,
    selectable: false,
    connectable: false,
  }))
}
