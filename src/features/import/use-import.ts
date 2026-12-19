import { useState } from 'react'
import { toast } from 'sonner'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import { exampleCompareFiles, exampleFiles } from '@/features/example/example'
import { loadFiles, type FileOutcome } from './load-files'
import { createStands, initialStands, type Stands } from './stands'

export type { LoadTarget } from './stands'

/** One error toast per rejected file and a summary toast if anything was accepted (same for every target Stand). */
function report(outcomes: readonly FileOutcome[], stand: Stand) {
  for (const { fileName, result } of outcomes) {
    if (result.status === 'rejected') {
      toast.error(de.import.rejected(fileName), { description: de.import.reasons[result.reason] })
    } else if (result.status === 'read-error') {
      toast.error(de.import.rejected(fileName), { description: de.import.readError })
    }
  }
  if (outcomes.some((o) => o.result.status === 'accepted')) {
    toast.success(
      de.import.summary({
        exports: stand.exports.length,
        schemas: stand.schemas.size,
        pcrs: stand.pcrs.size,
        diagnoses: stand.diagnoses.length,
      }),
    )
  }
}

/**
 * Holds the Stand (and during a Vergleich the Vergleichsstand) in React state (never persisted) and adds files
 * to them, reporting a summary toast and one error toast per rejected file. Loads run one after another.
 */
export function useImport() {
  const [stands, setStands] = useState<Stands>(initialStands)
  const [actions] = useState(() => createStands(loadFiles, setStands, report, stands))
  const { addFiles, compareWith, swap, endComparison, reset } = actions
  const [loadExample] = useState(() => () => actions.loadExample(exampleFiles()))
  const [compareExample] = useState(() => () => actions.compareExample(exampleCompareFiles()))
  return {
    stand: stands.stand,
    compare: stands.compare,
    /** The loaded Stand is the Beispiel. */
    example: stands.example,
    addFiles,
    compareWith,
    loadExample,
    /** „Beispiel vergleichen“: the Vergleichsfassung of the Beispiel becomes the Vergleichsstand. */
    compareExample,
    swap,
    endComparison,
    reset,
  }
}
