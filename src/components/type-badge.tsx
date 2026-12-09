import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { de } from '@/i18n/de'

export type BadgeType = keyof typeof de.badges

const COLORS: Record<BadgeType, string> = {
  schema: 'border-el-schema text-el-schema bg-el-schema/10',
  subSchema: 'border-dashed border-el-schema text-el-schema bg-el-schema/10',
  pcr: 'border-el-pcr text-el-pcr bg-el-pcr/10',
  function: 'border-el-function text-el-function bg-el-function/10',
  operation: 'border-el-operation text-el-operation bg-el-operation/10',
  wageType: 'border-el-wagetype text-el-wagetype bg-el-wagetype/10',
}

/** Element-type badge: colour plus short code (SCH, USC, PCR …), see docs/design-system.md. */
export function TypeBadge({ type, className }: { type: BadgeType; className?: string }) {
  const { short, long } = de.badges[type]
  return (
    <Badge
      variant="outline"
      title={long}
      className={cn('rounded-sm px-1 font-mono text-xs leading-none', COLORS[type], className)}
    >
      {short}
    </Badge>
  )
}
