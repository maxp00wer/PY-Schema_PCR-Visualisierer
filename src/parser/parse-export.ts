import type { Call, Diagnosis, DownloadVariant, Pcr, PcrLine, Schema, SchemaLine, SourceRef } from '@/model'
import { splitLines } from './decode'
import { groupPcrs } from './pcr-blocks'
import { parsePcrLine } from './pcr-line'
import { parseFixedSchemaLine, parseTabSchemaLine, toSchemaLine } from './schema-line'
import { detectSchemaCalls } from './schema-calls'
import { detectPcrCalls } from './pcr-calls'
import { buildBrackets } from './brackets'

/** Everything read from a single export, before it is merged into the Stand. */
export interface ParsedExport {
  readonly fileName: string
  readonly variant: DownloadVariant
  readonly date: string
  readonly title: string
  readonly lineCount: number
  /** Schemas of this export, in order of first appearance. */
  readonly schemas: readonly Schema[]
  readonly pcrs: readonly Pcr[]
  /** Calls found in this export, in file order. */
  readonly calls: readonly Call[]
  readonly diagnoses: readonly Diagnosis[]
}

/** List header: date, title, page number, e.g. `01.10.2026   Schemen drucken   1`. */
const HEADER = /^\s*(\d{2}\.\d{2}\.\d{4})\s+(.*?)\s+\d+\s*$/
const SEPARATOR = /^\s*-+\s*$/

/** Reads the decoded text of one export into a ParsedExport. Never throws. */
export function parseExport(fileName: string, text: string): ParsedExport {
  const lines = splitLines(text)
  let date = ''
  let title = ''
  let headerSeen = false
  const schemaLines: SchemaLine[] = []
  const diagnoses: Diagnosis[] = []
  let tabSchemaLineSeen = false
  /** PCR blocks: runs of consecutive PCR lines with the same name. */
  const pcrBlocks: PcrLine[][] = []
  let pcrBlock: PcrLine[] | undefined
  /** Last schema line, as long as only PCR blocks (or blank/header lines) followed it. */
  let blockCaller: SchemaLine | undefined
  /** Names of the PCR blocks printed directly after a schema line (structural call detection). */
  const followingPcrBlocks = new Map<SchemaLine, string[]>()

  lines.forEach((raw, index) => {
    const source: SourceRef = { fileName, line: index + 1 }
    const previousBlock = pcrBlock
    pcrBlock = undefined
    if (raw.trim() === '' || SEPARATOR.test(raw)) return

    const header = HEADER.exec(raw)
    if (header) {
      if (!headerSeen) {
        date = header[1]
        title = header[2].trim()
        headerSeen = true
      }
      return
    }

    const tabFields = parseTabSchemaLine(raw)
    if (tabFields) tabSchemaLineSeen = true
    const fields = tabFields ?? parseFixedSchemaLine(raw)
    if (fields) {
      blockCaller = toSchemaLine(fields, raw, source)
      schemaLines.push(blockCaller)
      return
    }

    const pcrLine = parsePcrLine(raw, source)
    if (pcrLine) {
      if (previousBlock && previousBlock[0].pcr === pcrLine.pcr) {
        previousBlock.push(pcrLine)
        pcrBlock = previousBlock
      } else {
        pcrBlock = [pcrLine]
        pcrBlocks.push(pcrBlock)
        if (blockCaller) followingPcrBlocks.set(blockCaller, [...(followingPcrBlocks.get(blockCaller) ?? []), pcrLine.pcr])
      }
      return
    }

    blockCaller = undefined
    diagnoses.push({ kind: 'unknown-line', severity: 'info', sources: [source], text: raw })
  })

  const pcrs = groupPcrs(pcrBlocks)
  const schemas = groupSchemas(schemaLines).map((schema) => {
    const { brackets, diagnoses: bracketDiagnoses } = buildBrackets(schema.name, schema.lines)
    diagnoses.push(...bracketDiagnoses)
    return { ...schema, brackets }
  })

  return {
    fileName,
    // Download variant per file: schema lines with tabs → „Text mit Tabulatoren“, else „unkonvertiert“.
    variant: tabSchemaLineSeen ? 'tab' : 'fixed',
    date,
    title,
    lineCount: lines.length,
    schemas,
    pcrs: pcrs.pcrs,
    calls: inFileOrder([...detectSchemaCalls(schemaLines, followingPcrBlocks), ...detectPcrCalls(pcrs.pcrs)]),
    diagnoses: [...diagnoses, ...pcrs.diagnoses],
  }
}

/** Collects schema lines per schema name (not by position in the file). */
function groupSchemas(lines: readonly SchemaLine[]): Schema[] {
  const byName = new Map<string, SchemaLine[]>()
  for (const line of lines) {
    const bucket = byName.get(line.schema)
    if (bucket) bucket.push(line)
    else byName.set(line.schema, [line])
  }
  return [...byName].map(([name, schemaLines]) => ({
    name,
    text: schemaLines.find((l) => l.text !== '')?.text ?? '',
    lines: schemaLines,
    brackets: [],
    source: schemaLines[0].source,
    occurrences: [schemaLines[0].source],
  }))
}

/** Calls ordered by their Fundstelle (stable: calls of the same line keep their order). */
function inFileOrder(calls: readonly Call[]): Call[] {
  return [...calls].sort((a, b) => a.source.line - b.source.line)
}
