import { useCallback, useState } from 'react'
import { type Selection, sameSelection } from './selection'

interface Jumped {
  /** What the detail column shows after the jumps (instead of the Detailauswahl). */
  readonly current: Selection
  /** Verlauf: the previously shown selections, last one on top. */
  readonly history: readonly Selection[]
  /** Counts jumps and „Zurück“ so every shown PCR starts fresh (aufgeklappt, „Lesbar“), also the same one again. */
  readonly navigationCount: number
}

/**
 * Verlauf der Detailspalte: jumps to called PCRs change only what the detail column shows, not the Detailauswahl
 * (so neither the overview nor the Diagrammwurzel move). Lives in memory only; `clear` on every change from outside, `restart` when an export is added.
 */
export function useDetailHistory(selection: Selection | undefined) {
  const [jumped, setJumped] = useState<Jumped>()
  const shown = jumped?.current ?? selection

  /** Shows `target` and puts what was shown onto the Verlauf; the Lohnart or Operation already shown adds no entry. */
  const jump = useCallback(
    (target: Selection) =>
      setJumped((prev) => {
        const from = prev?.current ?? selection
        if (from === undefined || ((target.kind === 'wage-type' || target.kind === 'operation') && sameSelection(from, target))) return prev
        return { current: target, history: [...(prev?.history ?? []), from], navigationCount: (prev?.navigationCount ?? 0) + 1 }
      }),
    [selection],
  )

  /** „Zurück“: shows the last entry of the Verlauf again. */
  const back = useCallback(
    () =>
      setJumped((prev) => {
        const last = prev?.history.at(-1)
        if (prev === undefined || last === undefined) return prev
        return { current: last, history: prev.history.slice(0, -1), navigationCount: prev.navigationCount + 1 }
      }),
    [],
  )

  const clear = useCallback(() => setJumped(undefined), [])

  /** New Verlauf, but what is shown stays (adding an export: an open Lohnart shows the new Stand). */
  const restart = useCallback(() => setJumped((prev) => prev && { ...prev, history: [] }), [])

  return {
    shown,
    navigationCount: jumped?.navigationCount ?? 0,
    canGoBack: (jumped?.history.length ?? 0) > 0,
    jump,
    back,
    clear,
    restart,
  }
}
