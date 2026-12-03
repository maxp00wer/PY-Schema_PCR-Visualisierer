import '@xyflow/react/dist/base.css'
import { MarkerType, Panel, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react'
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { useMemo } from 'react'
import type { Selection } from '@/features/import/selection'
import { Button } from '@/components/ui/button'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import { DiagramActionsContext } from './diagram-actions'
import { DiagramLegend } from './diagram-legend'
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
import { selectionOf } from './node-selection'
import type { DiagramRoot, ExpansionState } from './types'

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

interface DiagramViewProps {
  readonly stand: Stand
  readonly root: DiagramRoot
  /** Klappzustand of this root. */
  readonly expanded: ExpansionState
  /** Expands or collapses the occurrence with this key. */
  readonly onToggle: (key: string) => void
  /** Sets the Detailauswahl for a clicked node; the diagram itself does not change. */
  readonly onSelect: (selection: Selection) => void
}

/**
 * Centre column: the Ablaufdiagramm (or PCR-Aufrufbaum) of the Diagrammwurzel.
 * React Flow renders, pans and zooms; positions come from the Diagramm-Modell.
 * Expanding only moves what lies below the expanded node and the viewport stays
 * put, so the node keeps its place on screen.
 */
export function DiagramView({ stand, root, expanded, onToggle, onSelect }: DiagramViewProps) {
  const actions = useMemo(() => ({ toggle: onToggle }), [onToggle])
  return (
    <section aria-label={de.diagramView.label} className="relative h-full min-h-[60vh] w-full md:min-h-0">
      <ReactFlowProvider>
        <DiagramActionsContext value={actions}>
          {/* A new root starts a new view: top left, 100 % zoom. */}
          <DiagramCanvas
            key={`${root.kind}:${root.name}`}
            stand={stand}
            root={root}
            expanded={expanded}
            onSelect={onSelect}
          />
        </DiagramActionsContext>
      </ReactFlowProvider>
    </section>
  )
}

function DiagramCanvas({ stand, root, expanded, onSelect }: Omit<DiagramViewProps, 'onToggle'>) {
  const diagram = useMemo(() => buildDiagram(stand, root, expanded), [stand, root, expanded])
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
      onNodeClick={(_, flowNode) => {
        // A click only sets the Detailauswahl; Rahmen select nothing.
        if ('node' in flowNode.data) onSelect(selectionOf(stand, flowNode.data.node))
      }}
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
      className="[&_.react-flow\_\_node:not(.react-flow\_\_node-frame)]:cursor-pointer [--xy-background-color:var(--background)] [--xy-edge-stroke:var(--muted-foreground)] [--xy-attribution-background-color:transparent] [&_.diagram-edge-deactivated_.react-flow\_\_edge-path]:[stroke-dasharray:4_4] [&_.react-flow\_\_edge-text]:fill-muted-foreground [&_.react-flow\_\_edge-text]:text-xs [&_.react-flow\_\_edge-textbg]:fill-background"
    >
      <ZoomControls />
      <DiagramLegend />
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
