import type { SchemaLine } from '@/model'

/**
 * Compact mono label of a schema line: line number, Funktion, Par1–Par4 in their
 * printed column widths, then the text (trailing blanks removed).
 */
export function lineLabel(line: SchemaLine): string {
  const params = [line.par1, line.par2, line.par3, line.par4].map((p) => p.padEnd(4)).join(' ')
  return `${line.lineNo} ${line.function.padEnd(5)} ${params} ${line.text}`.trimEnd()
}
