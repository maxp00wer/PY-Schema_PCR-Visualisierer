import { createContext, useContext, type KeyboardEvent } from 'react'
import type { DiagramNode } from './types'

/** What the nodes of a diagram can ask the view to do. */
export interface DiagramActions {
  /** Expands or collapses the occurrence with this key (`DiagramNode.expansionKey`). */
  readonly toggle: (key: string) => void
  /** „eine Ebene tiefer aufklappen“ at this node. */
  readonly expandLevel: (node: DiagramNode) => void
  /** „alles darunter zuklappen“ at this node. */
  readonly collapseBelow: (node: DiagramNode) => void
  /** Id of the node Tab leads into the diagram to (roving tab stop). */
  readonly tabStop?: string
  /** Id of the node of the Markierte Schemazeile (highlighted with a marker). */
  readonly marked?: string
  /** Tastaturbedienung of a focused node (↑ ↓ ← → Enter). */
  readonly onNodeKeyDown: (node: DiagramNode, event: KeyboardEvent<HTMLElement>) => void
  /** A node got the focus (by keyboard or click): it becomes the tab stop and is scrolled into view. */
  readonly onNodeFocus: (node: DiagramNode) => void
}

export const DiagramActionsContext = createContext<DiagramActions>({
  toggle: () => {},
  expandLevel: () => {},
  collapseBelow: () => {},
  onNodeKeyDown: () => {},
  onNodeFocus: () => {},
})

export const useDiagramActions = () => useContext(DiagramActionsContext)

/** Attribute that marks the focusable element of a node (value: the node id). */
export const NODE_FOCUS_ATTRIBUTE = 'data-diagram-node'

/** Props that make a node's element focusable as part of the diagram's tree-like keyboard navigation. */
export function useNodeFocus(node: DiagramNode) {
  const { tabStop, onNodeKeyDown, onNodeFocus } = useDiagramActions()
  return {
    tabIndex: node.id === tabStop ? 0 : -1,
    [NODE_FOCUS_ATTRIBUTE]: node.id,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      // Keys on the buttons inside a node (Aufklapp-Pfeil, actions) are theirs.
      if (event.target === event.currentTarget) onNodeKeyDown(node, event)
    },
    onFocus: (event: { target: EventTarget; currentTarget: EventTarget }) => {
      if (event.target === event.currentTarget) onNodeFocus(node)
    },
  }
}

/** Focus ring in the primary colour (`--ring`) for keyboard focus. */
export const NODE_FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1'
