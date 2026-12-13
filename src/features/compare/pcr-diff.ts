/**
 * Gegenüberstellung einer PCR (PROJ-5, ADR 0005): the Entscheidungsbäume of both Stände as one vereinigter Baum of
 * ESG-Zweig → Lohnart → Fälle, without React.
 *
 * A Fall is identified by ESG + Lohnart + Variablenargument. Order: that of the Vergleichsstand, entfernte entries
 * stand behind their predecessor of the Ausgangsstand. A Fall is geändert if its Operationsfolge differs (operations
 * as raw fields, so with operand and also unknown ones) or a Zeilentyp of its lines; the split into Folgezeilen does
 * not count. Only other comments: „nur Text“. Another Entscheidungsoperation: „Entscheidung geändert“.
 */
import type { CaseOperation, Pcr, PcrBranch, PcrCase, PcrWageType } from '@/model'
import type { DiffCounts, LineChange } from './schema-diff'

/** One Fall of the vereinigten Baum. */
export interface CaseDiff {
  readonly variableKey: string
  /** Ergebnis (last result of the Variablenargument). */
  readonly result: string
  /** Fall ohne Elternfall (on the side shown: the Vergleichsstand if there). */
  readonly withoutParent: boolean
  readonly change: LineChange
  /** Geändert, but only comments differ. */
  readonly textOnly: boolean
  /** Geändert, and the Entscheidungsoperation differs. */
  readonly decisionChanged: boolean
  /** Geändert, and the Zeilentypen of its lines differ. */
  readonly lineTypeChanged: boolean
  /** The Fall in the Ausgangsstand (not for neu). */
  readonly base?: PcrCase
  /** The Fall in the Vergleichsstand (not for entfernt). */
  readonly compare?: PcrCase
  /** Positions of the abweichenden Operationen in the Operationsfolge of each side (geändert only). */
  readonly changedOperations: { readonly base: readonly number[]; readonly compare: readonly number[] }
  /** Unterfälle, vereinigt. */
  readonly subCases: readonly CaseDiff[]
}

/** Änderungsart of an ESG-Zweig or a Lohnart: neu/entfernt as a whole, geändert if a Fall below differs. */
export interface WageTypeDiff {
  readonly wageType: string
  readonly change: LineChange
  readonly cases: readonly CaseDiff[]
}

export interface BranchDiff {
  readonly esg: string
  readonly change: LineChange
  readonly wageTypes: readonly WageTypeDiff[]
}

export interface PcrDiff {
  readonly branches: readonly BranchDiff[]
  /** Zahlen of geänderten, neuen and entfernten Fällen (also those of whole neuen/entfernten Zweige and Lohnarten). */
  readonly counts: DiffCounts
  /** „nur Text“: there are differences, and all of them are geänderte Fälle with only comments differing. */
  readonly textOnly: boolean
  /** At least one Fall has „Entscheidung geändert“. */
  readonly decisionChanged: boolean
}

/** A pair of entries with the same key: the vereinigte list. */
interface Paired<T> {
  readonly base?: T
  readonly compare?: T
}

/** Vereinigt two lists by key: order of `compare`, entries only in `base` behind their predecessor in `base`. */
function unite<T>(base: readonly T[], compare: readonly T[], key: (item: T) => string): Paired<T>[] {
  const result: Paired<T>[] = compare.map((item) => ({ compare: item }))
  const indexOf = (k: string) => result.findIndex((pair) => key((pair.compare ?? pair.base)!) === k)
  base.forEach((item, index) => {
    const at = indexOf(key(item))
    if (at >= 0) {
      result[at] = { base: item, compare: result[at]!.compare }
      return
    }
    const behind = index === 0 ? 0 : indexOf(key(base[index - 1]!)) + 1
    result.splice(behind, 0, { base: item })
  })
  return result
}

/** Positions not in the longest common subsequence of two sequences of raw fields, per side. */
function differing(base: readonly string[], compare: readonly string[]): { base: number[]; compare: number[] } {
  const n = base.length
  const m = compare.length
  const table = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      table[i]![j] = base[i] === compare[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!)
  const result = { base: [] as number[], compare: [] as number[] }
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && base[i] === compare[j]) {
      i++
      j++
    } else if (j >= m || (i < n && table[i + 1]![j]! >= table[i]![j + 1]!)) result.base.push(i++)
    else result.compare.push(j++)
  }
  return result
}

const raws = (operations: readonly CaseOperation[]) => operations.map((o) => o.raw)
/**
 * Zeilentypen of a Fall, independent of the split into Folgezeilen: the Zeilentyp of the line of each operation, in
 * order, and of each line without operations.
 */
export const caseLineTypes = (pcrCase: PcrCase): string =>
  JSON.stringify(
    pcrCase.lines.flatMap((l) => (l.operations.length === 0 ? [l.lineType] : l.operations.map(() => l.lineType))),
  )
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

const NONE = { base: [], compare: [] } as const

/** A Fall on one side only, with all its Unterfälle. */
function oneSided(pcrCase: PcrCase, change: 'added' | 'removed'): CaseDiff {
  return {
    variableKey: pcrCase.variableKey,
    result: pcrCase.result,
    withoutParent: pcrCase.withoutParent,
    change,
    textOnly: false,
    decisionChanged: false,
    lineTypeChanged: false,
    ...(change === 'added' ? { compare: pcrCase } : { base: pcrCase }),
    changedOperations: NONE,
    subCases: pcrCase.subCases.map((sub) => oneSided(sub, change)),
  }
}

function compareCases(base: readonly PcrCase[], compare: readonly PcrCase[]): CaseDiff[] {
  return unite(base, compare, (c) => c.variableKey).map(({ base: b, compare: c }) => {
    if (!b) return oneSided(c!, 'added')
    if (!c) return oneSided(b, 'removed')
    const changedOperations = differing(raws(b.operations), raws(c.operations))
    const operationsChanged = changedOperations.base.length + changedOperations.compare.length > 0
    const lineTypeChanged = caseLineTypes(b) !== caseLineTypes(c)
    const commentsChanged = !sameList(b.comments, c.comments)
    const changed = operationsChanged || lineTypeChanged || commentsChanged
    return {
      variableKey: c.variableKey,
      result: c.result,
      withoutParent: c.withoutParent,
      change: changed ? 'changed' : 'unchanged',
      textOnly: changed && !operationsChanged && !lineTypeChanged,
      decisionChanged: operationsChanged && (b.decision?.raw ?? '') !== (c.decision?.raw ?? ''),
      lineTypeChanged,
      base: b,
      compare: c,
      changedOperations: operationsChanged ? changedOperations : NONE,
      subCases: compareCases(b.subCases, c.subCases),
    }
  })
}

/** Änderungsart of a Zweig or Lohnart present on both sides: geändert if anything below differs. */
const changeBelow = (cases: readonly CaseDiff[]): LineChange =>
  cases.some((c) => c.change !== 'unchanged' || changeBelow(c.subCases) !== 'unchanged') ? 'changed' : 'unchanged'

function compareWageTypes(base: readonly PcrWageType[], compare: readonly PcrWageType[]): WageTypeDiff[] {
  return unite(base, compare, (wt) => wt.wageType).map(({ base: b, compare: c }) => {
    if (!b) return { wageType: c!.wageType, change: 'added', cases: c!.cases.map((x) => oneSided(x, 'added')) }
    if (!c) return { wageType: b.wageType, change: 'removed', cases: b.cases.map((x) => oneSided(x, 'removed')) }
    const cases = compareCases(b.cases, c.cases)
    return { wageType: c.wageType, change: changeBelow(cases), cases }
  })
}

function compareBranches(base: readonly PcrBranch[], compare: readonly PcrBranch[]): BranchDiff[] {
  return unite(base, compare, (branch) => branch.esg).map(({ base: b, compare: c }) => {
    if (!b || !c) {
      const side = (b ?? c)!
      const change = b ? 'removed' : 'added'
      return {
        esg: side.esg,
        change,
        wageTypes: side.wageTypes.map((wt) => ({
          wageType: wt.wageType,
          change,
          cases: wt.cases.map((x) => oneSided(x, change)),
        })),
      }
    }
    const wageTypes = compareWageTypes(b.wageTypes, c.wageTypes)
    return { esg: c.esg, change: wageTypes.some((wt) => wt.change !== 'unchanged') ? 'changed' : 'unchanged', wageTypes }
  })
}

/** Every Fall of the vereinigten Baum, depth first. */
export function* allCases(cases: readonly CaseDiff[]): Generator<CaseDiff> {
  for (const c of cases) {
    yield c
    yield* allCases(c.subCases)
  }
}

/** Gegenüberstellung of a PCR of the Ausgangsstand with one of the Vergleichsstand. */
export function comparePcrs(base: Pcr, compare: Pcr): PcrDiff {
  const branches = compareBranches(base.branches, compare.branches)
  const counts = { changed: 0, added: 0, removed: 0 }
  let textOnly = true
  let decisionChanged = false
  for (const c of allCases(branches.flatMap((b) => b.wageTypes.flatMap((wt) => wt.cases)))) {
    if (c.change === 'unchanged') continue
    counts[c.change]++
    if (c.change !== 'changed' || !c.textOnly) textOnly = false
    if (c.decisionChanged) decisionChanged = true
  }
  const differences = counts.changed + counts.added + counts.removed
  return { branches, counts, textOnly: differences > 0 && textOnly, decisionChanged }
}
