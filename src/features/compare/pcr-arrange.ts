/**
 * The vereinigte Baum of a PCR-Gegenüberstellung as shown, with the rules of the PCR-Ansicht (`arrangePcr`): the ESG
 * level is hidden for a single branch with ESG `*`, a branch's wage-type level when it only has `****`; `****` next to
 * concrete wage types goes last („alle übrigen“), the Ergebnis `*` („sonst“) last among its siblings.
 */
import { ALL_WAGE_TYPES } from '@/model'
import { ALL_ESG, OTHERWISE, childPath } from '@/features/pcr-view/arrange'
import type { BranchDiff, CaseDiff, PcrDiff, WageTypeDiff } from './pcr-diff'

export interface ArrangedWageTypeDiff {
  readonly diff: WageTypeDiff
  readonly wageType: string
  /** `****` next to concrete wage types: shown last with „alle übrigen“. */
  readonly others: boolean
  readonly path: string
}

export interface ArrangedBranchDiff {
  readonly diff: BranchDiff
  readonly esg: string
  /** `false`: the branch only has wage type `****` – no wage-type headers. */
  readonly wageTypeLevel: boolean
  readonly wageTypes: readonly ArrangedWageTypeDiff[]
  readonly path: string
}

export interface ArrangedPcrDiff {
  /** `false`: exactly one branch with ESG `*` – no ESG headers. */
  readonly esgLevel: boolean
  readonly branches: readonly ArrangedBranchDiff[]
}

/** Stable partition: everything not matching `last` in its order, then the matching ones. */
const lastly = <T,>(items: readonly T[], last: (item: T) => boolean): T[] => [
  ...items.filter((item) => !last(item)),
  ...items.filter(last),
]

/** Unterfälle of a Fall as shown: vereinigte order, „sonst“ (`*`) last. */
export const orderedSubCaseDiffs = (c: CaseDiff): readonly CaseDiff[] => lastly(c.subCases, (sub) => sub.result === OTHERWISE)

/** Path of a Fall below `parent` (its Variablenargument is unique within the Lohnart). */
export const caseDiffPath = (parent: string, c: CaseDiff) => childPath(parent, `v:${c.variableKey}`)

/** Path of the cases of a wage type: below its header, or – with the level hidden – below the branch (resp. top). */
export function casesParent(arranged: ArrangedPcrDiff, branch: ArrangedBranchDiff, wt: ArrangedWageTypeDiff): string {
  if (branch.wageTypeLevel) return wt.path
  return arranged.esgLevel ? branch.path : ''
}

export function arrangePcrDiff(diff: PcrDiff): ArrangedPcrDiff {
  const esgLevel = !(diff.branches.length === 1 && diff.branches[0]?.esg === ALL_ESG)
  const branches = diff.branches.map((branch): ArrangedBranchDiff => {
    const path = esgLevel ? childPath('', `esg:${branch.esg}`) : ''
    const wageTypeLevel = !(branch.wageTypes.length === 1 && branch.wageTypes[0]?.wageType === ALL_WAGE_TYPES)
    return {
      diff: branch,
      esg: branch.esg,
      wageTypeLevel,
      path,
      wageTypes: lastly(branch.wageTypes, (wt) => wt.wageType === ALL_WAGE_TYPES).map((wt) => ({
        diff: wt,
        wageType: wt.wageType,
        others: wageTypeLevel && wt.wageType === ALL_WAGE_TYPES,
        path: childPath(path, `la:${wt.wageType}`),
      })),
    }
  })
  return { esgLevel, branches }
}

/** Whether the Fall or one below it differs. */
const differs = (c: CaseDiff): boolean => c.change !== 'unchanged' || c.subCases.some(differs)

/**
 * Paths of the entries (with children) that start zugeklappt: unveränderte entries without differences below.
 * Geänderte, neue and entfernte entries and their ancestors start aufgeklappt, and below a Fall with „Entscheidung
 * geändert“ also the equal Unterfälle.
 */
export function collapsedAtStart(arranged: ArrangedPcrDiff): ReadonlySet<string> {
  const collapsed = new Set<string>()
  const walk = (cases: readonly CaseDiff[], parent: string, belowDecision: boolean) => {
    for (const c of cases) {
      const path = caseDiffPath(parent, c)
      if (c.subCases.length === 0) continue
      if (!belowDecision && !differs(c)) collapsed.add(path)
      walk(orderedSubCaseDiffs(c), path, belowDecision || c.decisionChanged)
    }
  }
  for (const branch of arranged.branches) {
    if (arranged.esgLevel && branch.diff.change === 'unchanged') collapsed.add(branch.path)
    for (const wt of branch.wageTypes) {
      if (branch.wageTypeLevel && wt.diff.change === 'unchanged') collapsed.add(wt.path)
      walk(wt.diff.cases, casesParent(arranged, branch, wt), false)
    }
  }
  return collapsed
}
