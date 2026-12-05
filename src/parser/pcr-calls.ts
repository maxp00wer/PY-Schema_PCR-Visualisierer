import type { Call, Operation, Pcr } from '@/model'
import { PCR_CALL_OPERATIONS } from './known-functions'

/**
 * PCR → PCR calls (`PCY`/`GCY`) of the given PCRs, from their authoritative
 * lines only (an identically repeated block adds no calls).
 * Fundstelle = the PCR line. Ordered by PCR, then line.
 */
export function detectPcrCalls(pcrs: readonly Pcr[]): Call[] {
  const calls: Call[] = []
  for (const pcr of pcrs) {
    for (const line of pcr.lines) {
      const targets = new Set(
        line.operations.map(calledPcr).filter((name) => name !== undefined),
      )
      for (const name of targets) {
        calls.push({
          from: { kind: 'pcr-line', pcr: pcr.name },
          to: { kind: 'pcr', name },
          source: line.source,
          deactivated: false,
        })
      }
    }
  }
  return calls
}

/**
 * Called PCR of a `PCY`/`GCY` field: operation (positions 1–3), flag (4, blank
 * or `G`), PCR name (5–8), suffix (9: blank, `*` or a letter). Only positions
 * 5–8 without trailing blanks name the PCR; flag and suffix stay in `raw`.
 * Undefined for other operations and for a field without a PCR name.
 */
export function calledPcr(op: Operation): string | undefined {
  if (!PCR_CALL_OPERATIONS.has(op.name)) return undefined
  return op.raw.slice(4, 8).trimEnd() || undefined
}
