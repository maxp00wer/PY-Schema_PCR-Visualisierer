import type { Diagnosis, Pcr, PcrBranch, PcrLine } from '@/model'

/**
 * Collects PCR blocks (runs of consecutive PCR lines with the same name) per
 * PCR name. The first block of a name is authoritative; an identical repetition
 * (same set of lines, RPDASC00 prints a PCR at every call) only adds an
 * occurrence. A differing repetition keeps the first block and yields a
 * conflict diagnosis with both Fundstellen.
 */
export function groupPcrs(blocks: readonly (readonly PcrLine[])[]): {
  pcrs: Pcr[]
  diagnoses: Diagnosis[]
} {
  const byName = new Map<string, Pcr>()
  const conflicts: Diagnosis[] = []
  for (const block of blocks) {
    const name = block[0].pcr
    const existing = byName.get(name)
    if (!existing) {
      byName.set(name, toPcr(name, block))
      continue
    }
    byName.set(name, { ...existing, occurrences: [...existing.occurrences, block[0].source] })
    if (!sameLines(existing.lines, block)) {
      conflicts.push({
        kind: 'conflict',
        severity: 'warning',
        sources: [existing.source, block[0].source],
        text: block[0].raw,
        subject: name,
      })
    }
  }

  const pcrs = [...byName.values()]
  return { pcrs, diagnoses: [...pcrs.flatMap(unknownOperations), ...conflicts] }
}

function toPcr(name: string, lines: readonly PcrLine[]): Pcr {
  const branches = new Map<string, PcrLine[]>()
  for (const line of lines) {
    const branch = branches.get(line.esg)
    if (branch) branch.push(line)
    else branches.set(line.esg, [line])
  }
  return {
    name,
    text: '',
    lines,
    branches: [...branches].map(([esg, branchLines]): PcrBranch => ({ esg, lines: branchLines })),
    source: lines[0].source,
    occurrences: [lines[0].source],
  }
}

/** PCR content = set of its lines (order and Fundstellen do not matter). */
export function sameLines(a: readonly PcrLine[], b: readonly PcrLine[]): boolean {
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
