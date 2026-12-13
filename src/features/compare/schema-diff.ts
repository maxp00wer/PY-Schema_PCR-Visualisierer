/**
 * Gegenüberstellung eines Schemas (PROJ-5, ADR 0005): the Schemazeilen of both Stände aligned by content, without React.
 *
 * Alignment in three steps, each between the pairs of the step before:
 * 1. Equal lines (Funktion, Par1–Par4, Ausführungskennzeichen, Text) as longest common subsequence. The Zeilennummer
 *    is no key.
 * 2. Within each gap: lines equal except text and flag, again as longest common subsequence → geändert (only text
 *    and/or aktiviert/deaktiviert).
 * 3. Within each remaining gap: lines with the same Funktion, in order → geändert with other parameters.
 * Whatever is left is entfernt resp. neu (another Funktion at the same place is entfernt plus neu).
 */
import type { SchemaLine, Schema } from '@/model'
import type { ChangeKind } from './compare'

/** Änderungsart of a Schemazeile (a line is never „nicht vergleichbar“). */
export type LineChange = Exclude<ChangeKind, 'noncomparable'>

/** Field of a Schemazeile that can differ (`flag`: Ausführungskennzeichen). */
export type SchemaLineField = 'function' | 'par1' | 'par2' | 'par3' | 'par4' | 'flag' | 'text'

/** One row of the Gegenüberstellung. */
export interface SchemaLineDiff {
  readonly change: LineChange
  /** Line of the Ausgangsstand (not for neu). */
  readonly base?: SchemaLine
  /** Line of the Vergleichsstand (not for entfernt). */
  readonly compare?: SchemaLine
  /** Index of the line of the Vergleichsstand in its schema (not for entfernt). */
  readonly compareIndex?: number
  /** Abweichende Felder of a geänderte Zeile, in field order; empty otherwise. */
  readonly fields: readonly SchemaLineField[]
  /** „nur Text“: only the text differs. */
  readonly textOnly: boolean
  /** The Ausführungskennzeichen differs: the line was aktiviert or deaktiviert. */
  readonly activation?: 'activated' | 'deactivated'
}

/** Zahlen of a Gegenüberstellung: geänderte, neue and entfernte Zeilen. */
export interface DiffCounts {
  readonly changed: number
  readonly added: number
  readonly removed: number
}

export interface SchemaDiff {
  /** Rows in display order: entfernte Zeilen stand at their place between the lines of the Vergleichsstand. */
  readonly rows: readonly SchemaLineDiff[]
  readonly counts: DiffCounts
  /** „nur Text“: there are differences, and all of them are geänderte Zeilen with only the text differing. */
  readonly textOnly: boolean
  /** Änderungsart per line of the Vergleichsstand (index as in `Schema.lines`). */
  readonly compareChanges: readonly LineChange[]
  /**
   * Number of entfernte Zeilen per Lücke: index `i` counts those before line `i` of the Vergleichsstand, the last
   * index (`lines.length`) those at the end.
   */
  readonly removedBefore: readonly number[]
}

const FIELDS: readonly SchemaLineField[] = ['function', 'par1', 'par2', 'par3', 'par4', 'flag', 'text']

const fieldOf = (line: SchemaLine, field: SchemaLineField): string | boolean =>
  field === 'flag' ? line.deactivated : line[field]

const sameIn =
  (fields: readonly SchemaLineField[]) =>
  (a: SchemaLine, b: SchemaLine): boolean =>
    fields.every((field) => fieldOf(a, field) === fieldOf(b, field))

const equalLines = sameIn(FIELDS)
const equalExceptTextAndFlag = sameIn(['function', 'par1', 'par2', 'par3', 'par4'])
const equalFunction = sameIn(['function'])

/** Index pair of two aligned lines (Ausgangsstand, Vergleichsstand). */
type Pair = readonly [base: number, compare: number]

/** Longest common subsequence of `base[b0..b1)` and `compare[c0..c1)` under `equal`, as index pairs in order. */
function lcs(
  base: readonly SchemaLine[],
  compare: readonly SchemaLine[],
  [b0, b1, c0, c1]: readonly [number, number, number, number],
  equal: (a: SchemaLine, b: SchemaLine) => boolean,
): Pair[] {
  const n = b1 - b0
  const m = c1 - c0
  if (n === 0 || m === 0) return []
  // table[i][j]: LCS length of the suffixes starting at b0 + i and c0 + j.
  const width = m + 1
  const table = new Uint32Array((n + 1) * width)
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      table[i * width + j] = equal(base[b0 + i]!, compare[c0 + j]!)
        ? table[(i + 1) * width + j + 1]! + 1
        : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!)
  const pairs: Pair[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (equal(base[b0 + i]!, compare[c0 + j]!) && table[i * width + j] === table[(i + 1) * width + j + 1]! + 1) {
      pairs.push([b0 + i, c0 + j])
      i++
      j++
    } else if (table[(i + 1) * width + j]! >= table[i * width + j + 1]!) i++
    else j++
  }
  return pairs
}

/** Aligns `base[b0..b1)` with `compare[c0..c1)` in the steps from `steps` on; pairs in order. */
function align(
  base: readonly SchemaLine[],
  compare: readonly SchemaLine[],
  range: readonly [number, number, number, number],
  steps: readonly ((a: SchemaLine, b: SchemaLine) => boolean)[],
): Pair[] {
  const [step, ...rest] = steps
  if (!step) return []
  const [b0, b1, c0, c1] = range
  const pairs: Pair[] = []
  let b = b0
  let c = c0
  for (const pair of [...lcs(base, compare, range, step), [b1, c1] as const]) {
    pairs.push(...align(base, compare, [b, pair[0], c, pair[1]], rest))
    if (pair[0] < b1) pairs.push(pair)
    b = pair[0] + 1
    c = pair[1] + 1
  }
  return pairs
}

/** Numeric value of a printed Zeilennummer (for the order of entfernte and neue Zeilen in one gap). */
const numberOf = (line: SchemaLine) => {
  const value = Number.parseInt(line.lineNo, 10)
  return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value
}

function changedRow(base: SchemaLine, compare: SchemaLine, compareIndex: number): SchemaLineDiff {
  const fields = FIELDS.filter((field) => fieldOf(base, field) !== fieldOf(compare, field))
  if (fields.length === 0) return { change: 'unchanged', base, compare, compareIndex, fields, textOnly: false }
  return {
    change: 'changed',
    base,
    compare,
    compareIndex,
    fields,
    textOnly: fields.length === 1 && fields[0] === 'text',
    activation: fields.includes('flag') ? (compare.deactivated ? 'deactivated' : 'activated') : undefined,
  }
}

/** Gegenüberstellung of a schema of the Ausgangsstand with one of the Vergleichsstand. */
export function compareSchemas(baseSchema: Schema, compareSchema: Schema): SchemaDiff {
  const base = baseSchema.lines
  const compare = compareSchema.lines
  const pairs = align(base, compare, [0, base.length, 0, compare.length], [
    equalLines,
    equalExceptTextAndFlag,
    equalFunction,
  ])

  const rows: SchemaLineDiff[] = []
  const removedBefore: number[] = new Array<number>(compare.length + 1).fill(0)
  let b = 0
  let c = 0
  for (const [pb, pc] of [...pairs, [base.length, compare.length] as const]) {
    // Entfernte and neue Zeilen of one gap: in the order of their Zeilennummer, entfernte first on equal numbers.
    while (b < pb || c < pc) {
      const removed = base[b]
      const added = compare[c]
      if (b < pb && removed && (c >= pc || !added || numberOf(removed) <= numberOf(added))) {
        rows.push({ change: 'removed', base: removed, fields: [], textOnly: false })
        removedBefore[c]!++
        b++
      } else if (added) {
        rows.push({ change: 'added', compare: added, compareIndex: c, fields: [], textOnly: false })
        c++
      }
    }
    if (pb < base.length) rows.push(changedRow(base[pb]!, compare[pc]!, pc))
    b = pb + 1
    c = pc + 1
  }

  const compareChanges: LineChange[] = new Array<LineChange>(compare.length).fill('unchanged')
  for (const row of rows) if (row.compareIndex !== undefined) compareChanges[row.compareIndex] = row.change
  const count = (change: LineChange) => rows.filter((row) => row.change === change).length
  const counts = { changed: count('changed'), added: count('added'), removed: count('removed') }
  const differences = counts.changed + counts.added + counts.removed
  const textOnly =
    differences > 0 && counts.changed === differences && rows.every((row) => row.change !== 'changed' || row.textOnly)
  return { rows, counts, textOnly, compareChanges, removedBefore }
}

/** Block of rows for the display: rows shown as such, or a summarized run of unveränderte Zeilen. */
export interface DiffBlock {
  readonly kind: 'rows' | 'unchanged'
  readonly rows: readonly SchemaLineDiff[]
}

/**
 * Summarizes runs of unveränderte Zeilen: `context` lines next to a change stay visible, the rest of the run becomes
 * one `unchanged` block (only if it hides at least two lines).
 */
export function summarizeUnchanged(rows: readonly SchemaLineDiff[], context = 2): DiffBlock[] {
  const blocks: DiffBlock[] = []
  let shown: SchemaLineDiff[] = []
  const flush = () => {
    if (shown.length > 0) blocks.push({ kind: 'rows', rows: shown })
    shown = []
  }
  let start = 0
  while (start < rows.length) {
    if (rows[start]!.change !== 'unchanged') {
      shown.push(rows[start]!)
      start++
      continue
    }
    let end = start
    while (end < rows.length && rows[end]!.change === 'unchanged') end++
    const from = start === 0 ? start : start + context
    const to = end === rows.length ? end : end - context
    if (to - from >= 2) {
      shown.push(...rows.slice(start, from))
      flush()
      blocks.push({ kind: 'unchanged', rows: rows.slice(from, to) })
      shown.push(...rows.slice(to, end))
    } else shown.push(...rows.slice(start, end))
    start = end
  }
  flush()
  return blocks
}
