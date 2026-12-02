import type { Diagnosis, DownloadVariant, Pcr, PcrLine, Schema, SchemaLine, SourceRef } from '@/model'
import { splitLines } from './decode'
import { groupPcrs } from './pcr-blocks'
import { parsePcrLine } from './pcr-line'
import { parseFixedSchemaLine, parseTabSchemaLine, toSchemaLine } from './schema-line'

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
      schemaLines.push(toSchemaLine(fields, raw, source))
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
      }
      return
    }

    diagnoses.push({ kind: 'unknown-line', severity: 'info', sources: [source], text: raw })
  })

  const pcrs = groupPcrs(pcrBlocks)
  return {
    fileName,
    // Download variant per file: schema lines with tabs → „Text mit Tabulatoren“, else „unkonvertiert“.
    variant: tabSchemaLineSeen ? 'tab' : 'fixed',
    date,
    title,
    lineCount: lines.length,
    schemas: groupSchemas(schemaLines),
    pcrs: pcrs.pcrs,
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
