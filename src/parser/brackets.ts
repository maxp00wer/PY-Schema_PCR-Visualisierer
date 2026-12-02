import type { Bracket, BracketKind, Diagnosis, SchemaLine } from '@/model'

type Role = { kind: BracketKind; role: 'open' | 'else' | 'close' }

/** Which schema line opens, splits or closes which Klammer. */
function roleOf(line: SchemaLine): Role | undefined {
  switch (line.function) {
    case 'BLOCK':
      if (line.par1 === 'BEG') return { kind: 'block', role: 'open' }
      if (line.par1 === 'END') return { kind: 'block', role: 'close' }
      return undefined
    case 'IF':
      return { kind: 'if', role: 'open' }
    case 'ELSE':
      return { kind: 'if', role: 'else' }
    case 'ENDIF':
      return { kind: 'if', role: 'close' }
    case 'LPBEG':
      return { kind: 'loop', role: 'open' }
    case 'LPEND':
      return { kind: 'loop', role: 'close' }
    default:
      return undefined
  }
}

interface Open {
  kind: BracketKind
  start: number
  end?: number
  else?: number
  children: Open[]
}

/** A deactivated bracket start: forms no Klammer, but may absorb an active end. */
interface Deactivated {
  kind: BracketKind
  deactivated: true
}

type Entry = Open | Deactivated

const isDeactivated = (entry: Entry): entry is Deactivated => 'deactivated' in entry

/**
 * Builds the Klammern of one schema with a stack. Deactivated lines are not
 * executed and therefore form no brackets. A deactivated start still stands on
 * the stack: SAP standard often deactivates only the `IF` (and `ELSE`) and
 * leaves the `ENDIF` active, so an active end whose nearest start of the same
 * kind is deactivated closes nothing and is no defect. A deactivated end
 * removes a deactivated start in the same way. An active bracket still open at
 * the end of the schema, or an end/ELSE without any start, gives a diagnosis
 * „nicht geschlossene Klammer“; reading goes on.
 */
export function buildBrackets(
  schema: string,
  lines: readonly SchemaLine[],
): { brackets: Bracket[]; diagnoses: Diagnosis[] } {
  const top: Open[] = []
  const stack: Entry[] = []
  const diagnoses: Diagnosis[] = []
  const report = (line: SchemaLine) =>
    diagnoses.push({ kind: 'unclosed-bracket', severity: 'warning', sources: [line.source], text: line.raw, subject: schema })
  const reportUnclosed = (entries: Entry[]) => {
    for (const entry of entries) if (!isDeactivated(entry)) report(lines[entry.start])
  }

  lines.forEach((line, index) => {
    const role = roleOf(line)
    if (!role) return
    if (line.deactivated) {
      if (role.role === 'open') stack.push({ kind: role.kind, deactivated: true })
      if (role.role === 'close') {
        const nearest = stack.findLast((e) => e.kind === role.kind)
        if (nearest && isDeactivated(nearest)) stack.splice(stack.lastIndexOf(nearest), 1)
      }
      return
    }
    if (role.role === 'open') {
      const bracket: Open = { kind: role.kind, start: index, children: [] }
      const parent = stack.findLast((e): e is Open => !isDeactivated(e))
      ;(parent?.children ?? top).push(bracket)
      stack.push(bracket)
      return
    }
    const current = stack.at(-1)
    if (role.role === 'else') {
      if (current?.kind !== 'if') report(line)
      else if (isDeactivated(current)) return
      else if (current.else === undefined) current.else = index
      else report(line)
      return
    }
    const depth = stack.findLastIndex((e) => e.kind === role.kind)
    if (depth < 0) {
      report(line)
      return
    }
    // Brackets opened inside the one being closed were never closed themselves.
    reportUnclosed(stack.splice(depth + 1))
    const closed = stack.pop()!
    if (!isDeactivated(closed)) closed.end = index
  })
  reportUnclosed(stack)

  return { brackets: top.map(freeze), diagnoses }
}

function freeze(open: Open): Bracket {
  return {
    kind: open.kind,
    start: open.start,
    ...(open.end !== undefined && { end: open.end }),
    ...(open.else !== undefined && { else: open.else }),
    children: open.children.map(freeze),
  }
}
