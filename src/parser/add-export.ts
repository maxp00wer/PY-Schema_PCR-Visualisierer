import type { Diagnosis, Stand } from '@/model'
import { decodeExport } from './decode'
import { hashBytes } from './hash'
import { mergeExport } from './merge'
import { parseExport } from './parse-export'

/** A file handed to the import: file name plus raw bytes. */
export interface ExportFile {
  readonly name: string
  readonly bytes: Uint8Array
}

export type RejectReason = 'not-recognized' | 'too-large' | 'already-loaded'

export type AddExportResult =
  | {
      readonly status: 'accepted'
      readonly stand: Stand
      /** Diagnoses produced by this export only. */
      readonly diagnoses: readonly Diagnosis[]
    }
  | { readonly status: 'rejected'; readonly reason: RejectReason }

/** Missing-object diagnoses (derived for the whole Stand) with a caller in this export. */
function missingFrom(stand: Stand, fileName: string): Diagnosis[] {
  return stand.diagnoses.filter(
    (d) => d.kind === 'missing-object' && d.sources.some((s) => s.fileName === fileName),
  )
}

/**
 * „Export zum Stand hinzufügen“ (ADR 0001). Pure: the given Stand is never
 * changed; an accepted export yields a new Stand.
 */
export function addExport(stand: Stand, file: ExportFile): AddExportResult {
  const parsed = parseExport(file.name, decodeExport(file.bytes))
  if (parsed.schemas.length === 0 && parsed.pcrs.length === 0) {
    return { status: 'rejected', reason: 'not-recognized' }
  }
  const next = mergeExport(stand, parsed, hashBytes(file.bytes))
  return { status: 'accepted', stand: next, diagnoses: [...parsed.diagnoses, ...missingFrom(next, file.name)] }
}
