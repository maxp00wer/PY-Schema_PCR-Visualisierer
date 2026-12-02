import type { Call, Diagnosis, Pcr, Schema, SchemaLine, SourceRef } from '@/model'
import { groupSchemas } from './schema-blocks'
import { splitLines } from './decode'
import { groupPcrs, type BlockBoundary, type PrintedPcrLine } from './pcr-blocks'
import { parsePcrLine } from './pcr-line'
import { isTabSchemaLine, parseFixedSchemaLine, toSchemaLine } from './schema-line'
import { detectSchemaCalls } from './schema-calls'
import { detectPcrCalls } from './pcr-calls'
import { buildBrackets } from './brackets'

/** Everything read from a single export, before it is merged into the Stand. */
export interface ParsedExport {
  readonly fileName: string
  /** Saved as „Text mit Tabulatoren“ (ADR 0002): the export must be rejected. */
  readonly tabVariant: boolean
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
  /**
   * PCR blocks: runs of PCR lines with the same name. Blank, separator and header
   * lines do not end a block (RPDASC00 separates the ESG blocks of a PCR by dashed lines).
   */
  const pcrBlocks: PrintedPcrLine[][] = []
  let pcrBlock: PrintedPcrLine[] | undefined
  /** What was printed between the previous line of the PCR block and the next one. */
  let boundary: BlockBoundary = 'none'
  /** Last schema line, as long as only PCR blocks (or blank/header lines) followed it. */
  let blockCaller: SchemaLine | undefined
  /** Names of the PCR blocks printed directly after a schema line (structural call detection). */
  const followingPcrBlocks = new Map<SchemaLine, string[]>()

  lines.forEach((raw, index) => {
    const source: SourceRef = { fileName, line: index + 1 }
    if (raw.trim() === '') return
    if (SEPARATOR.test(raw)) {
      if (boundary === 'none') boundary = 'separator'
      return
    }
    const previousBlock = pcrBlock
    pcrBlock = undefined

    const header = HEADER.exec(raw)
    if (header) {
      if (!headerSeen) {
        date = header[1]
        title = header[2].trim()
        headerSeen = true
      }
      // A page break does not end a PCR block.
      pcrBlock = previousBlock
      boundary = 'page-break'
      return
    }

    const after = boundary
    boundary = 'none'
    if (isTabSchemaLine(raw)) {
      tabSchemaLineSeen = true
      return
    }
    const fields = parseFixedSchemaLine(raw)
    if (fields) {
      blockCaller = toSchemaLine(fields, raw, source)
      schemaLines.push(blockCaller)
      return
    }

    const pcrLine = parsePcrLine(raw, source, previousBlock?.[0].line.pcr)
    if (pcrLine) {
      if (previousBlock && previousBlock[0].line.pcr === pcrLine.pcr) {
        previousBlock.push({ line: pcrLine, after })
        pcrBlock = previousBlock
      } else {
        pcrBlock = [{ line: pcrLine, after: 'none' }]
        pcrBlocks.push(pcrBlock)
        if (blockCaller) followingPcrBlocks.set(blockCaller, [...(followingPcrBlocks.get(blockCaller) ?? []), pcrLine.pcr])
      }
      return
    }

    blockCaller = undefined
    diagnoses.push({ kind: 'unknown-line', severity: 'info', sources: [source], text: raw })
  })

  const pcrs = groupPcrs(pcrBlocks)
  const grouped = groupSchemas(schemaLines)
  const schemas = grouped.schemas.map((schema) => {
    const { brackets, diagnoses: bracketDiagnoses } = buildBrackets(schema.name, schema.lines)
    diagnoses.push(...bracketDiagnoses)
    return { ...schema, brackets }
  })

  // Calls only from the authoritative occurrence of a schema (a repetition adds none).
  const authoritativeLines = new Set([...grouped.authoritative].map((l) => l.source.line))
  const schemaCalls = detectSchemaCalls(schemaLines, followingPcrBlocks).filter((c) =>
    authoritativeLines.has(c.source.line),
  )

  return {
    fileName,
    tabVariant: tabSchemaLineSeen,
    date,
    title,
    lineCount: lines.length,
    schemas,
    pcrs: pcrs.pcrs,
    calls: inFileOrder([...schemaCalls, ...detectPcrCalls(pcrs.pcrs)]),
    diagnoses: [...diagnoses, ...grouped.diagnoses, ...pcrs.diagnoses],
  }
}

/** Calls ordered by their Fundstelle (stable: calls of the same line keep their order). */
function inFileOrder(calls: readonly Call[]): Call[] {
  return [...calls].sort((a, b) => a.source.line - b.source.line)
}
