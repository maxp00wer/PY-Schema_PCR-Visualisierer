/**
 * Feste Sollwerte der Dokumentation (`fixtures/private/dokumentation/erwartet.json`) for `npm run accept:real`
 * (PROJ-6): Dateiname des Exports → Name des Startobjekts → the counts of `DocumentCounts`. They guard against the
 * Dokument and the independently counted Aufrufhülle following the same wrong rule. Pure apart from the reading.
 */
import { existsSync, readFileSync } from 'node:fs'
import type { StartObject } from '@/features/documentation'
import type { Stand } from '@/model'
import { COUNT_KEYS, type DocumentCounts } from './documentation-balance'

/** Export file name → Startobjekt → Sollwerte. */
export type DocumentationExpected = Readonly<Record<string, Readonly<Record<string, DocumentCounts>>>>

export type DocumentationExpectedResult =
  | { readonly status: 'ok'; readonly expected: DocumentationExpected }
  | { readonly status: 'missing' }
  | { readonly status: 'invalid'; readonly errors: readonly string[] }

/** The path as named in the console, relative to `fixtures/private/`. */
export const EXPECTED_FILE = 'dokumentation/erwartet.json'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Parses the text of the file; `file` names it in the errors, which also name export, Startobjekt and key. */
export function parseDocumentationExpected(text: string, file: string): DocumentationExpectedResult {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    return { status: 'invalid', errors: [`${file}: kein gültiges JSON (${(error as Error).message})`] }
  }
  const errors: string[] = []
  const object = (v: unknown, where: string): v is Record<string, unknown> => {
    if (isRecord(v)) return true
    errors.push(`${where}: muss ein Objekt sein, ist ${JSON.stringify(v)}`)
    return false
  }
  if (object(value, 'oberste Ebene'))
    for (const [exportName, starts] of Object.entries(value)) {
      if (!object(starts, exportName)) continue
      for (const [start, counts] of Object.entries(starts)) {
        const where = `${exportName} › ${start}`
        if (!object(counts, where)) continue
        for (const key of COUNT_KEYS) {
          if (!(key in counts)) errors.push(`${where} › ${key}: Schlüssel fehlt`)
          else if (!(typeof counts[key] === 'number' && Number.isInteger(counts[key]) && counts[key] >= 0))
            errors.push(`${where} › ${key}: muss eine ganze Zahl ab 0 sein, ist ${JSON.stringify(counts[key])}`)
        }
        for (const key of Object.keys(counts))
          if (!(COUNT_KEYS as readonly string[]).includes(key)) errors.push(`${where} › ${key}: unbekannter Schlüssel`)
      }
    }
  if (errors.length > 0) return { status: 'invalid', errors: errors.map((e) => `${file}: ${e}`) }
  return { status: 'ok', expected: value as DocumentationExpected }
}

/** Reads the file at `path`; no file is no error (the Dokumentation is checked without Sollwerte). */
export function readDocumentationExpected(path: string): DocumentationExpectedResult {
  if (!existsSync(path)) return { status: 'missing' }
  return parseDocumentationExpected(readFileSync(path, 'utf8'), path)
}

/** The Sollwerte of one export; file names compared in Unicode NFC (macOS writes them decomposed). */
const entryOf = (expected: DocumentationExpected, exportName: string) =>
  Object.entries(expected).find(([file]) => file.normalize('NFC') === exportName.normalize('NFC'))?.[1]

/** Console lines and failures of the run (empty: no failure). */
export interface ExpectedCheck {
  readonly lines: readonly string[]
  readonly failures: readonly string[]
}

const without = (reason: string): ExpectedCheck => ({ lines: [`  Sollwerte: ⚠ ohne Sollwerte geprüft (${reason})`], failures: [] })

/**
 * Checks the counts of the Dokumentation of `start` in `exportName` against the Sollwerte: every Abweichung is a
 * failure naming export, Startobjekt, key, Soll and Ist; an invalid file is a failure; a missing file or entry is
 * none, but the console says clearly that the Dokumentation was checked without Sollwerte.
 */
export function checkDocumentationExpected(
  result: DocumentationExpectedResult,
  exportName: string,
  start: string,
  counts: DocumentCounts,
): ExpectedCheck {
  if (result.status === 'missing') return without(`${EXPECTED_FILE} fehlt`)
  if (result.status === 'invalid')
    return { lines: [`  Sollwerte: ${EXPECTED_FILE} fehlerhaft`, ...result.errors.map((e) => `    ${e}`)], failures: result.errors }
  const entry = entryOf(result.expected, exportName)
  if (!entry) return without(`kein Eintrag für Export ${exportName}`)
  const expected = Object.hasOwn(entry, start) ? entry[start] : undefined
  if (!expected) return without(`kein Eintrag für Startobjekt ${start}`)
  const failures = COUNT_KEYS.filter((key) => expected[key] !== counts[key]).map(
    (key) => `${exportName}, Startobjekt ${start}: ${key} Soll ${expected[key]}, Ist ${counts[key]}`,
  )
  const n = failures.length
  return {
    lines: [`  Sollwerte: ${n === 0 ? 'passend' : `${n} ${n === 1 ? 'Abweichung' : 'Abweichungen'}`}`, ...failures.map((f) => `    ${f}`)],
    failures,
  }
}

/**
 * The Startobjekte `accept:real` documents for one export: every Hauptschema, then every further Startobjekt named
 * in the Sollwerte for this export (a Schema before a PCR of the same name). A name in the Sollwerte that is
 * neither a Schema nor a PCR of the Stand is a failure.
 */
export function startsOf(
  stand: Stand,
  result: DocumentationExpectedResult,
  exportName: string,
): { starts: StartObject[]; failures: string[] } {
  const starts: StartObject[] = stand.mainSchemas.map((name) => ({ kind: 'schema', name }))
  const failures: string[] = []
  const entry = result.status === 'ok' ? entryOf(result.expected, exportName) : undefined
  for (const start of Object.keys(entry ?? {})) {
    if (stand.mainSchemas.includes(start)) continue
    if (stand.schemas.has(start)) starts.push({ kind: 'schema', name: start })
    else if (stand.pcrs.has(start)) starts.push({ kind: 'pcr', name: start })
    else failures.push(`${exportName}, Startobjekt ${start}: weder Schema noch PCR im Stand (${EXPECTED_FILE})`)
  }
  return { starts, failures }
}
