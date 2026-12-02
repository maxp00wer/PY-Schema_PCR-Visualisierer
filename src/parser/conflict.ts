import type { Diagnosis, SourceRef } from '@/model'

/**
 * Diagnosis „Konflikt“: an object (schema, PCR branch) occurs again with
 * differing content. `first` is the authoritative occurrence, `next` the
 * differing one; `text` is the first line of the differing occurrence.
 */
export function conflictDiagnosis(subject: string, first: SourceRef, next: SourceRef, text: string): Diagnosis {
  return { kind: 'conflict', severity: 'warning', sources: [first, next], text, subject }
}
