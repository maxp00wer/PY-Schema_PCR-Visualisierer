import type { SchemaLine } from '@/model'

/**
 * Raw schema line in the fixed column layout of PE01 / RPDASC00
 * (line, function, Par1–Par4, execution flag, text), independent of the
 * download variant. SAP identifiers stay unchanged.
 */
export function formatSchemaLine(line: SchemaLine): string {
  return [
    line.lineNo,
    line.function.padEnd(5),
    line.par1.padEnd(4),
    line.par2.padEnd(4),
    line.par3.padEnd(4),
    line.par4.padEnd(4),
    line.deactivated ? '*' : ' ',
    line.text,
  ]
    .join(' ')
    .trimEnd()
}
