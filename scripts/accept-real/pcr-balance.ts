import { ALL_WAGE_TYPES, type Stand } from '@/model'
import { forEachCase } from '@/parser'
import { topN } from './count'
import { median, percentile } from './stats'

/**
 * Strukturbilanz, part PCR-Innenstruktur (#59): pure numbers over a Stand for `npm run accept:real`.
 * Reads only the Stand (ADR 0001), parses nothing itself. Every PCR counts once with its
 * authoritative lines (`Pcr.lines`), also when it is printed several times or in several exports.
 */
export interface PcrBalance {
  /** Zeilen je PCR; undefined without PCRs. */
  readonly linesPerPcr: LinesPerPcr | undefined
  /** The 5 largest PCRs: most lines first, then by name. */
  readonly largestPcrs: readonly LargePcr[]
  /** Distinct Lohnarten je ESG-Zweig; undefined without branches. */
  readonly wageTypesPerBranch: MedianMax | undefined
  readonly onlyAllWageTypes: OnlyAllWageTypes
  readonly lines: PcrLineCounts
  /** Operationen je Fall (Operationsfolge, Folgezeilen included); undefined without Fälle. */
  readonly operationsPerCase: OperationsPerCase | undefined
}

/** Median as in the Schemastruktur (mean of the two middle values), p90 nach Nearest-Rank. */
export interface LinesPerPcr {
  readonly min: number
  readonly median: number
  readonly p90: number
  readonly max: number
}

export interface LargePcr {
  readonly name: string
  readonly lines: number
  /** ESG-Zweige. */
  readonly branches: number
}

export interface MedianMax {
  readonly median: number
  readonly max: number
}

/** p99 nach Nearest-Rank. */
export interface OperationsPerCase extends MedianMax {
  readonly p99: number
}

export interface OnlyAllWageTypes {
  /** PCRs whose lines all have the Lohnart `****`. */
  readonly pcrs: number
  /** Of those, the PCRs that also have only the ESG `*`. */
  readonly onlyAllEsg: number
}

export interface PcrLineCounts {
  /** Folgezeilen: PCR-Zeilen with a Folgenummer. */
  readonly followUp: number
  readonly withComment: number
  readonly withoutOperation: number
}

const TOP_LARGEST = 5

export function pcrBalance(stand: Stand): PcrBalance {
  const pcrs = [...stand.pcrs.values()]
  const lines = pcrs.flatMap((p) => p.lines)
  const linesPerPcr = pcrs.map((p) => p.lines.length)
  const wageTypesPerBranch = pcrs.flatMap((p) => p.branches.map((b) => new Set(b.wageTypes.map((w) => w.wageType)).size))
  const operationsPerCase: number[] = []
  for (const pcr of pcrs) forEachCase(pcr, (c) => operationsPerCase.push(c.operations.length))
  const onlyAll = pcrs.filter((p) => p.lines.every((l) => l.wageType === ALL_WAGE_TYPES))
  return {
    linesPerPcr:
      linesPerPcr.length === 0
        ? undefined
        : { min: min(linesPerPcr), median: median(linesPerPcr)!, p90: percentile(linesPerPcr, 90)!, max: max(linesPerPcr) },
    largestPcrs: topN(
      pcrs.map((p) => [p.name, p.lines.length] as const),
      TOP_LARGEST,
    ).map(({ name, count }) => ({ name, lines: count, branches: stand.pcrs.get(name)!.branches.length })),
    wageTypesPerBranch:
      wageTypesPerBranch.length === 0 ? undefined : { median: median(wageTypesPerBranch)!, max: max(wageTypesPerBranch) },
    onlyAllWageTypes: {
      pcrs: onlyAll.length,
      onlyAllEsg: onlyAll.filter((p) => p.branches.every((b) => b.esg === '*')).length,
    },
    lines: {
      followUp: lines.filter((l) => l.seqNo !== '').length,
      withComment: lines.filter((l) => l.comment !== '').length,
      withoutOperation: lines.filter((l) => l.operations.length === 0).length,
    },
    operationsPerCase:
      operationsPerCase.length === 0
        ? undefined
        : { median: median(operationsPerCase)!, p99: percentile(operationsPerCase, 99)!, max: max(operationsPerCase) },
  }
}

// reduce instead of Math.min(...values): a D000 has over 100.000 Fälle, too many arguments for a call.
const min = (values: readonly number[]) => values.reduce((a, b) => Math.min(a, b))
const max = (values: readonly number[]) => values.reduce((a, b) => Math.max(a, b))
