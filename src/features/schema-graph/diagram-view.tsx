import '@xyflow/react/dist/base.css'
import { MarkerType, Panel, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react'
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import { buildDiagram } from './diagram-model'
import {
  CommentNode,
  DecisionNode,
  FrameNode,
  LoopEdge,
  MergeNode,
  PcrNode,
  ProcessNode,
  SchemaNode,
} from './diagram-nodes'
import { toFlowEdges, toFlowNodes } from './flow-nodes'
import type { DiagramRoot } from './types'

const nodeTypes = {
  schema: SchemaNode,
  pcr: PcrNode,
  process: ProcessNode,
  comment: CommentNode,
  decision: DecisionNode,
  merge: MergeNode,
  frame: FrameNode,
}

const edgeTypes = { loop: LoopEdge }

/** Every edge ends in an arrow (the Rücksprungpfeil of a Schleife included). */
const defaultEdgeOptions = { markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 } }

/** Margin between the top-left corner of the view and the diagram at the start. */
const START = { x: 24, y: 24, zoom: 1 }

/**
 * Centre column: the Ablaufdiagramm (or PCR-Aufrufbaum) of the Diagrammwurzel.
 * React Flow renders, pans and zooms; positions come from the Diagramm-Modell.
 */
export function DiagramView({ stand, root }: { stand: Stand; root: DiagramRoot }) {
  return (
    <section aria-label={de.diagramView.label} className="relative h-full min-h-[60vh] w-full md:min-h-0">
      <ReactFlowProvider>
        {/* A new root starts a new view: top left, 100 % zoom. */}
        <DiagramCanvas key={`${root.kind}:${root.name}`} stand={stand} root={root} />
      </ReactFlowProvider>
    </section>
  )
}

function DiagramCanvas({ stand, root }: { stand: Stand; root: DiagramRoot }) {
  const diagram = useMemo(() => buildDiagram(stand, root), [stand, root])
  const nodes = useMemo(() => toFlowNodes(stand, diagram), [stand, diagram])
  const edges = useMemo(() => toFlowEdges(diagram), [diagram])

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      defaultEdgeOptions={defaultEdgeOptions}
      defaultViewport={START}
      minZoom={0.05}
      maxZoom={2}
      onlyRenderVisibleElements
      nodesDraggable={false}
      nodesConnectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      elementsSelectable={false}
      panOnDrag
      panOnScroll
      zoomOnScroll={false}
      zoomOnPinch
      zoomOnDoubleClick={false}
      zoomActivationKeyCode="Control"
      className="[--xy-background-color:var(--background)] [--xy-edge-stroke:var(--muted-foreground)] [--xy-attribution-background-color:transparent] [&_.diagram-edge-deactivated_.react-flow\_\_edge-path]:[stroke-dasharray:4_4] [&_.react-flow\_\_edge-text]:fill-muted-foreground [&_.react-flow\_\_edge-text]:text-xs [&_.react-flow\_\_edge-textbg]:fill-background"
    >
      <ZoomControls />
    </ReactFlow>
  )
}

function ZoomControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const buttons = [
    { label: de.diagramView.zoomIn, icon: ZoomIn, onClick: () => zoomIn() },
    { label: de.diagramView.zoomOut, icon: ZoomOut, onClick: () => zoomOut() },
    { label: de.diagramView.fit, icon: Maximize, onClick: () => fitView({ padding: 0.05 }) },
  ]
  return (
    <Panel position="bottom-left" className="flex gap-1">
      {buttons.map(({ label, icon: Icon, onClick }) => (
        <Button key={label} variant="outline" size="icon-sm" aria-label={label} title={label} onClick={onClick}>
          <Icon aria-hidden />
        </Button>
      ))}
    </Panel>
  )
}
