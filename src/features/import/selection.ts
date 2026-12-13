import type { StandSide } from '@/features/compare/compare'
import type { ObjectKind, PcrLine, SourceRef } from '@/model'

/**
 * Detailauswahl: what the overview or the diagram selected (drives the detail column; the overview also the centre).
 * `side`: during a Vergleich, the Stand the object comes from; missing means the shown Stand (the Vergleichsstand).
 */
export type Selection = SelectionTarget & { readonly side?: StandSide }

type SelectionTarget =
  | { readonly kind: 'export'; readonly index: number }
  | { readonly kind: 'schema'; readonly name: string }
  /**
   * `callers`: a PCR-Knoten called by a PCR also shows the lines of the calling PCR that call it.
   * `source`: Fundstelle of a PCR line – the PCR-Ansicht marks the Fall this line belongs to.
   */
  | { readonly kind: 'pcr'; readonly name: string; readonly callers?: readonly PcrLine[]; readonly source?: SourceRef }
  /** Schemazeile: the schema with this line highlighted and scrolled into view. */
  | { readonly kind: 'schema-line'; readonly schema: string; readonly lineNo: string }
  | { readonly kind: 'missing'; readonly objectKind: 'schema' | 'pcr'; readonly name: string }
  /** Lohnart: its Fundstellen (Lohnarten-Detailansicht). */
  | { readonly kind: 'wage-type'; readonly name: string }
  /** Operation (raw text for an unknown one): its PCR lines (Operations-Detailansicht). */
  | { readonly kind: 'operation'; readonly name: string }
  /**
   * Gegenüberstellung (Vergleich): the object `baseName` of the Ausgangsstand against `compareName` of the
   * Vergleichsstand. `gapBefore`: place to scroll to, the Lücke with entfernten Zeilen before this line (index) of
   * the Vergleichsstand, or at the end (`lines.length`).
   */
  | {
      readonly kind: 'comparison'
      readonly objectKind: ObjectKind
      readonly baseName: string
      readonly compareName: string
      readonly gapBefore?: number
    }
  /** The diagnoses list in the centre; `index` (into `Stand.diagnoses`) marks one entry. */
  | { readonly kind: 'diagnoses'; readonly index?: number }

export function sameSelection(a: Selection | undefined, b: Selection): boolean {
  if (a === undefined || a.kind !== b.kind || (a.side ?? 'compare') !== (b.side ?? 'compare')) return false
  switch (b.kind) {
    case 'export':
      return a.kind === 'export' && a.index === b.index
    case 'schema':
    case 'pcr':
      return (a.kind === 'schema' || a.kind === 'pcr') && a.name === b.name
    case 'schema-line':
      return a.kind === 'schema-line' && a.schema === b.schema && a.lineNo === b.lineNo
    case 'missing':
      return a.kind === 'missing' && a.objectKind === b.objectKind && a.name === b.name
    case 'wage-type':
      return a.kind === 'wage-type' && a.name === b.name
    case 'operation':
      return a.kind === 'operation' && a.name === b.name
    case 'diagnoses':
      return a.kind === 'diagnoses' && a.index === b.index
    case 'comparison':
      return (
        a.kind === 'comparison' &&
        a.objectKind === b.objectKind &&
        a.baseName === b.baseName &&
        a.compareName === b.compareName &&
        a.gapBefore === b.gapBefore
      )
  }
}

/**
 * The Detailauswahl after „Tauschen“: the same object from its (now other) Stand; a Gegenüberstellung with swapped
 * sides.
 */
export function swapSides(selection: Selection): Selection {
  if (selection.kind === 'comparison') {
    return { ...selection, baseName: selection.compareName, compareName: selection.baseName, gapBefore: undefined }
  }
  const { side, ...rest } = selection
  return (side ?? 'compare') === 'compare' ? { ...rest, side: 'base' } : rest
}
