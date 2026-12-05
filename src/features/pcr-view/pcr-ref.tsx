import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { type PcrRefs, PcrRefsContext } from './pcr-refs'

/** Provides `PcrRefs` to all PCR-Verweise of the PCR-Ansicht below it. */
export function PcrRefsProvider({ value, children }: { value: PcrRefs; children: ReactNode }) {
  return <PcrRefsContext value={value}>{children}</PcrRefsContext>
}

/**
 * Verweis on a called PCR (`PCY`/`GCY`): a focusable button with the PCR name in the PCR colour; a missing PCR in the
 * warning colour with warning symbol, tooltip „Fehlende PCR“ and the text alternative „(fehlt)“.
 */
export function PcrRef({ name, missing = false, onClick }: { name: string; missing?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={missing ? de.pcrView.missingPcr : undefined}
      className={cn(
        'inline-flex items-baseline gap-0.5 rounded-sm font-mono font-semibold underline decoration-dotted underline-offset-2 outline-none hover:decoration-solid focus-visible:ring-2 focus-visible:ring-ring',
        missing ? 'text-warning' : 'text-el-pcr',
      )}
    >
      {missing && <TriangleAlert aria-hidden className="size-3 self-center" />}
      {name}
      {missing && <span className="sr-only"> {de.pcrView.missingMarker}</span>}
    </button>
  )
}
