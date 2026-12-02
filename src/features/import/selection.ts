/** What is selected in the overview tree (drives the detail column and the centre). */
export type Selection =
  | { readonly kind: 'export'; readonly index: number }
  | { readonly kind: 'schema'; readonly name: string }
  | { readonly kind: 'pcr'; readonly name: string }
  | { readonly kind: 'missing'; readonly objectKind: 'schema' | 'pcr'; readonly name: string }
  /** The diagnoses list in the centre; `index` (into `Stand.diagnoses`) marks one entry. */
  | { readonly kind: 'diagnoses'; readonly index?: number }

export function sameSelection(a: Selection | undefined, b: Selection): boolean {
  if (a === undefined || a.kind !== b.kind) return false
  switch (b.kind) {
    case 'export':
      return a.kind === 'export' && a.index === b.index
    case 'schema':
    case 'pcr':
      return (a.kind === 'schema' || a.kind === 'pcr') && a.name === b.name
    case 'missing':
      return a.kind === 'missing' && a.objectKind === b.objectKind && a.name === b.name
    case 'diagnoses':
      return a.kind === 'diagnoses' && a.index === b.index
  }
}
