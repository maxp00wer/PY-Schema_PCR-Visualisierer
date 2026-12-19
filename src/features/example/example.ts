import { callPathKey, type DiagramRoot, type ExpansionState } from '@/features/schema-graph'
import type { ExportFile } from '@/parser'
// Embedded in the build (no request at runtime), so the Beispiel works without a server under any path.
import abrechnung from './beispiel-ZABR.txt?raw'

const encoder = new TextEncoder()
const exportOf = (name: string, text: string): ExportFile => ({ name, bytes: encoder.encode(text) })

/**
 * The exports of the Beispiel: synthetic RPDASC00 exports (Download-Variante „unkonvertiert“, customer namespace,
 * everything invented). They go through the gewöhnlichen Import like own files (ADR 0001).
 */
export const EXAMPLE_EXPORTS: readonly ExportFile[] = [exportOf('beispiel-ZABR.txt', abrechnung)]

/** The exports of the Beispiel as files for the gewöhnlichen Import (`loadFiles`). */
export const exampleFiles = (): File[] =>
  EXAMPLE_EXPORTS.map((file) => new File([file.bytes as Uint8Array<ArrayBuffer>], file.name, { type: 'text/plain' }))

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
