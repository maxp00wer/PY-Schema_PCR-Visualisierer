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

/**
 * Builds the Klammern of one schema with a stack. Deactivated lines are not
 * executed and therefore do not open or close brackets. A bracket still open
 * at the end of the schema, or an end/ELSE without a matching start, gives a
 * diagnosis „nicht geschlossene Klammer“; reading goes on.
 */
export function buildBrackets(
  schema: string,
  lines: readonly SchemaLine[],
): { brackets: Bracket[]; diagnoses: Diagnosis[] } {
  const top: Open[] = []
  const stack: Open[] = []
  const diagnoses: Diagnosis[] = []
  const report = (line: SchemaLine) =>
    diagnoses.push({ kind: 'unclosed-bracket', severity: 'warning', sources: [line.source], text: line.raw, subject: schema })

  lines.forEach((line, index) => {
    const role = line.deactivated ? undefined : roleOf(line)
    if (!role) return
    if (role.role === 'open') {
      const bracket: Open = { kind: role.kind, start: index, children: [] }
      ;(stack.at(-1)?.children ?? top).push(bracket)
      stack.push(bracket)
      return
    }
    const current = stack.at(-1)
    if (role.role === 'else') {
      if (current?.kind === 'if' && current.else === undefined) current.else = index
      else report(line)
      return
    }
    const depth = stack.findLastIndex((b) => b.kind === role.kind)
    if (depth < 0) {
      report(line)
      return
    }
    // Brackets opened inside the one being closed were never closed themselves.
    for (const unclosed of stack.splice(depth + 1)) report(lines[unclosed.start])
    stack.pop()!.end = index
  })
  for (const unclosed of stack) report(lines[unclosed.start])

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
