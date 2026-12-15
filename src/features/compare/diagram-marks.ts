/**
 * Vergleichsangaben for the Ablaufdiagramm of the Vergleichsstand (PROJ-5, ADR 0005), without React: every schema
 * and PCR is marked against its wirksamen Partner in the Ausgangsstand.
 */
import type { DiagramMarks, NodeChange, SchemaMarks } from '@/features/schema-graph'
import type { ObjectKind } from '@/model'
import { changesBelowOf, type ChangesBelowOptions } from './changes-below'
import { changeOf, hasVisibleChanges, pcrDiffOf, schemaDiffOf, type Comparison } from './compare'

/**
 * Wirksamer Partner: the name of the object in the Ausgangsstand an object of the Vergleichsstand is compared
 * against, or undefined if it has none.
 */
export type PartnerLookup = (kind: ObjectKind, compareName: string) => string | undefined

/** The partner over the name (Zuordnung über Art + Name). */
export const namePartner =
  (comparison: Comparison): PartnerLookup =>
  (kind, name) =>
    (kind === 'schema' ? comparison.base.schemas : comparison.base.pcrs).has(name) ? name : undefined

const ADDED: NodeChange = { change: 'added', textOnly: false }

/**
 * Vergleichsangaben of `comparison` for the diagram: per schema the Änderungsart of each line and the entfernten
 * Zeilen per Lücke, per PCR its Änderungsart (neu, geändert, nur Text). An object without partner is neu as a whole
 * if it is neu in the Vergleich, else (nicht vergleichbar) it is not marked. Results are computed once per object;
 * „Änderungen darunter“ once per call of this function. With „Nur Text ausblenden“ (`options`) Nur-Text-Zeilen
 * and Nur-Text-PCRs stay unmarked.
 */
export function diagramMarksOf(
  comparison: Comparison,
  partnerOf: PartnerLookup = namePartner(comparison),
  options: ChangesBelowOptions = {},
): DiagramMarks {
  const schemas = new Map<string, SchemaMarks | undefined>()
  const pcrs = new Map<string, NodeChange | undefined>()
  const isAdded = (kind: ObjectKind, name: string) => changeOf(comparison, 'compare', kind, name) === 'added'

  const schemaMarks = (name: string): SchemaMarks | undefined => {
    const schema = comparison.compare.schemas.get(name)
    if (!schema) return undefined
    const partner = partnerOf('schema', name)
    const diff = partner === undefined ? undefined : schemaDiffOf(comparison, partner, name)
    if (!diff) {
      if (!isAdded('schema', name)) return undefined
      return { lines: schema.lines.map(() => ADDED), removedBefore: new Array<number>(schema.lines.length + 1).fill(0) }
    }
    const lines: (NodeChange | undefined)[] = new Array<NodeChange | undefined>(schema.lines.length).fill(undefined)
    for (const row of diff.rows) {
      if (row.compareIndex === undefined || (row.change !== 'added' && row.change !== 'changed')) continue
      if (options.hideTextOnly && row.textOnly) continue
      lines[row.compareIndex] = {
        change: row.change,
        textOnly: row.textOnly,
        ...(row.activation && { activation: row.activation }),
      }
    }
    return { baseName: partner, lines, removedBefore: diff.removedBefore }
  }

  const pcrChange = (name: string): NodeChange | undefined => {
    const partner = partnerOf('pcr', name)
    const diff = partner === undefined ? undefined : pcrDiffOf(comparison, partner, name)
    if (!diff) return isAdded('pcr', name) ? ADDED : undefined
    return hasVisibleChanges(diff, options) ? { change: 'changed', textOnly: diff.textOnly } : undefined
  }

  return {
    changesBelow: changesBelowOf(comparison, partnerOf, options),
    schema: (name) => {
      if (!schemas.has(name)) schemas.set(name, schemaMarks(name))
      return schemas.get(name)
    },
    pcr: (name) => {
      if (!pcrs.has(name)) pcrs.set(name, pcrChange(name))
      return pcrs.get(name)
    },
  }
}
