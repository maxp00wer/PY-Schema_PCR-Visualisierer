import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { de } from '@/i18n/de'
import { emptyStand, type Stand } from '@/model'
import { loadFiles, type FileOutcome } from './load-files'

/** The Stände of the app: the loaded Stand and, during a Vergleich, the Vergleichsstand. */
interface Stands {
  /** The loaded Stand; the Ausgangsstand during a Vergleich. */
  readonly stand: Stand
  /** Vergleichsstand; set only during a Vergleich. */
  readonly compare?: Stand
}

/** Target Stand of a load: the loaded Stand (Ausgangsstand) or the Vergleichsstand. */
export type LoadTarget = 'base' | 'compare'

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
  const [stands, setStands] = useState<Stands>(() => ({ stand: emptyStand() }))
  const latest = useRef(stands)
  const queue = useRef(Promise.resolve())

  const update = useCallback((next: Stands) => {
    latest.current = next
    setStands(next)
  }, [])

  /** Adds files to the loaded Stand, or during a Vergleich to the chosen Stand. */
  const addFiles = useCallback((files: readonly File[], target: LoadTarget = 'base') => {
    queue.current = queue.current.then(async () => {
      const current = latest.current
      const into = target === 'compare' && current.compare ? current.compare : current.stand
      const { stand: next, outcomes } = await loadFiles(into, files)
      // The Vergleich may have ended while loading: then the files go nowhere.
      const now = latest.current
      if (target === 'compare' && current.compare) {
        if (now.compare) update({ ...now, compare: next })
      } else {
        update({ ...now, stand: next })
      }
      report(outcomes, next)
    })
  }, [update])

  /**
   * „Vergleichen mit …“: loads the files into a new, empty Vergleichsstand. The Vergleich starts only if at
   * least one export was accepted; otherwise the app stays in the gewohnten Stand.
   */
  const compareWith = useCallback((files: readonly File[]) => {
    queue.current = queue.current.then(async () => {
      const { stand: next, outcomes } = await loadFiles(emptyStand(), files)
      if (outcomes.some((o) => o.result.status === 'accepted')) update({ ...latest.current, compare: next })
      report(outcomes, next)
    })
  }, [update])

  /** „Vergleich beenden“: drops the Vergleichsstand. */
  const endComparison = useCallback(() => update({ stand: latest.current.stand }), [update])

  /** „Tauschen“: the Vergleichsstand becomes the Ausgangsstand and vice versa. */
  const swap = useCallback(() => {
    const { stand, compare } = latest.current
    if (compare) update({ stand: compare, compare: stand })
  }, [update])

  /** „Neu beginnen“: empties the Stand (and the Vergleichsstand, which ends the Vergleich). */
  const reset = useCallback(() => update({ stand: emptyStand() }), [update])

  return { stand: stands.stand, compare: stands.compare, addFiles, compareWith, swap, endComparison, reset }
}
