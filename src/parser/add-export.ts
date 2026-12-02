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

export type RejectReason = 'tab-variant' | 'not-recognized' | 'too-large' | 'already-loaded'

/** Largest accepted export (20 MB). Callers with a File should check its size before reading it. */
export const MAX_EXPORT_BYTES = 20 * 1024 * 1024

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
  if (file.bytes.length > MAX_EXPORT_BYTES) return { status: 'rejected', reason: 'too-large' }
  const hash = hashBytes(file.bytes)
  if (stand.exports.some((e) => e.fileName === file.name && e.hash === hash)) {
    return { status: 'rejected', reason: 'already-loaded' }
  }
  const parsed = parseExport(file.name, decodeExport(file.bytes))
  if (parsed.tabVariant) return { status: 'rejected', reason: 'tab-variant' }
  if (parsed.schemas.length === 0 && parsed.pcrs.length === 0) {
    return { status: 'rejected', reason: 'not-recognized' }
  }
  const merged = mergeExport(stand, parsed, hash)
  return {
    status: 'accepted',
    stand: merged.stand,
    diagnoses: [...merged.diagnoses, ...missingFrom(merged.stand, file.name)],
  }
}
