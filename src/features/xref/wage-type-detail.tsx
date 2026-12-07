import { Info } from 'lucide-react'
import { TypeBadge } from '@/components/type-badge'
import { DetailHeader } from '@/features/import/detail-rows'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import { HitSection } from './hit-groups'
import { useToggledGroups } from './use-toggled-groups'
import { type HitList, wageTypeHits } from './xref'

type Role = 'processed' | 'generated'

/**
 * Lohnarten-Detailansicht: Badge LA, Kopfzahlen, the fixed hint on `****`/`ADDWT *` and the Fundstellen per Rolle,
 * grouped per PCR. All groups start expanded or collapsed together (50-Zeilen-Regel); collapsed groups render no rows.
 * Reads the Stand on every render, so an added export shows at once.
 */
export function WageTypeDetail({ stand, wageType }: { stand: Stand; wageType: string }) {
  const hits = wageTypeHits(stand, wageType)
  /** Groups (`role:pcr`) the user toggled away from the Startzustand. */
  const [toggled, toggle] = useToggledGroups()
  const section = (role: Role, list: HitList) => (
    <HitSection
      title={de.xref[role]}
      list={list}
      isOpen={(group) => hits.expanded !== toggled.has(`${role}:${group.pcr}`)}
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
