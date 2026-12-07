import { createContext, useContext } from 'react'

/**
 * Verweis-Kontext of the PCR-Ansicht: what it needs to know about called PCRs (whether they exist in the Stand) and
 * what a click on a Verweis (called PCR, Lohnart, Operation) does.
 */
export interface PcrRefs {
  /** True if the PCR is not in the Stand (fehlendes Objekt). */
  readonly isMissing: (name: string) => boolean
  /** Click on a reference (jump to the called PCR); without it, the reference does nothing. */
  readonly onOpen?: (name: string) => void
  /** Click on a Lohnart (wage-type node or generated wage type); without it, Lohnarten stay text. */
  readonly onOpenWageType?: (wageType: string) => void
  /** Click on an Operationsname (raw text for an unknown operation); without it, operation names stay text. */
  readonly onOpenOperation?: (operation: string) => void
}

export const PcrRefsContext = createContext<PcrRefs>({ isMissing: () => false })

export const usePcrRefs = () => useContext(PcrRefsContext)
