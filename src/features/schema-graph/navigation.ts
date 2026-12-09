import { callPathKey } from './flow'
import type { Diagram, DiagramNode } from './types'

/**
 * Tastaturreihenfolge of a diagram: the visible nodes in flow order (top to bottom,
 * into expanded groups, Ja- before Nein-Pfad), as a tree view walks them.
 */

const indexOf = (diagram: Diagram, id: string) => diagram.nodes.findIndex((n) => n.id === id)

/** The next visible node in flow order, or none at the end (or for an unknown id). */
export function nextNode(diagram: Diagram, id: string): DiagramNode | undefined {
  const at = indexOf(diagram, id)
  return at < 0 ? undefined : diagram.nodes[at + 1]
}

/** The previous visible node in flow order, or none at the start (or for an unknown id). */
export function previousNode(diagram: Diagram, id: string): DiagramNode | undefined {
  const at = indexOf(diagram, id)
  return at <= 0 ? undefined : diagram.nodes[at - 1]
}

/**
 * Key of the occurrence whose Aufgeklappte Gruppe `node` belongs to ('' = the root's own items).
 * Schema lines share the Aufrufpfad of their group; a PCR node's path ends with the step to
 * itself, and the PCRs of a line with several PCR calls hang at that line (empty target name).
 */
function groupKey(node: DiagramNode): string {
  if (node.kind !== 'pcr') return callPathKey(node.path)
  const last = node.path.at(-1)
  if (!last) return ''
  const before = node.path.slice(0, -1)
  if (last.from.kind === 'schema-line') return callPathKey([...before, { from: last.from, to: { kind: 'pcr', name: '' } }])
  return callPathKey(before)
}

/**
 * The aufrufender Knoten: the node whose Aufgeklappte Gruppe `id` belongs to (the root of a
 * PCR-Aufrufbaum for the PCRs it calls). None for the root and for the lines of a root schema.
 */
export function parentNode(diagram: Diagram, id: string): DiagramNode | undefined {
  const node = diagram.nodes.find((n) => n.id === id)
  if (!node || node.path.length === 0) return undefined
  const key = groupKey(node)
  if (key === '') return diagram.root.kind === 'pcr' ? diagram.nodes[0] : undefined
  return diagram.nodes.find((n) => n.expansionKey === key)
}

/** The first node of the Aufgeklappte Gruppe of `id`, or none if it is collapsed or has nothing below it. */
export function firstChildNode(diagram: Diagram, id: string): DiagramNode | undefined {
  const next = nextNode(diagram, id)
  return next && parentNode(diagram, next.id)?.id === id ? next : undefined
}

/**
 * The node showing line `lineNo` of the root schema (Markierte Schemazeile), or none in a PCR-Aufrufbaum or for an
 * unknown line. Lines of the root schema are always visible, so nothing has to be expanded.
 */
export function rootLineNode(diagram: Diagram, lineNo: string): DiagramNode | undefined {
  if (diagram.root.kind !== 'schema') return undefined
  return diagram.nodes.find(
    (n) => n.path.length === 0 && n.kind !== 'schema' && n.lines.some((line) => line.lineNo === lineNo),
  )
}
