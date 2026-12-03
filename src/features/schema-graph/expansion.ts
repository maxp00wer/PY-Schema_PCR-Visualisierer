import { parentNode } from './navigation'
import type { Diagram, DiagramNode, DiagramRoot, ExpansionState } from './types'

/** The empty Klappzustand: a diagram starts completely collapsed. */
export const NOTHING_EXPANDED: ExpansionState = new Set()

/** Klappzustand with the occurrence `key` (see `DiagramNode.expansionKey`) expanded if it was collapsed and vice versa. */
export function toggleExpansion(state: ExpansionState, key: string): ExpansionState {
  const next = new Set(state)
  if (!next.delete(key)) next.add(key)
  return next
}

/** Key of a Diagrammwurzel, under which its Klappzustand is kept for the session. */
export const rootKey = (root: DiagramRoot) => `${root.kind}:${root.name}`

/**
 * „eine Ebene tiefer aufklappen“: the Klappzustand with every expandable node directly in the
 * Aufgeklappte Gruppe of `id` expanded (not deeper; missing and recursive calls have nothing to
 * expand). Nothing changes at a collapsed node.
 */
export function expandOneLevel(diagram: Diagram, state: ExpansionState, id: string): ExpansionState {
  const children = diagram.nodes.filter((n) => n.expansionKey !== undefined && parentNode(diagram, n.id)?.id === id)
  if (children.length === 0) return state
  return new Set([...state, ...children.map((n) => n.expansionKey!)])
}

/**
 * „alles darunter zuklappen“: the Klappzustand without any occurrence below `node` (also those
 * hidden in collapsed groups); the node itself stays as it is. At the root everything collapses.
 */
export function collapseAllBelow(state: ExpansionState, node: DiagramNode): ExpansionState {
  // The root of a PCR-Aufrufbaum is always open: everything lies below it.
  const own = node.kind === 'pcr' && node.path.length === 0 ? '' : node.expansionKey
  if (own === undefined) return state
  // Below a line with several PCR calls (key ends with an empty target name) the keys go on with the target's name.
  const prefix = own === '' || own.endsWith(':') ? own : `${own}/`
  return new Set([...state].filter((key) => key === own || !key.startsWith(prefix)))
}
