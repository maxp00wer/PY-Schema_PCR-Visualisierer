import { cn } from '@/lib/utils'
import { de } from '@/i18n/de'

export type BadgeType = keyof typeof de.badges

const COLORS: Record<BadgeType, string> = {
  schema: 'border-el-schema text-el-schema bg-el-schema/10',
  subSchema: 'border-dashed border-el-schema text-el-schema bg-el-schema/10',
  pcr: 'border-el-pcr text-el-pcr bg-el-pcr/10',
}

/** Element-type badge: colour plus short code (SCH, USC, PCR …), see docs/design-system.md. */
export function TypeBadge({ type, className }: { type: BadgeType; className?: string }) {
  const { short, long } = de.badges[type]
  return (
    <span
      title={long}
      className={cn(
        'inline-flex h-4 shrink-0 items-center rounded-sm border px-1 font-mono text-[10px] font-medium leading-none',
        COLORS[type],
        className,
      )}
    >
      {short}
    </span>
  )
}
