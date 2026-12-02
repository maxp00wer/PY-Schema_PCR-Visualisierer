import type { Operation, PcrLine, PcrLineType, SourceRef } from '@/model'
import { OPERATIONS } from './operations'

/**
 * PCR-Zeile (raw T52C5 record, fixed width in both download variants, 0-based):
 * name 0–3, ESG 4, wage type 5–8, variable key 9–16, sequence number 17,
 * line type 18, operations from 19 in fields of 10 characters.
 */
const PCR_LINE = /^[^\s\t][^\t]{3}[A-Za-z0-9* ][^\t]{4}[^\t]{8}[ 0-9A-Z][ DPZ][^\t]*$/
const OPS_START = 19
const FIELD = 10

/** Operation names, longest first (longest match wins: `ADDWTE` before `ADDWT`). */
const NAMES = OPERATIONS.map((o) => o.name).sort((a, b) => b.length - a.length)

/** Returns the PCR line, or undefined if the line does not fit the PCR raster. */
export function parsePcrLine(raw: string, source: SourceRef): PcrLine | undefined {
  const line = raw.trimEnd()
  if (line.length < OPS_START || !PCR_LINE.test(line)) return undefined

  const operations: Operation[] = []
  let comment = ''
  for (let pos = OPS_START; pos < line.length; pos += FIELD) {
    const field = line.slice(pos, pos + FIELD)
    // A field starting with a blank or `"` introduces the comment: the rest of the line.
    if (field.startsWith(' ') || field.startsWith('"')) {
      comment = line.slice(pos).replace(/^\s*"/, '').trim()
      break
    }
    operations.push(parseOperation(field.padEnd(FIELD)))
  }

  return {
    pcr: line.slice(0, 4),
    esg: line[4].trim(),
    wageType: line.slice(5, 9).trim(),
    variableKey: line.slice(9, 17).trim(),
    seqNo: line[17].trim(),
    lineType: line[18].trim() as PcrLineType,
    operations,
    comment,
    raw,
    source,
  }
}

/** Splits a 10-character field into operation name and operand (longest match). */
function parseOperation(raw: string): Operation {
  const name = NAMES.find((n) => raw.startsWith(n))
  if (name === undefined) return { name: raw.trim(), operand: '', known: false, raw }
  return { name, operand: raw.slice(name.length).trim(), known: true, raw }
}
