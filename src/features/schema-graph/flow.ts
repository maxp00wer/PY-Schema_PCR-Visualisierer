import type { Bracket, Call, Schema, SchemaLine, Stand } from '@/model'
import type { CallPath, CallStep, DiagramFrame, DiagramNode, DiagramRoot, ExpansionState, NodeFlags } from './types'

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
  | {
      readonly type: 'node'
      readonly node: FlowNode
      /** Aufgeklappte Gruppe: the content of the called object, shown indented directly below the node. */
      readonly expansion?: readonly FlowItem[]
    }
  | { readonly type: 'frame'; readonly frame: FlowFrame; readonly items: readonly FlowItem[] }
  | {
      readonly type: 'fork'
      readonly decision: FlowNode
      /** Aufgeklappte Gruppe of the Entscheidungsknoten (e.g. `IF` with a call), between it and its paths. */
      readonly expansion?: readonly FlowItem[]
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
export function buildFlow(stand: Stand, root: DiagramRoot, expanded: ExpansionState): Flow {
  const index = new StandIndex(stand)
  if (root.kind === 'schema') {
    const schema = stand.schemas.get(root.name)
    if (!schema) return { items: [] }
    const ctx: Context = {
      stand,
      index,
      expanded,
      path: [],
      onPath: new Set([objectKey('schema', schema.name)]),
      underDeactivated: false,
    }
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
        ...schemaItems(ctx, schema),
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

/** Where in the diagram items are built: the Aufrufpfad and what follows from it. */
interface Context {
  readonly stand: Stand
  readonly index: StandIndex
  readonly expanded: ExpansionState
  /** Aufrufpfad of the schema or PCR whose items are built. */
  readonly path: CallPath
  /** Objects on the Aufrufpfad, the root included (`kind:name`): calling one of them is recursive. */
  readonly onPath: ReadonlySet<string>
  /** The items lie below a deactivated call. */
  readonly underDeactivated: boolean
}

const objectKey = (kind: 'schema' | 'pcr', name: string) => `${kind}:${name}`

/**
 * Items for the lines of a schema, following the Klammern of the model (not the
 * functions): empty lines dropped, consecutive comment lines merged.
 */
function schemaItems(context: Context, schema: Schema): FlowItem[] {
  const ctx: SchemaContext = { ...context, schema, prefix: nodeIdPrefix(context.path) }
  return rangeItems(ctx, 0, schema.lines.length, schema.brackets)
}

interface SchemaContext extends Context {
  readonly schema: Schema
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
    const decision = callingLineItem(ctx, 'decision', start)
    return {
      type: 'fork',
      decision: { ...decision.node, flags: { ...decision.node.flags, unclosed } },
      ...(decision.expansion && { expansion: decision.expansion }),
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
        flags: { ...NO_FLAGS, underDeactivated: ctx.underDeactivated },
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
      flags: { ...NO_FLAGS, unclosed, underDeactivated: ctx.underDeactivated },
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
      items.push({ type: 'node', node: lineNode(ctx, 'comment', group) })
    } else {
      items.push(callingLineItem(ctx, 'process', line))
    }
  }
  return items
}

/**
 * A process or decision node for one line, with its Aufgeklappte Gruppe if the
 * line calls an expandable object that is expanded in the Klappzustand.
 */
function callingLineItem(
  ctx: SchemaContext,
  kind: 'process' | 'decision',
  line: SchemaLine,
): { readonly type: 'node'; readonly node: FlowNode; readonly expansion?: readonly FlowItem[] } {
  const node = lineNode(ctx, kind, [line])
  const call = node.calls.find((c) => c.to.kind === 'schema')
  if (!call) return { type: 'node', node }

  const step: CallStep = {
    from: { kind: 'schema-line', schema: line.schema, lineNo: line.lineNo },
    to: { kind: 'schema', name: call.to.name },
  }
  const target = ctx.stand.schemas.get(call.to.name)
  const recursive = ctx.onPath.has(objectKey('schema', call.to.name))
  if (!target || recursive) return { type: 'node', node: { ...node, flags: { ...node.flags, recursive } } }

  const path = [...ctx.path, step]
  const expansionKey = callPathKey(path)
  const expanded = ctx.expanded.has(expansionKey)
  const flags = { ...node.flags, expandable: true, expanded }
  if (!expanded) return { type: 'node', node: { ...node, flags, expansionKey } }
  const expansion = schemaItems(
    {
      ...ctx,
      path,
      onPath: new Set([...ctx.onPath, objectKey('schema', target.name)]),
      underDeactivated: ctx.underDeactivated || line.deactivated || call.deactivated,
    },
    target,
  )
  return { type: 'node', node: { ...node, flags, expansionKey }, expansion }
}

function lineNode(ctx: SchemaContext, kind: 'process' | 'comment' | 'decision', lines: readonly SchemaLine[]): FlowNode {
  const first = lines[0]
  const calls = lines.flatMap((line) => ctx.index.callsOf(line))
  return {
    id: `${ctx.prefix}${first.schema}:${first.lineNo}`,
    kind,
    path: ctx.path,
    schema: first.schema,
    lines,
    calls,
    flags: {
      ...NO_FLAGS,
      calling: calls.length > 0,
      deactivated: lines.every((line) => line.deactivated),
      underDeactivated: ctx.underDeactivated,
      missing: calls.some((call) => ctx.index.isMissing(call)),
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
