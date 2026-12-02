/** What is selected in the overview tree (drives the detail column and the centre). */
export type Selection =
  | { readonly kind: 'export'; readonly index: number }
  | { readonly kind: 'schema'; readonly name: string }
  | { readonly kind: 'pcr'; readonly name: string }
  | { readonly kind: 'missing'; readonly objectKind: 'schema' | 'pcr'; readonly name: string }
  /** The diagnoses list in the centre; `index` (into `Stand.diagnoses`) marks one entry. */
  | { readonly kind: 'diagnoses'; readonly index?: number }

export function sameSelection(a: Selection | undefined, b: Selection): boolean {
  return a !== undefined && JSON.stringify(a) === JSON.stringify(b)
}
