import type { CaseOperation, Diagnosis, Pcr, PcrCase, PcrLine, PcrWageType } from '@/model'

/** A case while it is being collected (mutable, frozen into a PcrCase at the end). */
interface CaseDraft {
  readonly variableKey: string
  readonly results: readonly string[]
  readonly lines: PcrLine[]
  readonly subCases: CaseDraft[]
  withoutParent: boolean
}

/**
 * Entscheidungsbaum of an ESG branch (docs/rpdasc00-format.md, „Entscheidungsbaum einer PCR“):
 * - the lines of a case share wage type and variable key (Folgezeilen included),
 * - the variable key splits at single blanks into results,
 * - the parent case has the variable key without its last result; if it is missing, the
 *   nearest existing ancestor (or the wage type) takes the case, which is then marked
 *   „ohne Elternfall“.
 * Wage types, cases and sub-cases keep the print order. Linear in the number of lines
 * (a variable key has at most 4 results).
 */
export function buildCaseTree(lines: readonly PcrLine[]): PcrWageType[] {
  const wageTypes = new Map<string, Map<string, CaseDraft>>()
  for (const line of lines) {
    let cases = wageTypes.get(line.wageType)
    if (!cases) {
      cases = new Map()
      wageTypes.set(line.wageType, cases)
    }
    const results = splitResults(line.variableKey)
    const key = results.join(' ')
    const draft = cases.get(key)
    if (draft) draft.lines.push(line)
    else cases.set(key, { variableKey: line.variableKey, results, lines: [line], subCases: [], withoutParent: false })
  }

  return [...wageTypes].map(([wageType, cases]) => {
    const top: CaseDraft[] = []
    for (const draft of cases.values()) {
      const parent = nearestAncestor(cases, draft)
      if (parent) parent.subCases.push(draft)
      else top.push(draft)
    }
    return { wageType, cases: top.map(freeze) }
  })
}

/** Results of a variable key: split at single blanks (`1 * * A` → `1`, `*`, `*`, `A`). */
export function splitResults(variableKey: string): string[] {
  return variableKey.split(' ').filter((r) => r !== '')
}

/** The parent case, else the nearest existing ancestor (marking the case „ohne Elternfall“); undefined = the wage type. */
function nearestAncestor(cases: ReadonlyMap<string, CaseDraft>, draft: CaseDraft): CaseDraft | undefined {
  const { results } = draft
  if (results.length === 0) return undefined
  for (let n = results.length - 1; n >= 0; n--) {
    const ancestor = cases.get(results.slice(0, n).join(' '))
    if (ancestor) {
      draft.withoutParent = n < results.length - 1
      return ancestor
    }
  }
  draft.withoutParent = true
  return undefined
}

function freeze(draft: CaseDraft): PcrCase {
  const operations = draft.lines.flatMap((line) =>
    line.operations.map((op): CaseOperation => ({ ...op, source: line.source })),
  )
  const subCases = draft.subCases.map(freeze)
  const decision = subCases.length > 0 ? operations.at(-1) : undefined
  return {
    variableKey: draft.variableKey,
    result: draft.results.at(-1) ?? '',
    operations,
    comments: draft.lines.map((l) => l.comment).filter((c) => c !== ''),
    lines: draft.lines,
    subCases,
    withoutParent: draft.withoutParent,
    ...(decision ? { decision } : {}),
  }
}

/** Diagnoses „Fall ohne Elternfall“ of a PCR (Fundstelle = first line of the case, subject = PCR). */
export function casesWithoutParent(pcr: Pcr): Diagnosis[] {
  const diagnoses: Diagnosis[] = []
  forEachCase(pcr, (c) => {
    if (!c.withoutParent) return
    const first = c.lines[0]
    diagnoses.push({ kind: 'case-without-parent', severity: 'info', sources: [first.source], text: first.raw, subject: pcr.name })
  })
  return diagnoses
}

/** Visits every case of a PCR (all branches and wage types, sub-cases included) in print order, a case before its sub-cases. */
export function forEachCase(pcr: Pcr, visit: (pcrCase: PcrCase) => void): void {
  const walk = (c: PcrCase) => {
    visit(c)
    c.subCases.forEach(walk)
  }
  for (const branch of pcr.branches) for (const wageType of branch.wageTypes) wageType.cases.forEach(walk)
}
