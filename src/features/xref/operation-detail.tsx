import { TypeBadge } from '@/components/type-badge'
import { DetailHeader } from '@/features/import/detail-rows'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import type { Selection } from '@/features/import/selection'
import { HitSection } from './hit-groups'
import { useToggledGroups } from './use-toggled-groups'
import { operationHits } from './xref'

/**
 * Operations-Detailansicht: Badge OP, name, „in X PCRs, Y Zeilen“ (plus „unbekannte Operation“) and the PCR lines with
 * the operation, grouped per PCR. All groups start expanded or collapsed together (50-Zeilen-Regel); collapsed groups
 * render no rows. Reads the Stand on every render, so an added export shows at once.
 */
export function OperationDetail({
  stand,
  operation,
  onJump,
}: {
  stand: Stand
  operation: string
  /** Jump from a group's PCR name or a Fundstelle to the PCR; without it, both stay text. */
  onJump?: (target: Selection) => void
}) {
  const hits = operationHits(stand, operation)
  /** Groups (PCR names) the user toggled away from the Startzustand. */
  const [toggled, toggle] = useToggledGroups()
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <DetailHeader
        badge={<TypeBadge type="operation" />}
        name={operation}
        text={hits.unknown ? de.xref.unknownOperation : ''}
        meta={de.xref.operationCounts(hits.list.pcrCount, hits.list.lineCount)}
      />
      <HitSection
        title={de.xref.operationLines}
        list={hits.list}
        isOpen={(group) => hits.expanded !== toggled.has(group.pcr)}
        onJump={onJump}
      onToggle={(group) => toggle(group.pcr)}
      />
    </section>
  )
}
