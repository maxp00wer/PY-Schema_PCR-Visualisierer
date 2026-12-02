import type { Stand } from '@/model'
import { addExport, MAX_EXPORT_BYTES, type AddExportResult } from '@/parser'

export interface FileOutcome {
  readonly fileName: string
  readonly result: AddExportResult | { readonly status: 'read-error' }
}

/**
 * Adds the files one after another, in selection order, to the Stand.
 * Rejected files leave the Stand unchanged; the others are still added.
 * Files are read locally via the File API, nothing leaves the browser.
 */
export async function loadFiles(
  stand: Stand,
  files: readonly File[],
): Promise<{ stand: Stand; outcomes: FileOutcome[] }> {
  let current = stand
  const outcomes: FileOutcome[] = []
  for (const file of files) {
    // Checked before reading, so a huge file never ends up in memory.
    if (file.size > MAX_EXPORT_BYTES) {
      outcomes.push({ fileName: file.name, result: { status: 'rejected', reason: 'too-large' } })
      continue
    }
    let bytes: Uint8Array
    try {
      bytes = new Uint8Array(await file.arrayBuffer())
    } catch {
      outcomes.push({ fileName: file.name, result: { status: 'read-error' } })
      continue
    }
    const result = addExport(current, { name: file.name, bytes })
    if (result.status === 'accepted') current = result.stand
    outcomes.push({ fileName: file.name, result })
  }
  return { stand: current, outcomes }
}
