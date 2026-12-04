import type { Pcr, PcrCase } from '@/model'

/**
 * Ordering and hiding rules of the PCR-Ansicht (the model keeps print order, ADR 0001):
 * the ESG level is hidden for a single branch with ESG `*`, a branch's wage-type level when it only has `****`;
 * `****` next to concrete wage types goes last („alle übrigen“), the Ergebnis `*` („sonst“) last among its siblings.
 */
export interface ArrangedPcr {
  /** `false`: the PCR has exactly one branch with ESG `*` – no ESG headers, Kopfhinweis „gilt für alle ESG“. */
  readonly esgLevel: boolean
  readonly branches: readonly ArrangedBranch[]
}

export interface ArrangedBranch {
  readonly esg: string
  /** `false`: the branch only has wage type `****` – no wage-type headers, hint „für alle Lohnarten“. */
  readonly wageTypeLevel: boolean
  readonly wageTypes: readonly ArrangedWageType[]
}

export interface ArrangedWageType {
  readonly wageType: string
  /** `****` next to concrete wage types: shown last with „alle übrigen“. */
  readonly others: boolean
  readonly cases: readonly PcrCase[]
}

export const ALL_ESG = '*'
export const ALL_WAGE_TYPES = '****'
export const OTHERWISE = '*'

/** Stable partition: everything not matching `last` in its order, then the matching ones. */
function lastly<T>(items: readonly T[], last: (item: T) => boolean): readonly T[] {
  return [...items.filter((item) => !last(item)), ...items.filter(last)]
}

export function arrangePcr(pcr: Pcr): ArrangedPcr {
  const esgLevel = !(pcr.branches.length === 1 && pcr.branches[0]?.esg === ALL_ESG)
  const branches = pcr.branches.map((branch): ArrangedBranch => {
    const wageTypeLevel = !(branch.wageTypes.length === 1 && branch.wageTypes[0]?.wageType === ALL_WAGE_TYPES)
    const ordered = lastly(branch.wageTypes, (wt) => wt.wageType === ALL_WAGE_TYPES)
    return {
      esg: branch.esg,
      wageTypeLevel,
      wageTypes: ordered.map((wt) => ({
        wageType: wt.wageType,
        others: wageTypeLevel && wt.wageType === ALL_WAGE_TYPES,
        cases: wt.cases,
      })),
    }
  })
  return { esgLevel, branches }
}

/** Stable React key of a case: the line number of its first line. */
export const caseKey = (pcrCase: PcrCase): string | number => pcrCase.lines[0]?.source.line ?? pcrCase.variableKey

/** Unterfälle of a case as shown: print order, „sonst“ (`*`) last. */
export function orderedSubCases(pcrCase: PcrCase): readonly PcrCase[] {
  return lastly(pcrCase.subCases, (sub) => !sub.withoutParent && sub.result === OTHERWISE)
}

/** Path of a child entry of the PCR-Ansicht below `parent` (unique within one view; `''` = top level). */
export const childPath = (parent: string, key: string | number) => `${parent}/${key}`
