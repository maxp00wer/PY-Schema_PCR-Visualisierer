import type { Stand } from '@/model'
import { buildFlow } from './flow'
import { layoutFlow } from './layout'
import type { Diagram, DiagramRoot, ExpansionState } from './types'

const NOTHING_EXPANDED: ExpansionState = new Set()

/**
 * Diagramm-Modell (pure TypeScript, no React/DOM): Stand + Diagrammwurzel +
 * Klappzustand → angeordnetes Diagramm. Reads only the Stand (ADR 0001) and
 * lays it out itself (ADR 0003): equal input gives equal positions.
 * An unknown root gives an empty diagram.
 */
export function buildDiagram(stand: Stand, root: DiagramRoot, expanded: ExpansionState = NOTHING_EXPANDED): Diagram {
  return { root, ...layoutFlow(buildFlow(stand, root, expanded)) }
}
