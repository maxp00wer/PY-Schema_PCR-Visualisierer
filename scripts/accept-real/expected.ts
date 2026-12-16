/**
 * Sollwerte eines Vergleichspaars (`fixtures/private/vergleich/<name>/erwartet.json`) for `npm run accept:real`
 * (PROJ-5): reading the file and checking a Vergleichsbilanz against it. Pure functions apart from `readExpected`.
 */
import { existsSync, readFileSync } from 'node:fs'
import type { ChangeKind } from '@/features/compare/compare'
import type { DiffCounts } from '@/features/compare/schema-diff'
import type { CompareBalance, KindBalance } from './compare-balance'

/** Objects of one Art per Änderungsart, as in `erwartet.json`. */
export interface ExpectedObjects {
  readonly unveraendert: number
  readonly geaendert: number
  readonly neu: number
  readonly entfernt: number
  readonly nichtVergleichbar: number
}

/** Geänderte, neue and entfernte Zeilen bzw. Fälle, as in `erwartet.json`. */
export interface ExpectedCounts {
  readonly geaendert: number
  readonly neu: number
  readonly entfernt: number
}

/** The Sollwerte of one direction of a Vergleichspaar; the values match `objects` and `counts` of `compareBalance`. */
export interface Expected {
  readonly schemen: { readonly objekte: ExpectedObjects; readonly zeilen: ExpectedCounts }
  readonly pcrs: { readonly objekte: ExpectedObjects; readonly faelle: ExpectedCounts }
}

/** Result of reading `erwartet.json`: the Sollwerte, no file, or the German errors (file and key path). */
export type ExpectedResult =
  | { readonly status: 'ok'; readonly expected: Expected }
  | { readonly status: 'missing' }
  | { readonly status: 'invalid'; readonly errors: readonly string[] }

const OBJECTS = ['unveraendert', 'geaendert', 'neu', 'entfernt', 'nichtVergleichbar'] as const
const COUNTS = ['geaendert', 'neu', 'entfernt'] as const

/** Shape of `erwartet.json`: nested objects, leaves are whole numbers from 0. */
type Shape = { readonly [key: string]: Shape | 'count' }
const leaves = (keys: readonly string[]): Shape => Object.fromEntries(keys.map((k) => [k, 'count' as const]))
const SHAPE: Shape = {
  schemen: { objekte: leaves(OBJECTS), zeilen: leaves(COUNTS) },
  pcrs: { objekte: leaves(OBJECTS), faelle: leaves(COUNTS) },
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Checks `value` against `shape`; every problem becomes one German error naming the key path. */
function validate(value: unknown, shape: Shape | 'count', path: string, errors: string[]): void {
  const where = path === '' ? 'oberste Ebene' : path
  if (shape === 'count') {
    if (!(typeof value === 'number' && Number.isInteger(value) && value >= 0))
      errors.push(`${where}: muss eine ganze Zahl ab 0 sein, ist ${JSON.stringify(value)}`)
    return
  }
  if (!isRecord(value)) {
    errors.push(`${where}: muss ein Objekt sein, ist ${JSON.stringify(value)}`)
    return
  }
  const at = (key: string) => (path === '' ? key : `${path}.${key}`)
  for (const key of Object.keys(shape))
    if (key in value) validate(value[key], shape[key], at(key), errors)
    else errors.push(`${at(key)}: Schlüssel fehlt`)
  for (const key of Object.keys(value)) if (!(key in shape)) errors.push(`${at(key)}: unbekannter Schlüssel`)
}

/** Parses the text of `erwartet.json`; `file` names the file in the errors. */
export function parseExpected(text: string, file: string): ExpectedResult {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    return { status: 'invalid', errors: [`${file}: kein gültiges JSON (${(error as Error).message})`] }
  }
  const errors: string[] = []
  validate(value, SHAPE, '', errors)
  if (errors.length > 0) return { status: 'invalid', errors: errors.map((e) => `${file}: ${e}`) }
  return { status: 'ok', expected: value as Expected }
}

/** Reads `erwartet.json` at `path`; no file is no error (the pair runs without Sollwerte). */
export function readExpected(path: string): ExpectedResult {
  if (!existsSync(path)) return { status: 'missing' }
  return parseExpected(readFileSync(path, 'utf8'), path)
}

/** Where a check runs: the Vergleichspaar and the direction (e.g. „Ausgangsstand → Vergleichsstand“). */
export interface CheckContext {
  readonly pair: string
  readonly direction: string
}

const OBJECT_CHANGES: Record<keyof ExpectedObjects, ChangeKind> = {
  unveraendert: 'unchanged',
  geaendert: 'changed',
  neu: 'added',
  entfernt: 'removed',
  nichtVergleichbar: 'noncomparable',
}
const COUNT_KEYS: Record<keyof ExpectedCounts, keyof DiffCounts> = { geaendert: 'changed', neu: 'added', entfernt: 'removed' }

/** At most ten names shown with an Abweichung, then „… und n weitere“. */
const MAX_NAMES = 10

const nameList = (names: readonly string[]) =>
  names.length === 0
    ? 'keine'
    : names.slice(0, MAX_NAMES).join(', ') + (names.length > MAX_NAMES ? ` … und ${names.length - MAX_NAMES} weitere` : '')

/**
 * Checks one direction of a Vergleichspaar: every value of `expected` against the Vergleichsbilanz. Returns one German
 * line per Abweichung (Paar, Richtung, Wert, Soll, Ist; for a Zahl of objects other than unverändert also the names
 * the Vergleich found there), in the order of `erwartet.json`; empty if all values match.
 */
export function checkBalance(expected: Expected, balance: CompareBalance, { pair, direction }: CheckContext): string[] {
  const deviations: string[] = []
  const line = (path: string, soll: number, ist: number, names?: readonly string[]) =>
    `Paar ${pair}, ${direction}: ${path} Soll ${soll}, Ist ${ist}${names ? ` (gefunden: ${nameList(names)})` : ''}`
  const kind = (label: string, unit: string, objekte: ExpectedObjects, counts: ExpectedCounts, actual: KindBalance) => {
    for (const key of OBJECTS) {
      const change = OBJECT_CHANGES[key]
      const ist = actual.objects[change]
      if (ist !== objekte[key])
        deviations.push(line(`${label}.objekte.${key}`, objekte[key], ist, change === 'unchanged' ? undefined : actual.names[change]))
    }
    for (const key of COUNTS) {
      const ist = actual.counts[COUNT_KEYS[key]]
      if (ist !== counts[key]) deviations.push(line(`${label}.${unit}.${key}`, counts[key], ist))
    }
  }
  kind('schemen', 'zeilen', expected.schemen.objekte, expected.schemen.zeilen, balance.schemas)
  kind('pcrs', 'faelle', expected.pcrs.objekte, expected.pcrs.faelle, balance.pcrs)
  return deviations
}

/** Outcome of checking one direction of a pair: console lines and the failures of the run (empty: no failure). */
export interface PairCheck {
  readonly lines: readonly string[]
  readonly failures: readonly string[]
}

/**
 * Checks one direction of a Vergleichspaar against the read `erwartet.json`: without file the pair only gets the note
 * „keine Sollwerte (erwartet.json fehlt)“; a fehlerhafte file and every Abweichung are failures.
 */
export function checkPair(result: ExpectedResult, balance: CompareBalance, context: CheckContext): PairCheck {
  const head = `  Sollwerte ${context.direction}:`
  const listed = (summary: string, failures: readonly string[]) => ({
    lines: [`${head} ${summary}`, ...failures.map((f) => `    ${f}`)],
    failures,
  })
  if (result.status === 'missing') return { lines: [`${head} keine Sollwerte (erwartet.json fehlt)`], failures: [] }
  if (result.status === 'invalid') return listed('erwartet.json fehlerhaft', result.errors)
  const deviations = checkBalance(result.expected, balance, context)
  if (deviations.length === 0) return { lines: [`${head} passend`], failures: [] }
  return listed(`${deviations.length} ${deviations.length === 1 ? 'Abweichung' : 'Abweichungen'}`, deviations)
}

/** The two directions `accept:real` checks: as compared, and swapped as „Tauschen“ in the app shows it. */
export const FORWARD = 'Ausgangsstand → Vergleichsstand'
export const SWAPPED = 'getauscht (Vergleichsstand → Ausgangsstand)'

const swapCounts = <T extends { readonly neu: number; readonly entfernt: number }>(values: T): T => ({
  ...values,
  neu: values.entfernt,
  entfernt: values.neu,
})

/** Sollwerte of the getauschte Richtung: „neu“ and „entfernt“ swap places (objects and Zeilen/Fälle), the rest stays. */
export function swapExpected(expected: Expected): Expected {
  return {
    schemen: { objekte: swapCounts(expected.schemen.objekte), zeilen: swapCounts(expected.schemen.zeilen) },
    pcrs: { objekte: swapCounts(expected.pcrs.objekte), faelle: swapCounts(expected.pcrs.faelle) },
  }
}

/**
 * Checks a Vergleichspaar in both directions against the read `erwartet.json`: `forward` is the Vergleichsbilanz
 * Ausgangsstand → Vergleichsstand, `swapped` that of the Vergleich with both Stände swapped; the Sollwerte of the
 * latter come from `swapExpected`. A missing or fehlerhafte file is noted once, not per direction.
 */
export function checkPairBothWays(
  result: ExpectedResult,
  forward: CompareBalance,
  swapped: CompareBalance,
  pair: string,
): PairCheck {
  if (result.status === 'missing') return { lines: ['  Sollwerte: keine Sollwerte (erwartet.json fehlt)'], failures: [] }
  if (result.status === 'invalid')
    return { lines: ['  Sollwerte: erwartet.json fehlerhaft', ...result.errors.map((e) => `    ${e}`)], failures: result.errors }
  const checks = [
    checkPair(result, forward, { pair, direction: FORWARD }),
    checkPair({ status: 'ok', expected: swapExpected(result.expected) }, swapped, { pair, direction: SWAPPED }),
  ]
  return { lines: checks.flatMap((c) => c.lines), failures: checks.flatMap((c) => c.failures) }
}
