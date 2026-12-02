import type { Diagnosis, Pcr, PcrBranch, PcrLine } from '@/model'

/**
 * Collects the printed PCR blocks per PCR name. RPDASC00 prints every ESG of a
 * PCR as its own block (separated by dashed lines) and prints the whole PCR
 * again at every call. A block is a run of PCR lines with the same name,
 * interrupted only by blank, separator or header lines; it is split into prints
 * where an ESG comes again. The ESG branches of all prints are merged with
 * {@link mergePcr}: a new ESG adds a branch, an identical ESG only an
 * occurrence, a differing ESG a conflict.
 */
export function groupPcrs(blocks: readonly (readonly PcrLine[])[]): {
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

  const pcrs = [...byName.values()]
  return { pcrs, diagnoses: [...pcrs.flatMap(unknownOperations), ...conflicts] }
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
      conflicts.push({
        kind: 'conflict',
        severity: 'warning',
        sources: [known.lines[0].source, branch.lines[0].source],
        text: branch.lines[0].raw,
        subject: next.name,
      })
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

/** Splits a block into prints: a new print starts where an ESG of the current print comes again after another ESG. */
function splitPrints(block: readonly PcrLine[]): PcrLine[][] {
  const prints: PcrLine[][] = []
  let print: PcrLine[] = []
  let seen = new Set<string>()
  for (const line of block) {
    const previous = print.at(-1)
    if (previous && previous.esg !== line.esg && seen.has(line.esg)) {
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
    branches: [...branches].map(([esg, branchLines]): PcrBranch => ({ esg, lines: branchLines })),
    source: lines[0].source,
    occurrences: [lines[0].source],
  }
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
