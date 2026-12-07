import type { ReactNode } from 'react'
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
    <button
      type="button"
      title={de.pcrView.openOperation}
      onClick={() => onOpenOperation(operation)}
      className="rounded-sm font-mono underline decoration-dotted underline-offset-2 outline-none hover:decoration-solid focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </button>
  )
}
