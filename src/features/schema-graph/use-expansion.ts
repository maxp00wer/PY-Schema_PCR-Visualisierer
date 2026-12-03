import { useCallback, useState } from 'react'
import { NOTHING_EXPANDED, rootKey } from './expansion'
import type { DiagramRoot, ExpansionState } from './types'

/**
 * Klappzustand per Diagrammwurzel, kept in memory for the session: it survives
 * switching to another root and back (and adding exports, since it is addressed
 * by Aufrufpfad, not by Stand). `clear` drops the Klappzustand of all diagrams.
 */
export function useExpansionStates() {
  const [states, setStates] = useState<ReadonlyMap<string, ExpansionState>>(() => new Map())

  const expansionOf = useCallback((root: DiagramRoot) => states.get(rootKey(root)) ?? NOTHING_EXPANDED, [states])

  /** Changes the Klappzustand of one root (e.g. with `toggleExpansion`). */
  const updateExpansion = useCallback((root: DiagramRoot, update: (state: ExpansionState) => ExpansionState) => {
    setStates((prev) => new Map(prev).set(rootKey(root), update(prev.get(rootKey(root)) ?? NOTHING_EXPANDED)))
  }, [])

  const clear = useCallback(() => setStates(new Map()), [])

  return { expansionOf, updateExpansion, clear }
}
