import { createContext, useContext } from 'react'

/** What the PCR-Ansicht needs to know about called PCRs: whether they exist in the Stand, and what a click does. */
export interface PcrRefs {
  /** True if the PCR is not in the Stand (fehlendes Objekt). */
  readonly isMissing: (name: string) => boolean
  /** Click on a reference (hook for the jump in #49); without it, the reference does nothing. */
  readonly onOpen?: (name: string) => void
}

export const PcrRefsContext = createContext<PcrRefs>({ isMissing: () => false })

export const usePcrRefs = () => useContext(PcrRefsContext)
