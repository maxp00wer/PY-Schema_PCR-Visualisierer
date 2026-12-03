import type { Bracket, Call, Schema, SchemaLine, Stand } from '@/model'
import type { CallPath, DiagramFrame, DiagramNode, DiagramRoot, ExpansionState, NodeFlags } from './types'

/**
 * Flow: the unpositioned structure of a diagram (internal to the module).
 * The builder turns Stand + root + Klappzustand into a flow, the layout
 * positions it. New structures (Rahmen, Gabelungen, aufgeklappte Gruppen)
 * become new item types here.
 */
export type FlowNode = Omit<DiagramNode, 'x' | 'y' | 'width' | 'height'>

export type FlowFrame = Omit<DiagramFrame, 'x' | 'y' | 'width' | 'height'>

/**
 * One element of a flow, in execution order:
 * - `node`: a single node
 * - `frame`: a Rahmen (`BLOCK`, Schleife) around its items
 * - `fork`: a Gabelung: Entscheidungsknoten, Ja- and Nein-Pfad, and the Zusammenführung
 *   (absent if the `IF` has no `ENDIF`; then both paths run on separately)
 */
export type FlowItem =
  | { readonly type: 'node'; readonly node: FlowNode }
  | { readonly type: 'frame'; readonly frame: FlowFrame; readonly items: readonly FlowItem[] }
  | {
      readonly type: 'fork'
      readonly decision: FlowNode
      readonly yes: readonly FlowItem[]
      readonly no: readonly FlowItem[]
      /** The `ELSE` line, if any (its text labels the Nein-Pfad). */
      readonly elseLine?: SchemaLine
      readonly merge?: FlowNode
    }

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

/**
 * Items for the lines of a schema, following the Klammern of the model (not the
 * functions): empty lines dropped, consecutive comment lines merged.
 */
function schemaItems(index: StandIndex, schema: Schema, path: CallPath): FlowItem[] {
  const ctx: SchemaContext = { index, schema, path, prefix: nodeIdPrefix(path) }
  return rangeItems(ctx, 0, schema.lines.length, schema.brackets)
}

interface SchemaContext {
  readonly index: StandIndex
  readonly schema: Schema
  readonly path: CallPath
  readonly prefix: string
}

/**
 * Items for the lines `from` (inclusive) to `to` (exclusive) with the Klammern
 * starting in that range. A Klammer without end reaches to `to`: the end of the
 * schema, or of the enclosing Klammer that closed it.
 */
function rangeItems(ctx: SchemaContext, from: number, to: number, brackets: readonly Bracket[]): FlowItem[] {
  const items: FlowItem[] = []
  let pending: SchemaLine[] = []
  const flush = () => {
    items.push(...lineItems(ctx, pending))
    pending = []
  }
  const inRange = brackets.filter((b) => b.start >= from && b.start < to).sort((a, b) => a.start - b.start)
  let i = from
  for (const bracket of inRange) {
    if (bracket.start < i) continue
    pending.push(...ctx.schema.lines.slice(i, bracket.start))
    flush()
    items.push(bracketItem(ctx, bracket, to))
    i = bracket.end === undefined ? to : Math.min(bracket.end + 1, to)
  }
  pending.push(...ctx.schema.lines.slice(i, to))
  flush()
  return items
}

function bracketItem(ctx: SchemaContext, bracket: Bracket, to: number): FlowItem {
  const { schema, path, prefix } = ctx
  const lines = schema.lines
  const end = bracket.end ?? to
  const unclosed = bracket.end === undefined
  const start = lines[bracket.start]
  if (bracket.kind === 'if') {
    const elseAt = bracket.else
    const yesEnd = elseAt ?? end
    const merge = bracket.end === undefined ? undefined : lines[bracket.end]
    const decision = lineNode(ctx.index, prefix, path, 'decision', [start])
    return {
      type: 'fork',
      decision: { ...decision, flags: { ...decision.flags, unclosed } },
      yes: rangeItems(ctx, bracket.start + 1, yesEnd, bracket.children),
      no: elseAt === undefined ? [] : rangeItems(ctx, elseAt + 1, end, bracket.children),
      elseLine: elseAt === undefined ? undefined : lines[elseAt],
      merge: merge && {
        id: `${prefix}${merge.schema}:${merge.lineNo}`,
        kind: 'merge',
        path,
        schema: merge.schema,
        lines: [merge],
        calls: [],
        flags: NO_FLAGS,
      },
    }
  }
  return {
    type: 'frame',
    frame: {
      id: `${prefix}${start.schema}:${start.lineNo}`,
      kind: bracket.kind,
      path,
      lines: bracket.end === undefined ? [start] : [start, lines[bracket.end]],
      flags: { ...NO_FLAGS, unclosed },
    },
    items: rangeItems(ctx, bracket.start + 1, end, bracket.children),
  }
}

/** Items for consecutive lines outside any Klammer: empty lines dropped, comment lines merged. */
function lineItems(ctx: SchemaContext, all: readonly SchemaLine[]): FlowItem[] {
  const items: FlowItem[] = []
  const lines = all.filter((line) => !isEmpty(line))
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (isComment(line)) {
      const group = [line]
      while (i + 1 < lines.length && isComment(lines[i + 1])) group.push(lines[++i])
      items.push({ type: 'node', node: lineNode(ctx.index, ctx.prefix, ctx.path, 'comment', group) })
    } else {
      items.push({ type: 'node', node: lineNode(ctx.index, ctx.prefix, ctx.path, 'process', [line]) })
    }
  }
  return items
}

function lineNode(
  index: StandIndex,
  prefix: string,
  path: CallPath,
  kind: 'process' | 'comment' | 'decision',
  lines: readonly SchemaLine[],
): FlowNode {
  const first = lines[0]
  return {
    id: `${prefix}${first.schema}:${first.lineNo}`,
    kind,
    path,
    schema: first.schema,
    lines,
    calls: lines.flatMap((line) => index.callsOf(line)),
    flags: lineFlags(index, lines),
  }
}

function lineFlags(index: StandIndex, lines: readonly SchemaLine[]): NodeFlags {
  const calls = lines.flatMap((line) => index.callsOf(line))
  return {
    ...NO_FLAGS,
    calling: calls.length > 0,
    deactivated: lines.every((line) => line.deactivated),
    missing: calls.some((call) => index.isMissing(call)),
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
