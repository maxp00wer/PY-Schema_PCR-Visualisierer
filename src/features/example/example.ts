import { callPathKey, type DiagramRoot, type ExpansionState } from '@/features/schema-graph'
import type { ExportFile } from '@/parser'
// Embedded in the build (no request at runtime), so the Beispiel works without a server under any path.
import abrechnung from './beispiel-ZABR.txt?raw'
import abrechnungGeaendert from './beispiel-ZABR-geaendert.txt?raw'

const encoder = new TextEncoder()
/**
 * The files are kept with LF in the repo (easy to edit); the export gets CRLF like a real download. The text stays
 * UTF-8 (which the import reads first) instead of Windows-1252, so the umlauts stay readable in the repo.
 */
const exportOf = (name: string, text: string): ExportFile => ({
  name,
  bytes: encoder.encode(text.replace(/\r?\n/g, '\r\n')),
})

/**
 * The exports of the Beispiel: synthetic RPDASC00 exports in the Druckbild of the Download-Variante
 * „unkonvertiert“ (CRLF, but UTF-8 instead of Windows-1252), customer namespace, everything invented. They go
 * through the gewöhnlichen Import like own files (ADR 0001).
 */
export const EXAMPLE_EXPORTS: readonly ExportFile[] = [exportOf('beispiel-ZABR.txt', abrechnung)]

/**
 * The Vergleichsfassung of the Beispiel for „Beispiel vergleichen“: a changed copy (same Druckbild and encoding) with a
 * changed Schemazeile (ZAUS 003), a changed PCR (ZA01), a new PCR (ZZ04) and a removed one (ZZ03).
 */
export const EXAMPLE_COMPARE_EXPORTS: readonly ExportFile[] = [
  exportOf('beispiel-ZABR-geaendert.txt', abrechnungGeaendert),
]

const filesOf = (exports: readonly ExportFile[]): File[] =>
  exports.map((file) => new File([file.bytes as Uint8Array<ArrayBuffer>], file.name, { type: 'text/plain' }))

/** The exports of the Beispiel as files for the gewöhnlichen Import (`loadFiles`). */
export const exampleFiles = (): File[] => filesOf(EXAMPLE_EXPORTS)

/** The Vergleichsfassung of the Beispiel as files for the gewöhnlichen Import (`loadFiles`). */
export const exampleCompareFiles = (): File[] => filesOf(EXAMPLE_COMPARE_EXPORTS)

/**
 * How the Beispiel opens: the diagram of its Hauptschema with exactly one Unterschema expanded (the Bruttofindung,
 * the most telling one).
 */
export const EXAMPLE_START: { readonly root: DiagramRoot; readonly expanded: ExpansionState } = {
  root: { kind: 'schema', name: 'ZABR' },
  expanded: new Set([
    callPathKey([{ from: { kind: 'schema-line', schema: 'ZABR', lineNo: '006' }, to: { kind: 'schema', name: 'ZBRU' } }]),
  ]),
}
