import type { Diagnosis, Schema, SchemaLine } from '@/model'

/**
 * Collects the schema lines of one export (in file order) per schema name.
 *
 * An occurrence is one complete print of a schema. An inline sub-schema
 * interrupts its caller, which then resumes with higher line numbers (same
 * occurrence). A line number that is not higher than the previous one of that
 * schema starts a new occurrence (the schema is printed again, e.g. called
 * twice). The first occurrence is authoritative; an identical repetition only
 * adds an occurrence, a differing one also yields a conflict diagnosis.
 */
export function groupSchemas(lines: readonly SchemaLine[]): {
  schemas: Schema[]
  /** Lines of the authoritative occurrences (calls and brackets come only from these). */
  authoritative: ReadonlySet<SchemaLine>
  diagnoses: Diagnosis[]
} {
  const occurrences = new Map<string, SchemaLine[][]>()
  for (const line of lines) {
    const list = occurrences.get(line.schema)
    const current = list?.[list.length - 1]
    if (!list) occurrences.set(line.schema, [[line]])
    else if (current && continues(current[current.length - 1], line)) current.push(line)
    else list.push([line])
  }

  const schemas: Schema[] = []
  const authoritative = new Set<SchemaLine>()
  const diagnoses: Diagnosis[] = []
  for (const [name, [first, ...repeats]] of occurrences) {
    first.forEach((line) => authoritative.add(line))
    for (const repeat of repeats.filter((r) => !sameSchemaLines(first, r))) {
      diagnoses.push({
        kind: 'conflict',
        severity: 'warning',
        sources: [first[0].source, repeat[0].source],
        text: repeat[0].raw,
        subject: name,
      })
    }
    schemas.push({
      name,
      text: first.find((l) => l.text !== '')?.text ?? '',
      lines: first,
      brackets: [],
      source: first[0].source,
      occurrences: [first, ...repeats].map((o) => o[0].source),
    })
  }
  return { schemas, authoritative, diagnoses }
}

/** A line continues the current occurrence of its schema if its line number is higher. */
function continues(previous: SchemaLine, line: SchemaLine): boolean {
  const a = Number(previous.lineNo)
  const b = Number(line.lineNo)
  return Number.isNaN(a) || Number.isNaN(b) ? line.lineNo > previous.lineNo : b > a
}

/** Schema content = sequence of its schema lines (fields only: raw text and Fundstelle differ between exports). */
export function sameSchemaLines(a: readonly SchemaLine[], b: readonly SchemaLine[]): boolean {
  const key = (l: SchemaLine) =>
    [l.lineNo, l.function, l.par1, l.par2, l.par3, l.par4, l.deactivated, l.text].join('\u0000')
  return a.length === b.length && a.every((line, i) => key(line) === key(b[i]))
}
