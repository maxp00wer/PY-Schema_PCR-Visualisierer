import { type Bracket, type Call, type PcrLine, type Schema, type SchemaLine, type Stand, sameSource } from '@/model'
import type {
  CallPath,
  CallStep,
  DiagramFrame,
  DiagramMarks,
  DiagramNode,
  DiagramRoot,
  ExpansionState,
  NodeChange,
  NodeFlags,
  SchemaMarks,
} from './types'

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
  changesBelow: false,
}

const isComment = (line: SchemaLine) => line.function === 'COM' || line.function === '**'
const isEmpty = (line: SchemaLine) =>
  line.function === '' && line.par1 === '' && line.par2 === '' && line.par3 === '' && line.par4 === '' && line.text === ''

/** Read-only lookups into the Stand, built once per diagram. */
class StandIndex {
  private readonly callsByLine = new Map<string, Call[]>()
  private readonly callsByPcr = new Map<string, Call[]>()
  private readonly missing: ReadonlySet<string>
  private readonly stand: Stand

  constructor(stand: Stand) {
    this.stand = stand
    for (const call of stand.calls) {
      if (call.from.kind === 'pcr-line') {
        const list = this.callsByPcr.get(call.from.pcr) ?? []
        if (call.to.kind === 'pcr') list.push(call)
        this.callsByPcr.set(call.from.pcr, list)
        continue
      }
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

  /** `PCY`/`GCY` calls of a PCR, in order of its lines. */
  pcrCallsOf(pcr: string): readonly Call[] {
    return this.callsByPcr.get(pcr) ?? []
  }

  /** The PCR line a PCR → PCR call comes from. */
  callingLine(call: Call): PcrLine | undefined {
    if (call.from.kind !== 'pcr-line') return undefined
    return this.stand.pcrs.get(call.from.pcr)?.lines.find((line) => sameSource(line.source, call.source))
  }

  isMissing(call: Call): boolean {
    return this.missing.has(`${call.to.kind}:${call.to.name}`)
  }
}

/** Builds the flow of a diagram (with `marks`: Vergleichsangaben). Unknown roots give an empty flow. */
export function buildFlow(stand: Stand, root: DiagramRoot, expanded: ExpansionState, marks?: DiagramMarks): Flow {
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
      marks,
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
  // PCR-Aufrufbaum: the root is always open, its called PCRs stand below it.
  const ctx: Context = {
    stand,
    index,
    expanded,
    path: [],
    onPath: new Set([objectKey('pcr', pcr.name)]),
    underDeactivated: false,
    marks,
  }
  const calls = index.pcrCallsOf(pcr.name)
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
          calls,
          flags: { ...NO_FLAGS, calling: calls.length > 0, branchCount: pcr.branches.length },
          ...withChange(marks?.pcr(pcr.name)),
        },
        expansion: calledPcrItems(ctx, pcr.name),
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
  /** Vergleichsangaben (only during a Vergleich). */
  readonly marks?: DiagramMarks
}

/** „Änderungen darunter“: the called object or something below it differs (only during a Vergleich). */
const within = (ctx: Context, kind: 'schema' | 'pcr', name: string) => ctx.marks?.changesBelow?.within(kind, name) ?? false

/** `change` as an optional property (absent if there is nothing to mark). */
const withChange = (change: NodeChange | undefined) => (change ? { change } : {})

const objectKey = (kind: 'schema' | 'pcr', name: string) => `${kind}:${name}`

/**
 * Items for the lines of a schema, following the Klammern of the model (not the
 * functions): empty lines dropped, consecutive comment lines merged.
 */
function schemaItems(context: Context, schema: Schema): FlowItem[] {
  const schemaMarks = context.marks?.schema(schema.name)
  const ctx: SchemaContext = {
    ...context,
    schema,
    prefix: nodeIdPrefix(context.path),
    schemaMarks,
    lineIndex: new Map(schema.lines.map((line, index) => [line, index])),
    gaps: { next: 0 },
  }
  return rangeItems(ctx, 0, schema.lines.length, schema.brackets)
}

interface SchemaContext extends Context {
  readonly schema: Schema
  readonly prefix: string
  /** Vergleichsangaben of this schema. */
  readonly schemaMarks: SchemaMarks | undefined
  /** Index of each line in `schema.lines`. */
  readonly lineIndex: ReadonlyMap<SchemaLine, number>
  /** Lücken with entfernten Zeilen: the first one not yet shown (items are built in line order). */
  readonly gaps: { next: number }
}

/** Number of entfernten Zeilen in the Lücken not yet shown, up to the one before line `upTo`. */
function pendingRemoved(ctx: SchemaContext, upTo: number): number {
  let count = 0
  for (let i = ctx.gaps.next; i <= upTo; i++) count += ctx.schemaMarks?.removedBefore[i] ?? 0
  return count
}

/**
 * The marker „n Zeilen entfernt“ for the Lücken not yet shown up to the one before line `upTo` (none if no line was
 * removed there). Each Lücke is shown once, before the next node, or at the end of the Klammer resp. schema.
 */
function gapItems(ctx: SchemaContext, upTo: number): FlowItem[] {
  const count = pendingRemoved(ctx, upTo)
  let gapBefore = ctx.gaps.next
  while (gapBefore < upTo && (ctx.schemaMarks?.removedBefore[gapBefore] ?? 0) === 0) gapBefore++
  ctx.gaps.next = Math.max(ctx.gaps.next, upTo + 1)
  if (count === 0 || !ctx.schemaMarks) return []
  const { schema, path, prefix } = ctx
  return [
    {
      type: 'node',
      node: {
        id: `${prefix}${schema.name}:removed:${gapBefore}`,
        kind: 'removed',
        path,
        schema: schema.name,
        lines: [],
        calls: [],
        flags: { ...NO_FLAGS, underDeactivated: ctx.underDeactivated },
        removed: { count, gapBefore, baseSchema: ctx.schemaMarks.baseName ?? schema.name },
      },
    },
  ]
}

const indexOf = (ctx: SchemaContext, line: SchemaLine) => ctx.lineIndex.get(line) ?? 0

/**
 * Änderungsart of a node for its lines: that of the line, for several (Kommentarknoten) neu if all are neu, else
 * geändert (nur Text if every change is nur Text).
 */
function linesChange(ctx: SchemaContext, lines: readonly SchemaLine[]): NodeChange | undefined {
  const marks = ctx.schemaMarks
  if (!marks) return undefined
  const changes = lines.map((line) => marks.lines[indexOf(ctx, line)])
  if (changes.length === 1) return changes[0]
  const changed = changes.filter((change) => change !== undefined)
  if (changed.length === 0) return undefined
  if (changed.length === changes.length && changed.every((c) => c.change === 'added')) return changed[0]
  const activation = changed[0]!.activation
  return {
    change: 'changed',
    textOnly: changed.every((c) => c.change === 'changed' && c.textOnly),
    ...(activation && changed.every((c) => c.activation === activation) && { activation }),
  }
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
    items.push(...gapItems(ctx, bracket.start))
    items.push(bracketItem(ctx, bracket, to))
    i = bracket.end === undefined ? to : Math.min(bracket.end + 1, to)
  }
  pending.push(...ctx.schema.lines.slice(i, to))
  flush()
  // Lines removed at the end of this range (before `ELSE`, the end of a Klammer or at the end of the schema).
  items.push(...gapItems(ctx, to))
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
        ...withChange(linesChange(ctx, [merge])),
      },
    }
  }
  const frameLines = bracket.end === undefined ? [start] : [start, lines[bracket.end]]
  return {
    type: 'frame',
    frame: {
      id: `${prefix}${start.schema}:${start.lineNo}`,
      kind: bracket.kind,
      path,
      lines: frameLines,
      flags: { ...NO_FLAGS, unclosed, underDeactivated: ctx.underDeactivated },
      // The closing line has no node of its own: its change shows on the Rahmen.
      ...withChange(linesChange(ctx, frameLines)),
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
    items.push(...gapItems(ctx, indexOf(ctx, line)))
    if (isComment(line)) {
      const group = [line]
      // A Lücke with entfernten Zeilen ends the group: the marker stands between the comments.
      while (
        i + 1 < lines.length &&
        isComment(lines[i + 1]) &&
        pendingRemoved(ctx, indexOf(ctx, lines[i + 1])) === 0
      )
        group.push(lines[++i])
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
  const schemaCall = node.calls.find((c) => c.to.kind === 'schema')
  const pcrCalls = node.calls.filter((c) => c.to.kind === 'pcr')
  if (!schemaCall && pcrCalls.length === 0) return { type: 'node', node }
  const underDeactivated =
    ctx.underDeactivated || line.deactivated || (schemaCall ?? pcrCalls[0]).deactivated
  const from = { kind: 'schema-line', schema: line.schema, lineNo: line.lineNo } as const

  // A line with several PCR calls expands into these PCRs first (addressed by an empty target name).
  if (!schemaCall && pcrCalls.length > 1) {
    const path = [...ctx.path, { from, to: { kind: 'pcr', name: '' } } as const]
    const expansionKey = callPathKey(path)
    const expanded = ctx.expanded.has(expansionKey)
    const flags = {
      ...node.flags,
      expandable: true,
      expanded,
      changesBelow: !expanded && pcrCalls.some((c) => within(ctx, 'pcr', c.to.name)),
    }
    if (!expanded) return { type: 'node', node: { ...node, flags, expansionKey } }
    const groupCtx = { ...ctx, underDeactivated }
    const expansion = pcrCalls.map((call) =>
      pcrItem(groupCtx, { from, to: { kind: 'pcr', name: call.to.name } }, []),
    )
    return { type: 'node', node: { ...node, flags, expansionKey }, expansion }
  }

  const call = schemaCall ?? pcrCalls[0]
  const targetKind = call.to.kind
  const step: CallStep = { from, to: { kind: targetKind, name: call.to.name } }
  const exists = targetKind === 'schema' ? ctx.stand.schemas.has(call.to.name) : ctx.stand.pcrs.has(call.to.name)
  const recursive = ctx.onPath.has(objectKey(targetKind, call.to.name))
  // A PCR has content to show only if it calls further PCRs.
  const hasContent = targetKind === 'schema' || ctx.index.pcrCallsOf(call.to.name).length > 0
  // „Änderungen darunter“ at a call whose target is not shown: also at a PCR without calls (nothing to expand).
  const changesBelow = !recursive && within(ctx, targetKind, call.to.name)
  if (!exists || recursive || !hasContent)
    return { type: 'node', node: { ...node, flags: { ...node.flags, recursive, changesBelow } } }

  const path = [...ctx.path, step]
  const expansionKey = callPathKey(path)
  const expanded = ctx.expanded.has(expansionKey)
  const flags = { ...node.flags, expandable: true, expanded, changesBelow: !expanded && changesBelow }
  if (!expanded) return { type: 'node', node: { ...node, flags, expansionKey } }
  const inner: Context = {
    ...ctx,
    path,
    onPath: new Set([...ctx.onPath, objectKey(targetKind, call.to.name)]),
    underDeactivated,
  }
  const expansion =
    targetKind === 'schema' ? schemaItems(inner, ctx.stand.schemas.get(call.to.name)!) : calledPcrItems(inner, call.to.name)
  return { type: 'node', node: { ...node, flags, expansionKey }, expansion }
}

/**
 * PCR nodes for the PCRs that `pcr` calls per `PCY`/`GCY`: each target once, in order
 * of its first call. `ctx.path` leads to `pcr`, `ctx.onPath` contains it.
 */
function calledPcrItems(ctx: Context, pcr: string): FlowItem[] {
  const byTarget = new Map<string, Call[]>()
  for (const call of ctx.index.pcrCallsOf(pcr)) {
    byTarget.set(call.to.name, [...(byTarget.get(call.to.name) ?? []), call])
  }
  return [...byTarget].map(([target, calls]) =>
    pcrItem(
      ctx,
      { from: { kind: 'pcr', pcr }, to: { kind: 'pcr', name: target } },
      calls.flatMap((call) => ctx.index.callingLine(call) ?? []),
    ),
  )
}

/**
 * A PCR node reached via `step` from the place `ctx` describes, with the PCRs it calls
 * below it if expanded. Missing and recursive PCRs and PCRs without PCR calls are not expandable.
 */
function pcrItem(ctx: Context, step: CallStep, callers: readonly PcrLine[]): FlowItem {
  const name = step.to.name
  const path = [...ctx.path, step]
  const id = callPathKey(path)
  const pcr = ctx.stand.pcrs.get(name)
  const calls = pcr ? ctx.index.pcrCallsOf(name) : []
  const recursive = ctx.onPath.has(objectKey('pcr', name))
  const expandable = pcr !== undefined && !recursive && calls.length > 0
  const expanded = expandable && ctx.expanded.has(id)
  const node: FlowNode = {
    id,
    kind: 'pcr',
    path,
    pcr: name,
    lines: [],
    calls,
    ...(step.from.kind === 'pcr' && { callers }),
    ...(expandable && { expansionKey: id }),
    flags: {
      ...NO_FLAGS,
      calling: calls.length > 0,
      expandable,
      expanded,
      underDeactivated: ctx.underDeactivated,
      missing: pcr === undefined,
      recursive,
      callCount: callers.length,
      branchCount: pcr?.branches.length ?? 0,
      changesBelow: expandable && !expanded && (ctx.marks?.changesBelow?.below('pcr', name) ?? false),
    },
    ...withChange(ctx.marks?.pcr(name)),
  }
  if (!expanded) return { type: 'node', node }
  const inner: Context = { ...ctx, path, onPath: new Set([...ctx.onPath, objectKey('pcr', name)]) }
  return { type: 'node', node, expansion: calledPcrItems(inner, name) }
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
    ...withChange(linesChange(ctx, lines)),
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
