import type { Call, Schema, SchemaLine, Stand } from '@/model'
import type { CallPath, DiagramNode, DiagramRoot, ExpansionState, NodeFlags } from './types'

/**
 * Flow: the unpositioned structure of a diagram (internal to the module).
 * The builder turns Stand + root + Klappzustand into a flow, the layout
 * positions it. New structures (Rahmen, Gabelungen, aufgeklappte Gruppen)
 * become new item types here.
 */
export type FlowNode = Omit<DiagramNode, 'x' | 'y' | 'width' | 'height'>

export type FlowItem = { readonly type: 'node'; readonly node: FlowNode }

export interface Flow {
  readonly items: readonly FlowItem[]
}

const NO_FLAGS: NodeFlags = {
  main: false,
  calling: false,
  expandable: false,
  expanded: false,
  deactivated: false,
  underDeactivated: false,
  missing: false,
  recursive: false,
  callCount: 0,
  branchCount: 0,
  unclosed: false,
}

const isComment = (line: SchemaLine) => line.function === 'COM' || line.function === '**'
const isEmpty = (line: SchemaLine) =>
  line.function === '' && line.par1 === '' && line.par2 === '' && line.par3 === '' && line.par4 === '' && line.text === ''

/** Read-only lookups into the Stand, built once per diagram. */
class StandIndex {
  private readonly callsByLine = new Map<string, Call[]>()
  private readonly missing: ReadonlySet<string>

  constructor(stand: Stand) {
    for (const call of stand.calls) {
      if (call.from.kind !== 'schema-line') continue
      const key = `${call.from.schema}:${call.from.lineNo}`
      const list = this.callsByLine.get(key) ?? []
      // A schema printed several times yields the same call several times: keep the first per target.
      if (!list.some((c) => c.to.kind === call.to.kind && c.to.name === call.to.name)) list.push(call)
      this.callsByLine.set(key, list)
    }
    this.missing = new Set(stand.missing.map((m) => `${m.kind}:${m.name}`))
  }

  callsOf(line: SchemaLine): readonly Call[] {
    return this.callsByLine.get(`${line.schema}:${line.lineNo}`) ?? []
  }

  isMissing(call: Call): boolean {
    return this.missing.has(`${call.to.kind}:${call.to.name}`)
  }
}

/** Builds the flow of a diagram. Unknown roots give an empty flow. */
export function buildFlow(stand: Stand, root: DiagramRoot, _expanded: ExpansionState): Flow {
  const index = new StandIndex(stand)
  if (root.kind === 'schema') {
    const schema = stand.schemas.get(root.name)
    if (!schema) return { items: [] }
    return {
      items: [
        {
          type: 'node',
          node: {
            id: `${schema.name}`,
            kind: 'schema',
            path: [],
            schema: schema.name,
            lines: [],
            calls: [],
            flags: { ...NO_FLAGS, main: stand.mainSchemas.includes(schema.name) },
          },
        },
        ...schemaItems(index, schema, []),
      ],
    }
  }
  const pcr = stand.pcrs.get(root.name)
  if (!pcr) return { items: [] }
  return {
    items: [
      {
        type: 'node',
        node: {
          id: pcr.name,
          kind: 'pcr',
          path: [],
          pcr: pcr.name,
          lines: [],
          calls: [],
          flags: { ...NO_FLAGS, branchCount: pcr.branches.length },
        },
      },
    ],
  }
}

/** Items for the lines of a schema: empty lines dropped, consecutive comment lines merged. */
function schemaItems(index: StandIndex, schema: Schema, path: CallPath): FlowItem[] {
  const prefix = nodeIdPrefix(path)
  const items: FlowItem[] = []
  const lines = schema.lines.filter((line) => !isEmpty(line))
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (isComment(line)) {
      const group = [line]
      while (i + 1 < lines.length && isComment(lines[i + 1])) group.push(lines[++i])
      items.push({ type: 'node', node: lineNode(index, prefix, path, 'comment', group) })
    } else {
      items.push({ type: 'node', node: lineNode(index, prefix, path, 'process', [line]) })
    }
  }
  return items
}

function lineNode(
  index: StandIndex,
  prefix: string,
  path: CallPath,
  kind: 'process' | 'comment',
  lines: readonly SchemaLine[],
): FlowNode {
  const first = lines[0]
  const calls = lines.flatMap((line) => index.callsOf(line))
  return {
    id: `${prefix}${first.schema}:${first.lineNo}`,
    kind,
    path,
    schema: first.schema,
    lines,
    calls,
    flags: {
      ...NO_FLAGS,
      calling: calls.length > 0,
      deactivated: lines.every((line) => line.deactivated),
      missing: calls.some((call) => index.isMissing(call)),
    },
  }
}

/** Prefix of node ids inside the group reached via `path` (empty for the root). */
function nodeIdPrefix(path: CallPath): string {
  return path.length === 0 ? '' : `${callPathKey(path)}|`
}

/**
 * Key of an Aufrufpfad (used in the Klappzustand and in node ids). Stable as
 * long as the calls exist in the Stand: schema-line steps are addressed by
 * calling schema + line number + target, PCR steps by calling PCR + target.
 */
export function callPathKey(path: CallPath): string {
  return path
    .map((step) =>
      step.from.kind === 'schema-line'
        ? `${step.from.schema}:${step.from.lineNo}>${step.to.kind}:${step.to.name}`
        : `${step.from.pcr}>${step.to.kind}:${step.to.name}`,
    )
    .join('/')
}
