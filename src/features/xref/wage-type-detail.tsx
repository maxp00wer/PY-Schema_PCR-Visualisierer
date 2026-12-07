import { Info } from 'lucide-react'
import { TypeBadge } from '@/components/type-badge'
import { DetailHeader } from '@/features/import/detail-rows'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import type { Selection } from '@/features/import/selection'
import { HitSection } from './hit-groups'
import { useToggledGroups } from './use-toggled-groups'
import { type HitList, wageTypeHits } from './xref'

type Role = 'processed' | 'generated'

/**
 * Lohnarten-Detailansicht: Badge LA, Kopfzahlen, the fixed hint on `****`/`ADDWT *` and the Fundstellen per Rolle,
 * grouped per PCR. All groups start expanded or collapsed together (50-Zeilen-Regel, decided when the list opens); collapsed groups render no rows.
 * Reads the Stand on every render, so an added export shows at once.
 */
export function WageTypeDetail({
  stand,
  wageType,
  onJump,
}: {
  stand: Stand
  wageType: string
  /** Jump from a group's PCR name or a Fundstelle to the PCR; without it, both stay text. */
  onJump?: (target: Selection) => void
}) {
  const hits = wageTypeHits(stand, wageType)
  /** Open state of the groups (`role:pcr`): Startzustand from when the list opened, plus the user's toggles. */
  const [isOpen, toggle] = useToggledGroups(hits.expanded)
  const section = (role: Role, list: HitList) => (
    <HitSection
      title={de.xref[role]}
      list={list}
      isOpen={(group) => isOpen(`${role}:${group.pcr}`)}
      onJump={onJump}
      onToggle={(group) => toggle(`${role}:${group.pcr}`)}
    />
  )
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type="wageType" />}
        name={wageType}
        text=""
        meta={de.xref.wageTypeCounts(hits.processed.pcrCount, hits.generated.pcrCount)}
      />
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info aria-hidden className="mt-px size-3.5 shrink-0" />
        {de.xref.wageTypeHint}
      </p>
      {section('processed', hits.processed)}
      {section('generated', hits.generated)}
    </section>
  )
}
