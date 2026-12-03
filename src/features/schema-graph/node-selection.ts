import type { Selection } from '@/features/import/selection'
import type { Stand } from '@/model'
import { callTarget } from './flow-nodes'
import type { DiagramNode } from './types'

/** The schema or PCR as Detailauswahl, or the Fehlendes Objekt if the Stand does not contain it. */
function objectSelection(stand: Stand, kind: 'schema' | 'pcr', name: string): Selection {
  const present = kind === 'schema' ? stand.schemas.has(name) : stand.pcrs.has(name)
  return present ? { kind, name } : { kind: 'missing', objectKind: kind, name }
}

/**
 * Detailauswahl for a click on (or Enter at) a diagram node: the root schema, the PCR of a
 * PCR-Knoten (with the calling lines of its parent PCR), the target of a calling line, else
 * the Schemazeile itself.
 */
export function selectionOf(stand: Stand, node: DiagramNode): Selection {
  if (node.kind === 'schema') return { kind: 'schema', name: node.schema ?? '' }
  if (node.kind === 'pcr') {
    const selection = objectSelection(stand, 'pcr', node.pcr ?? '')
    return selection.kind === 'pcr' && node.callers ? { ...selection, callers: node.callers } : selection
  }
  const target = callTarget(node)
  if (target) return objectSelection(stand, target.kind, target.name)
  const line = node.lines[0]
  return { kind: 'schema-line', schema: line?.schema ?? node.schema ?? '', lineNo: line?.lineNo ?? '' }
}
