import type { DiagramRoot, ExpansionState } from './types'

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
