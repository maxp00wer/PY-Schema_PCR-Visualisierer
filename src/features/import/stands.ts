import { emptyStand, type Stand } from '@/model'
import type { FileOutcome, loadFiles } from './load-files'

/** The Stände of the app: the loaded Stand and, during a Vergleich, the Vergleichsstand. */
export interface Stands {
  /** The loaded Stand; the Ausgangsstand during a Vergleich. */
  readonly stand: Stand
  /** Vergleichsstand; set only during a Vergleich. */
  readonly compare?: Stand
  /**
   * The Stände are the Beispiel (mitgelieferte, frei erfundene Exporte): shown with „Beispieldaten“. False for a Stand
   * from own exports; an empty Stand is never the Beispiel.
   */
  readonly example: boolean
}

/** The Stände at the start and after „Neu beginnen“: an empty Stand, no Vergleich, not the Beispiel. */
export const initialStands = (): Stands => ({ stand: emptyStand(), example: false })

/** Target Stand of a load: the loaded Stand (Ausgangsstand) or the Vergleichsstand. */
export type LoadTarget = 'base' | 'compare'

/** Adds files to a Stand (`loadFiles`). */
export type Load = typeof loadFiles

/**
 * The Stände and what changes them. Loads run one after another; the other actions apply at once, also while a file
 * is still loading. A load adds its files to the Stand chosen when they were added, wherever that Stand is by then
 * (after „Tauschen“ on the other side); if that Stand is gone („Vergleich beenden“, „Neu beginnen“), the files go
 * nowhere.
 */
export function createStands(
  load: Load,
  onChange: (stands: Stands) => void,
  report: (outcomes: readonly FileOutcome[], stand: Stand) => void,
  initial: Stands = initialStands(),
) {
  let current = initial
  let queue = Promise.resolve()
  /** Number of „Tauschen“ so far. */
  let swaps = 0
  /** The Stand of the Beispiel as loaded (unchanged while the Beispiel is loaded: own files replace it). */
  let example: Stand | undefined

  const update = (next: Stands) => {
    current = next
    onChange(next)
  }
  const enqueue = (task: () => Promise<void>) => {
    queue = queue.then(task)
  }
  /**
   * Own files while the Beispiel is loaded (also during the Beispielvergleich): they form a new, gewöhnlichen Stand
   * on their own, as if starting afresh, instead of joining the Beispiel. Replaced only if at least one export was
   * accepted and the Beispiel is still loaded („Neu beginnen“ in the meantime drops the files); otherwise the
   * Beispiel stays.
   */
  const replaceExample = async (files: readonly File[]) => {
    const { stand: next, outcomes } = await load(emptyStand(), files)
    if (current.example && outcomes.some((o) => o.result.status === 'accepted')) update({ stand: next, example: false })
    report(outcomes, next)
  }

  return {
    current: () => current,

    /**
     * Adds files to the loaded Stand, or during a Vergleich to the chosen Stand. Own files replace the Beispiel
     * (`replaceExample`).
     */
    addFiles(files: readonly File[], target: LoadTarget = 'base') {
      const asked = swaps
      /** Where the chosen Stand is now: on the other side after each „Tauschen“ since the files were added. */
      const side = (): 'stand' | 'compare' => ((target === 'compare') === ((swaps - asked) % 2 === 0) ? 'compare' : 'stand')
      enqueue(async () => {
        if (current.example) return replaceExample(files)
        const into = current[side()]
        // The Vergleich ended before the load started: the files go nowhere.
        if (!into) return
        const { stand: next, outcomes } = await load(into, files)
        // Only if the chosen Stand still exists (not ended by „Vergleich beenden“ or „Neu beginnen“).
        const now = side()
        if (current[now] === into) update(now === 'stand' ? { ...current, stand: next } : { ...current, compare: next })
        report(outcomes, next)
      })
    },

    /**
     * „Vergleichen mit …“: loads the files into a new, empty Vergleichsstand. The Vergleich starts only if at least
     * one export was accepted; otherwise the app stays in the gewohnten Stand. With the Beispiel loaded no Vergleich
     * starts: the files replace the Beispiel (`replaceExample`).
     */
    compareWith(files: readonly File[]) {
      enqueue(async () => {
        if (current.example) return replaceExample(files)
        const { stand: next, outcomes } = await load(emptyStand(), files)
        if (outcomes.some((o) => o.result.status === 'accepted')) update({ ...current, compare: next })
        report(outcomes, next)
      })
    },

    /**
     * „Beispiel laden“: the exports of the Beispiel go through the gewöhnlichen Import into a new Stand that is marked
     * as the Beispiel (only if at least one export was accepted).
     */
    loadExample(files: readonly File[]) {
      enqueue(async () => {
        const { stand: next, outcomes } = await load(emptyStand(), files)
        if (outcomes.some((o) => o.result.status === 'accepted')) {
          example = next
          update({ stand: next, example: true })
        }
        report(outcomes, next)
      })
    },

    /**
     * „Beispiel vergleichen“: the Vergleichsfassung of the Beispiel goes through the gewöhnlichen Import into a new
     * Vergleichsstand and starts the gewöhnlichen Vergleich; the Stände stay the Beispiel. Only while the Beispiel is
     * loaded without a Vergleich (never against an own Stand), and only if at least one export was accepted.
     */
    compareExample(files: readonly File[]) {
      enqueue(async () => {
        if (!current.example || current.compare) return
        const { stand: next, outcomes } = await load(emptyStand(), files)
        if (current.example && !current.compare && outcomes.some((o) => o.result.status === 'accepted'))
          update({ ...current, compare: next })
        report(outcomes, next)
      })
    },

    /**
     * „Vergleich beenden“: drops the Vergleichsstand. The Beispielvergleich always returns to the Beispiel, also after
     * „Tauschen“ (so „Beispiel vergleichen“ compares it with its Vergleichsfassung again).
     */
    endComparison: () =>
      update({ stand: current.example && example ? example : current.stand, example: current.example }),

    /** „Tauschen“: the Vergleichsstand becomes the Ausgangsstand and vice versa. */
    swap() {
      const { stand, compare } = current
      if (!compare) return
      swaps++
      update({ ...current, stand: compare, compare: stand })
    },

    /** „Neu beginnen“: empties the Stand (and the Vergleichsstand, which ends the Vergleich). */
    reset: () => update(initialStands()),
  }
}
