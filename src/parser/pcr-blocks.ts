import type { Diagnosis, Pcr, PcrBranch, PcrLine } from '@/model'
import { conflictDiagnosis } from './conflict'
import { OPS_START } from './pcr-line'
import { buildCaseTree, casesWithoutParent } from './pcr-tree'

/** What was printed between two lines of a PCR block: nothing, a dashed separator or a page break (header). */
export type BlockBoundary = 'none' | 'separator' | 'page-break'

/** A PCR line of a printed block, with what was printed before it (since the previous PCR line). */
export interface PrintedPcrLine {
  readonly line: PcrLine
  readonly after: BlockBoundary
}

/**
 * Collects the printed PCR blocks per PCR name. RPDASC00 prints every ESG of a
 * PCR as its own block (separated by dashed lines) and prints the whole PCR
 * again at every call. A block is a run of PCR lines with the same name,
 * interrupted only by blank, separator or header lines; it is split into prints
 * (see {@link splitPrints}). The ESG branches of all prints are merged with
 * {@link mergePcr}: a new ESG adds a branch, an identical ESG only an
 * occurrence, a differing ESG a conflict. The Entscheidungsbaum of each branch
 * is built afterwards, once per branch of the merged PCR.
 */
export function groupPcrs(blocks: readonly (readonly PrintedPcrLine[])[]): {
  pcrs: Pcr[]
  diagnoses: Diagnosis[]
} {
  const byName = new Map<string, Pcr>()
  const conflicts: Diagnosis[] = []
  for (const print of blocks.flatMap(splitPrints)) {
    const next = toPcr(print)
    const merged = mergePcr(byName.get(next.name), next)
    byName.set(next.name, merged.pcr)
    conflicts.push(...merged.conflicts)
  }

  // Entscheidungsbaum once per branch of the merged PCR, not per print (CODING_STANDARDS.md).
  const pcrs = [...byName.values()].map(withCaseTrees)
  return { pcrs, diagnoses: [...pcrs.flatMap(unknownOperations), ...pcrs.flatMap(casesWithoutParent), ...conflicts] }
}

/**
 * Merges a further occurrence of a PCR into the known one, branch by branch
 * (ESG). The first branch of an ESG stays authoritative. Returns the merged PCR,
 * the conflicts and the lines of `next` that became part of the PCR (lines of
 * new branches).
 */
export function mergePcr(
  existing: Pcr | undefined,
  next: Pcr,
): { pcr: Pcr; conflicts: Diagnosis[]; addedLines: PcrLine[] } {
  if (!existing) return { pcr: next, conflicts: [], addedLines: [...next.lines] }
  const branches = [...existing.branches]
  const conflicts: Diagnosis[] = []
  const addedLines: PcrLine[] = []
  for (const branch of next.branches) {
    const known = branches.find((b) => b.esg === branch.esg)
    if (!known) {
      branches.push(branch)
      addedLines.push(...branch.lines)
    } else if (!sameLines(known.lines, branch.lines)) {
      conflicts.push(conflictDiagnosis(next.name, known.lines[0].source, branch.lines[0].source, branch.lines[0].raw))
    }
  }
  return {
    pcr: {
      ...existing,
      branches,
      lines: branches.flatMap((b) => b.lines),
      occurrences: [...existing.occurrences, ...next.occurrences],
    },
    conflicts,
    addedLines,
  }
}

/**
 * Splits a block into prints. A new print starts at a line whose ESG was
 * already printed in the current print and that cannot continue the current
 * ESG block:
 * - the ESG comes again after another ESG,
 * - the same ESG starts a new ESG block after a dashed separator (RPDASC00
 *   prints each ESG block once per print), or
 * - the same ESG follows a page break, but the line key (wage type, variable
 *   key, sequence number, line type) does not increase: a block continued on
 *   the next page goes on in key order, a reprint starts over.
 */
function splitPrints(block: readonly PrintedPcrLine[]): PcrLine[][] {
  const prints: PcrLine[][] = []
  let print: PcrLine[] = []
  let seen = new Set<string>()
  for (const { line, after } of block) {
    const previous = print.at(-1)
    const startsOver =
      previous !== undefined &&
      seen.has(line.esg) &&
      (previous.esg !== line.esg ||
        after === 'separator' ||
        (after === 'page-break' && lineKey(line) <= lineKey(previous)))
    if (startsOver) {
      prints.push(print)
      print = []
      seen = new Set()
    }
    print.push(line)
    seen.add(line.esg)
  }
  if (print.length > 0) prints.push(print)
  return prints
}

/** Key of a PCR line within its ESG: columns 5–18 (wage type to line type). */
function lineKey(line: PcrLine): string {
  return line.raw.trimEnd().padEnd(OPS_START).slice(5, OPS_START)
}

/** PCR of one print, its branches still without Entscheidungsbaum (see {@link withCaseTrees}). */
function toPcr(lines: readonly PcrLine[]): Pcr {
  const branches = new Map<string, PcrLine[]>()
  for (const line of lines) {
    const branch = branches.get(line.esg)
    if (branch) branch.push(line)
    else branches.set(line.esg, [line])
  }
  return {
    name: lines[0].pcr,
    text: '',
    lines,
    branches: [...branches].map(
      ([esg, branchLines]): PcrBranch => ({ esg, lines: branchLines, wageTypes: [] }),
    ),
    source: lines[0].source,
    occurrences: [lines[0].source],
  }
}

/** The merged PCR with the Entscheidungsbaum of every branch. */
function withCaseTrees(pcr: Pcr): Pcr {
  return { ...pcr, branches: pcr.branches.map((b) => ({ ...b, wageTypes: buildCaseTree(b.lines) })) }
}

/** Branch content = set of its lines (order and Fundstellen do not matter). */
function sameLines(a: readonly PcrLine[], b: readonly PcrLine[]): boolean {
  const key = (lines: readonly PcrLine[]) => new Set(lines.map((l) => l.raw.trimEnd()))
  const ka = key(a)
  const kb = key(b)
  return ka.size === kb.size && [...ka].every((k) => kb.has(k))
}

function unknownOperations(pcr: Pcr): Diagnosis[] {
  return pcr.lines.flatMap((line) =>
    line.operations
      .filter((op) => !op.known)
      .map(
        (op): Diagnosis => ({
          kind: 'unknown-operation',
          severity: 'info',
          sources: [line.source],
          text: line.raw,
          subject: op.name,
        }),
      ),
  )
}
