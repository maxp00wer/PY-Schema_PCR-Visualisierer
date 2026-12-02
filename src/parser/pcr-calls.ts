import type { Call, Pcr } from '@/model'
import { PCR_CALL_OPERATIONS } from './known-functions'

/**
 * PCR → PCR calls (`PCY`/`GCY`, operand = called PCR) of the given PCRs, from
 * their authoritative lines only (an identically repeated block adds no calls).
 * Fundstelle = the PCR line. Ordered by PCR, then line.
 */
export function detectPcrCalls(pcrs: readonly Pcr[]): Call[] {
  const calls: Call[] = []
  for (const pcr of pcrs) {
    for (const line of pcr.lines) {
      const targets = new Set(
        line.operations.filter((op) => PCR_CALL_OPERATIONS.has(op.name) && op.operand !== '').map((op) => op.operand),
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
