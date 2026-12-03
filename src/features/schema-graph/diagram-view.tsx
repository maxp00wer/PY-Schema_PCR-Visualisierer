import '@xyflow/react/dist/base.css'
import { MarkerType, Panel, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react'
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { type KeyboardEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Selection } from '@/features/import/selection'
import { Button } from '@/components/ui/button'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import { type DiagramActions, DiagramActionsContext, NODE_FOCUS_ATTRIBUTE } from './diagram-actions'
import { DiagramLegend } from './diagram-legend'
import { buildDiagram } from './diagram-model'
import { collapseAllBelow, expandOneLevel, toggleExpansion } from './expansion'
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
import { firstChildNode, nextNode, parentNode, previousNode } from './navigation'
import { selectionOf } from './node-selection'
import type { Diagram, DiagramNode, DiagramRoot, ExpansionState } from './types'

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

/** Space kept between a node scrolled into view and the edge of the diagram. */
const REVEAL_MARGIN = 24

interface DiagramViewProps {
  readonly stand: Stand
  readonly root: DiagramRoot
  /** Klappzustand of this root. */
  readonly expanded: ExpansionState
  /** Changes the Klappzustand of this root. */
  readonly onExpansionChange: (update: (state: ExpansionState) => ExpansionState) => void
  /** Sets the Detailauswahl for a clicked node; the diagram itself does not change. */
  readonly onSelect: (selection: Selection) => void
}

/**
 * Centre column: the Ablaufdiagramm (or PCR-Aufrufbaum) of the Diagrammwurzel.
 * React Flow renders, pans and zooms; positions come from the Diagramm-Modell.
 * Expanding only moves what lies below the expanded node and the viewport stays
 * put, so the node keeps its place on screen.
 */
export function DiagramView({ root, ...props }: DiagramViewProps) {
  return (
    <section aria-label={de.diagramView.label} className="relative h-full min-h-[60vh] w-full md:min-h-0">
      <ReactFlowProvider>
        {/* A new root starts a new view: top left, 100 % zoom. */}
        <DiagramCanvas key={`${root.kind}:${root.name}`} root={root} {...props} />
      </ReactFlowProvider>
    </section>
  )
}

function DiagramCanvas({ stand, root, expanded, onExpansionChange, onSelect }: DiagramViewProps) {
  const diagram = useMemo(() => buildDiagram(stand, root, expanded), [stand, root, expanded])
  const { nodes, edges } = useFlowElements(stand, diagram)
  const keyboard = useKeyboardFocus(diagram)

  // The handlers read the latest diagram and callbacks from a ref, so the actions (and with them
  // every rendered node) only change with the tab stop, not with each Klappzustand.
  const latest = useRef({ diagram, stand, keyboard, onExpansionChange, onSelect })
  useLayoutEffect(() => {
    latest.current = { diagram, stand, keyboard, onExpansionChange, onSelect }
  })

  const actions = useMemo<DiagramActions>(
    () => ({
      toggle: (key) => latest.current.onExpansionChange((state) => toggleExpansion(state, key)),
      expandLevel: (node) => {
        const { diagram, onExpansionChange } = latest.current
        onExpansionChange((state) => expandOneLevel(diagram, state, node.id))
      },
      collapseBelow: (node) => latest.current.onExpansionChange((state) => collapseAllBelow(state, node)),
      tabStop: keyboard.tabStop,
      onNodeFocus: (node) => latest.current.keyboard.onNodeFocus(node),
      onNodeKeyDown: (node: DiagramNode, event: KeyboardEvent<HTMLElement>) => {
        const { diagram, stand, keyboard, onExpansionChange, onSelect } = latest.current
        // Tree view: ↑/↓ previous/next visible node, → expand or first child, ← collapse or calling node.
        const expandable = node.expansionKey !== undefined
        const key = node.expansionKey ?? ''
        const handlers: Record<string, () => void> = {
          ArrowDown: () => keyboard.moveTo(nextNode(diagram, node.id)),
          ArrowUp: () => keyboard.moveTo(previousNode(diagram, node.id)),
          ArrowRight: () =>
            expandable && !node.flags.expanded
              ? onExpansionChange((state) => toggleExpansion(state, key))
              : keyboard.moveTo(firstChildNode(diagram, node.id)),
          ArrowLeft: () =>
            expandable && node.flags.expanded
              ? onExpansionChange((state) => toggleExpansion(state, key))
              : keyboard.moveTo(parentNode(diagram, node.id)),
          Enter: () => onSelect(selectionOf(stand, node)),
        }
        const handler = handlers[event.key]
        if (!handler) return
        event.preventDefault()
        handler()
      },
    }),
    [keyboard.tabStop],
  )

  return (
    <DiagramActionsContext value={actions}>
      <ReactFlow
        ref={keyboard.container}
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
    </DiagramActionsContext>
  )
}

/**
 * The diagram handed over to React Flow. Elements that did not change since the last
 * hand-over keep their objects, so React Flow only re-processes what moved or changed
 * (Leistungsgrenze: expanding near the top of a large diagram stays fast).
 */
function useFlowElements(stand: Stand, diagram: Diagram) {
  const handOver = (previous?: FlowElements): FlowElements => ({
    stand,
    diagram,
    nodes: toFlowNodes(stand, diagram, previous?.nodes),
    edges: toFlowEdges(diagram, previous?.edges),
  })
  const [elements, setElements] = useState(handOver)
  if (elements.stand === stand && elements.diagram === diagram) return elements
  // A new diagram: hand it over now, reusing the previous elements (state from the previous render).
  const next = handOver(elements)
  setElements(next)
  return next
}

interface FlowElements {
  readonly stand: Stand
  readonly diagram: Diagram
  readonly nodes: ReturnType<typeof toFlowNodes>
  readonly edges: ReturnType<typeof toFlowEdges>
}

/**
 * Keyboard focus of the diagram: one node is the tab stop (the last focused one, else the
 * first), moving the focus scrolls the node into view first. Only nodes in view are rendered,
 * so the focus is set once the node exists.
 */
function useKeyboardFocus(diagram: Diagram) {
  const [focused, setFocused] = useState<string>()
  const [pending, setPending] = useState<string>()
  const container = useRef<HTMLDivElement>(null)
  const { getViewport, setViewport } = useReactFlow()

  const tabStop = diagram.nodes.some((n) => n.id === focused) ? focused : diagram.nodes[0]?.id

  /** Pans just as far as needed to show the whole node (with a margin). */
  const reveal = useCallback(
    (node: DiagramNode) => {
      const view = container.current?.getBoundingClientRect()
      if (!view) return
      const { x, y, zoom } = getViewport()
      const shift = (start: number, size: number, view: number) => {
        const end = start + size
        if (start < REVEAL_MARGIN || size > view - 2 * REVEAL_MARGIN) return REVEAL_MARGIN - start
        if (end > view - REVEAL_MARGIN) return view - REVEAL_MARGIN - end
        return 0
      }
      const dx = shift(node.x * zoom + x, node.width * zoom, view.width)
      const dy = shift(node.y * zoom + y, node.height * zoom, view.height)
      if (dx !== 0 || dy !== 0) void setViewport({ x: x + dx, y: y + dy, zoom })
    },
    [getViewport, setViewport],
  )

  const onNodeFocus = useCallback(
    (node: DiagramNode) => {
      setFocused(node.id)
      reveal(node)
    },
    [reveal],
  )

  const moveTo = useCallback(
    (node: DiagramNode | undefined) => {
      if (!node) return
      setFocused(node.id)
      reveal(node)
      setPending(node.id)
    },
    [reveal],
  )

  // Focus the node once it is rendered (it may come into view only with the next frames).
  useEffect(() => {
    if (pending === undefined) return
    let frame = 0
    let tries = 0
    const attempt = () => {
      const element = container.current?.querySelector<HTMLElement>(`[${NODE_FOCUS_ATTRIBUTE}="${CSS.escape(pending)}"]`)
      if (element) {
        element.focus({ preventScroll: true })
        setPending(undefined)
      } else if (tries++ < 30) {
        frame = requestAnimationFrame(attempt)
      } else {
        setPending(undefined)
      }
    }
    attempt()
    return () => cancelAnimationFrame(frame)
  }, [pending, diagram])

  return useMemo(
    () => ({ container, tabStop, onNodeFocus, moveTo }),
    [tabStop, onNodeFocus, moveTo],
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
