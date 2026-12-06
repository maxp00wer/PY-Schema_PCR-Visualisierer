import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { usePcrRefs } from './pcr-refs'

/**
 * A Lohnart in the PCR-Ansicht in the wage-type colour: a focusable Verweis (button, opens its Fundstellen) when the
 * Verweis-Kontext has `onOpenWageType`, else plain text.
 */
export function WageTypeRef({ wageType, className }: { wageType: string; className?: string }) {
  const { onOpenWageType } = usePcrRefs()
  if (!onOpenWageType) return <span className={cn('text-el-wagetype', className)}>{wageType}</span>
  return (
    <button
      type="button"
      title={de.pcrView.openWageType}
      onClick={() => onOpenWageType(wageType)}
      className={cn(
        'rounded-sm font-mono text-el-wagetype underline decoration-dotted underline-offset-2 outline-none hover:decoration-solid focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      {wageType}
    </button>
  )
}
