import type { Operation, PcrLine, PcrLineType, SourceRef } from '@/model'
import { OPERATIONS } from './operations'

/**
 * PCR-Zeile (raw T52C5 record, fixed width, 0-based):
 * name 0–3, ESG 4, wage type 5–8, variable key 9–16, sequence number 17,
 * line type 18, operations from 19 in fields of 10 characters.
 */
const PCR_LINE = /^[^\s\t][^\t]{3}[A-Za-z0-9* ][^\t]{4}[^\t]{8}[ 0-9A-Z][ DPZ][^\t]*$/
/**
 * Short PCR line: ends before the line type (column 18), i.e. without
 * operations, e.g. `DOV34*****` or `XW3 ******`. Stricter than the full raster
 * so that short foreign text stays an unknown line: name of up to 4 characters
 * (no `*`, padded with trailing blanks), ESG (may be blank, as in the full
 * raster) and wage type (upper case, digits, `*`, `/`), at most variable key and
 * sequence number, no lower-case letters. It is only read in PCR context, see
 * {@link parsePcrLine}.
 */
const SHORT_PCR_LINE = /^(?:[^\s*]{4}|[^\s*]{3} |[^\s*]{2} {2}|[^\s*] {3})[A-Z0-9* ][A-Z0-9*/]{4}[^\ta-z]{0,9}$/
export const OPS_START = 19
const FIELD = 10

/** Operation names, longest first (longest match wins: `ADDWTE` before `ADDWT`). */
const NAMES = OPERATIONS.map((o) => o.name).sort((a, b) => b.length - a.length)

/**
 * Returns the PCR line, or undefined if the line does not fit the PCR raster.
 * A short line (ending before the line type) is only a PCR line in PCR context:
 * `currentPcr`, the name of the PCR whose lines directly precede it (ignoring
 * blank, separator and header lines), must be its name. So short foreign text
 * like `SUMMEN1234` stays an unknown line.
 */
export function parsePcrLine(raw: string, source: SourceRef, currentPcr?: string): PcrLine | undefined {
  const line = raw.trimEnd()
  const fits =
    line.length < OPS_START
      ? SHORT_PCR_LINE.test(line) && line.slice(0, 4).trimEnd() === currentPcr
      : PCR_LINE.test(line)
  if (!fits) return undefined

  const operations: Operation[] = []
  let comment = ''
  for (let pos = OPS_START; pos < line.length; pos += FIELD) {
    const field = line.slice(pos, pos + FIELD)
    // A field starting with a blank or `"` introduces the comment: the rest of the line.
    if (field.startsWith(' ') || field.startsWith('"')) {
      comment = line.slice(pos).replace(/^\s*"/, '').trim()
      break
    }
    // A single `*` directly after the last operation (also in column 80) is no operation; it stays in `raw`.
    if (field === '*' && operations.length > 0) break
    operations.push(parseOperation(field.padEnd(FIELD)))
  }

  return {
    // Short PCR names are padded with blanks (`XW3 `); the name is kept and compared without them.
    pcr: line.slice(0, 4).trimEnd(),
    esg: line[4].trim(),
    wageType: line.slice(5, 9).trim(),
    variableKey: line.slice(9, 17).trim(),
    seqNo: (line[17] ?? '').trim(),
    lineType: (line[18] ?? '').trim() as PcrLineType,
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
