import type { Stand } from '@/model'
import { buildFlow } from './flow'
import { layoutFlow } from './layout'
import { NOTHING_EXPANDED } from './expansion'
import type { Diagram, DiagramMarks, DiagramRoot, ExpansionState } from './types'

/**
 * Diagramm-Modell (pure TypeScript, no React/DOM): Stand + Diagrammwurzel +
 * Klappzustand → angeordnetes Diagramm. Reads only the Stand (ADR 0001) and
 * lays it out itself (ADR 0003): equal input gives equal positions.
 * An unknown root gives an empty diagram. With `marks` (Vergleich) nodes carry their Änderungsart and Lücken with
 * entfernten Zeilen get a `removed` node.
 */
export function buildDiagram(
  stand: Stand,
  root: DiagramRoot,
  expanded: ExpansionState = NOTHING_EXPANDED,
  marks?: DiagramMarks,
): Diagram {
  return { root, ...layoutFlow(buildFlow(stand, root, expanded, marks)) }
}
