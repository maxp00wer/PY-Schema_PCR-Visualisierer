import type { ReactNode } from 'react'
import { LinkButton } from '@/components/link-button'
import { de } from '@/i18n/de'
import { usePcrRefs } from './pcr-refs'

/**
 * An Operationsname in the PCR-Ansicht: a focusable Verweis (button, opens the Operations-Detail of `operation`, its
 * key in the Querverweis-Index) when the Verweis-Kontext has `onOpenOperation`, else plain text. `children` is what is
 * shown (e.g. „?“ plus raw text for an unknown operation).
 */
export function OperationRef({ operation, children }: { operation: string; children: ReactNode }) {
  const { onOpenOperation } = usePcrRefs()
  if (!onOpenOperation) return <>{children}</>
  return (
    <LinkButton title={de.pcrView.openOperation} onClick={() => onOpenOperation(operation)}>
      {children}
    </LinkButton>
  )
}
