import { createContext, useContext } from 'react'

/** What the nodes of a diagram can ask the view to do. */
export interface DiagramActions {
  /** Expands or collapses the occurrence with this key (`DiagramNode.expansionKey`). */
  readonly toggle: (key: string) => void
}

export const DiagramActionsContext = createContext<DiagramActions>({ toggle: () => {} })

export const useDiagramActions = () => useContext(DiagramActionsContext)
