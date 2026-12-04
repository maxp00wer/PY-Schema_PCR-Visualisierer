import type { SourceRef, Stand } from '@/model'

/**
 * Strukturbilanz, part Aufrufe, PCRs, Häufigkeiten und Längen (US 6–10 of #34): pure numbers
 * over a Stand for `npm run accept:real`. Reads only the Stand (ADR 0001), parses nothing itself.
 */
export interface ContentBalance {
  readonly calls: CallCounts
  readonly pcrs: PcrStructure
  readonly frequent: Frequencies
  readonly longest: Lengths
}

/** Längste Zeilen und Texte (in characters); undefined if there is no such line. On a tie the first one counts. */
export interface Lengths {
  /** Longest Schemazeile as printed (trailing blanks removed). */
  readonly schemaLine: Longest | undefined
  /** Longest PCR-Zeile as printed (trailing blanks removed). */
  readonly pcrLine: Longest | undefined
  /** Longest text of a Schemazeile (RPDASC00 prints no PCR text). */
  readonly text: Longest | undefined
}

export interface Longest {
  readonly length: number
  /** Schemazeile as `schema lineNo`, or the PCR name. */
  readonly object: string
  readonly source: SourceRef
}

/** Häufigste Funktionen, Operationen und Lohnarten, top 15 each: most frequent first, then by name. */
export interface Frequencies {
  /** Funktionen by schema lines (each schema of the Stand once; lines without Funktion skipped). */
  readonly functions: readonly Frequency[]
  /** Operationen by PCR lines using them, as in the Querverweis-Index (unknown ones included). */
  readonly operations: readonly Frequency[]
  /** Lohnarten by PCR lines processing or generating them, as in the Querverweis-Index. */
  readonly wageTypes: readonly Frequency[]
}

export interface Frequency {
  readonly name: string
  readonly count: number
}

/** Aufrufe of the Stand by kind (as in `Stand.calls`, a call printed twice counting twice). */
export interface CallCounts {
  readonly schemaToSchema: number
  readonly schemaToPcr: number
  readonly pcrToPcr: number
  /** Deaktivierte Aufrufe (of any kind). */
  readonly deactivated: number
}

export interface PcrStructure {
  /**
   * Maximale Tiefe of PCR → PCR-Ketten: calls of the longest chain from any PCR, as in the completely
   * expanded PCR-Aufrufbaum (a Rekursiver Aufruf and a Fehlendes Objekt are no level). 0 = no chain.
   */
  readonly maxChainDepth: number
  /** PCRs calling themselves (`PCY`/`GCY` with their own name). */
  readonly selfCalling: number
  /** Verteilung der ESG-Zweige: how many PCRs have a given number of Zweige, fewest Zweige first. */
  readonly branchesPerPcr: readonly BranchCount[]
}

export interface BranchCount {
  readonly branches: number
  readonly pcrs: number
}

export function contentBalance(stand: Stand): ContentBalance {
  return {
    calls: callCounts(stand),
    pcrs: pcrStructure(stand),
    frequent: frequencies(stand),
    longest: lengths(stand),
  }
}

function lengths(stand: Stand): Lengths {
  const schemaLines = [...stand.schemas.values()].flatMap((s) => s.lines)
  const pcrLines = [...stand.pcrs.values()].flatMap((p) => p.lines)
  const schemaLine = (text: (l: (typeof schemaLines)[number]) => string) =>
    longest(
      schemaLines.map((l) => ({
        length: text(l).length,
        object: `${l.schema} ${l.lineNo}`,
        source: l.source,
      })),
    )
  return {
    schemaLine: schemaLine((l) => l.raw),
    pcrLine: longest(
      pcrLines.map((l) => ({
        length: l.raw.length,
        object: l.pcr,
        source: l.source,
      })),
    ),
    text: schemaLine((l) => l.text),
  }
}

function longest(candidates: readonly Longest[]): Longest | undefined {
  return candidates.reduce<Longest | undefined>((best, c) => (best && best.length >= c.length ? best : c), undefined)
}

const TOP_FREQUENT = 15

function frequencies(stand: Stand): Frequencies {
  const functions = new Map<string, number>()
  for (const schema of stand.schemas.values())
    for (const { function: fn } of schema.lines) if (fn !== '') functions.set(fn, (functions.get(fn) ?? 0) + 1)
  const hits = (index: ReadonlyMap<string, readonly unknown[]>) =>
    [...index].map(([name, list]) => [name, list.length] as const)
  return {
    functions: top(functions),
    operations: top(hits(stand.index.operations)),
    wageTypes: top(hits(stand.index.wageTypes)),
  }
}

function top(counts: Iterable<readonly [string, number]>): Frequency[] {
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, TOP_FREQUENT)
}

function callCounts(stand: Stand): CallCounts {
  const counts = {
    schemaToSchema: 0,
    schemaToPcr: 0,
    pcrToPcr: 0,
    deactivated: 0,
  }
  for (const call of stand.calls) {
    if (call.from.kind === 'pcr-line') counts.pcrToPcr++
    else if (call.to.kind === 'schema') counts.schemaToSchema++
    else counts.schemaToPcr++
    if (call.deactivated) counts.deactivated++
  }
  return counts
}

function pcrStructure(stand: Stand): PcrStructure {
  const callees = new Map<string, Set<string>>([...stand.pcrs.keys()].map((name) => [name, new Set()]))
  const selfCalling = new Set<string>()
  for (const call of stand.calls) {
    if (call.from.kind !== 'pcr-line' || call.to.kind !== 'pcr') continue
    if (call.from.pcr === call.to.name) selfCalling.add(call.to.name)
    // Calls of a Fehlendes Objekt add no level.
    if (stand.pcrs.has(call.to.name)) callees.get(call.from.pcr)?.add(call.to.name)
  }
  return {
    maxChainDepth: longestChain(callees),
    selfCalling: selfCalling.size,
    branchesPerPcr: branchesPerPcr(stand),
  }
}

function branchesPerPcr(stand: Stand): BranchCount[] {
  const pcrs = new Map<number, number>()
  for (const pcr of stand.pcrs.values()) pcrs.set(pcr.branches.length, (pcrs.get(pcr.branches.length) ?? 0) + 1)
  return [...pcrs].map(([branches, n]) => ({ branches, pcrs: n })).sort((a, b) => a.branches - b.branches)
}

/**
 * Longest chain of calls without visiting a PCR twice (the PCR-Aufrufbaum does not expand a
 * Rekursiver Aufruf). Within a cycle (strongly connected component) every chain is tried; between
 * components the longest rest of a chain is remembered, so shared PCRs are walked only once.
 */
function longestChain(callees: ReadonlyMap<string, ReadonlySet<string>>): number {
  const components = stronglyConnected(callees)
  const componentOf = new Map<string, number>()
  components.forEach((members, i) => members.forEach((name) => componentOf.set(name, i)))

  /** Longest chain starting at a PCR; filled component by component, callees first. */
  const longestFrom = new Map<string, number>()
  /** Longest chain leaving the component of `name` directly from `name` (0 = none). */
  const leaving = (name: string) => {
    let best = 0
    for (const next of callees.get(name) ?? [])
      if (componentOf.get(next) !== componentOf.get(name)) best = Math.max(best, 1 + longestFrom.get(next)!)
    return best
  }

  for (const members of components) {
    const component = new Set(members)
    for (const start of members) {
      let best = 0
      const onPath = new Set<string>()
      const walk = (name: string, depth: number) => {
        best = Math.max(best, depth + leaving(name))
        onPath.add(name)
        for (const next of callees.get(name) ?? []) if (component.has(next) && !onPath.has(next)) walk(next, depth + 1)
        onPath.delete(name)
      }
      walk(start, 0)
      longestFrom.set(start, best)
    }
  }
  return Math.max(0, ...longestFrom.values())
}

/** Tarjan: strongly connected components, every component after all components it calls. */
function stronglyConnected(callees: ReadonlyMap<string, ReadonlySet<string>>): string[][] {
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const stack: string[] = []
  const onStack = new Set<string>()
  const components: string[][] = []
  const visit = (name: string) => {
    index.set(name, index.size)
    low.set(name, index.get(name)!)
    stack.push(name)
    onStack.add(name)
    for (const next of callees.get(name) ?? []) {
      if (!index.has(next)) {
        visit(next)
        low.set(name, Math.min(low.get(name)!, low.get(next)!))
      } else if (onStack.has(next)) low.set(name, Math.min(low.get(name)!, index.get(next)!))
    }
    if (low.get(name) === index.get(name)) {
      const component: string[] = []
      let member: string
      do {
        member = stack.pop()!
        onStack.delete(member)
        component.push(member)
      } while (member !== name)
      components.push(component)
    }
  }
  for (const name of callees.keys()) if (!index.has(name)) visit(name)
  return components
}
