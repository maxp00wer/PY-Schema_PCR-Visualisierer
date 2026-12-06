import { ALL_WAGE_TYPES, type Stand } from '@/model'
import { forEachCase } from '@/parser'
import { topN } from './count'
import { summarize, type MedianMax } from './stats'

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
  const linesPerPcr = summarize(pcrs.map((p) => p.lines.length))
  const wageTypesPerBranch = summarize(
    pcrs.flatMap((p) => p.branches.map((b) => new Set(b.wageTypes.map((w) => w.wageType)).size)),
  )
  const caseOperations: number[] = []
  for (const pcr of pcrs) forEachCase(pcr, (c) => caseOperations.push(c.operations.length))
  const operationsPerCase = summarize(caseOperations)
  const onlyAll = pcrs.filter((p) => p.lines.every((l) => l.wageType === ALL_WAGE_TYPES))
  return {
    linesPerPcr: linesPerPcr && {
      min: linesPerPcr.min,
      median: linesPerPcr.median,
      p90: linesPerPcr.percentile(90),
      max: linesPerPcr.max,
    },
    largestPcrs: topN(
      pcrs.map((p) => [p.name, p.lines.length] as const),
      TOP_LARGEST,
    ).map(({ name, count }) => ({ name, lines: count, branches: stand.pcrs.get(name)!.branches.length })),
    wageTypesPerBranch: wageTypesPerBranch && { median: wageTypesPerBranch.median, max: wageTypesPerBranch.max },
    onlyAllWageTypes: {
      pcrs: onlyAll.length,
      onlyAllEsg: onlyAll.filter((p) => p.branches.every((b) => b.esg === '*')).length,
    },
    lines: {
      followUp: lines.filter((l) => l.seqNo !== '').length,
      withComment: lines.filter((l) => l.comment !== '').length,
      withoutOperation: lines.filter((l) => l.operations.length === 0).length,
    },
    operationsPerCase: operationsPerCase && {
      median: operationsPerCase.median,
      p99: operationsPerCase.percentile(99),
      max: operationsPerCase.max,
    },
  }
}
