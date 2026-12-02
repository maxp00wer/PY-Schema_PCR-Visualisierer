import type { Call, ObjectKind, SchemaLine } from '@/model'
import { KNOWN_CALL_FUNCTIONS } from './known-functions'

const PARAMS = ['par1', 'par2', 'par3', 'par4'] as const

/**
 * Calls from schema lines to schemas of one export, in file order.
 *
 * Structural (authoritative): a schema line directly followed by a line of
 * another schema whose name is in one of its parameters calls that schema
 * (inline sub-schema). Supplementary: known functions (COPY Par1 …) call
 * their target even if no block follows. Deactivated lines give deactivated calls.
 *
 * `lines` are the schema lines of the export in file order.
 */
export function detectSchemaCalls(lines: readonly SchemaLine[]): Call[] {
  const calls: Call[] = []
  const seen = new Set<string>()
  const add = (line: SchemaLine, kind: ObjectKind, name: string) => {
    if (name === '' || (kind === 'schema' && name === line.schema)) return
    const key = `${line.source.fileName}:${line.source.line}:${kind}:${name}`
    if (seen.has(key)) return
    seen.add(key)
    calls.push({
      from: { kind: 'schema-line', schema: line.schema, lineNo: line.lineNo },
      to: { kind, name },
      source: line.source,
      deactivated: line.deactivated,
    })
  }

  lines.forEach((line, index) => {
    const next = lines.at(index + 1)
    if (next && next.schema !== line.schema && PARAMS.some((p) => line[p] === next.schema)) {
      add(line, 'schema', next.schema)
    }
    const known = KNOWN_CALL_FUNCTIONS[line.function]
    if (known) add(line, known.target, line[known.param])
  })
  return calls
}
