import { useState } from 'react'
import { ChevronRight, Info } from 'lucide-react'
import { TypeBadge } from '@/components/type-badge'
import { DetailHeader, SourceRow } from '@/features/import/detail-rows'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { sourceKey, type Stand } from '@/model'
import { type HitGroup, type HitList, wageTypeHits } from './xref'

type Role = 'processed' | 'generated'

/**
 * Lohnarten-Detailansicht: Badge LA, Kopfzahlen, the fixed hint on `****`/`ADDWT *` and the Fundstellen per Rolle,
 * grouped per PCR. All groups start expanded or collapsed together (50-Zeilen-Regel); collapsed groups render no rows.
 * Reads the Stand on every render, so an added export shows at once.
 */
export function WageTypeDetail({ stand, wageType }: { stand: Stand; wageType: string }) {
  const hits = wageTypeHits(stand, wageType)
  /** Groups (`role:pcr`) the user toggled away from the Startzustand. */
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set())
  const toggle = (key: string) =>
    setToggled((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })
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

function HitSection({
  title,
  list,
  isOpen,
  onToggle,
}: {
  title: string
  list: HitList
  isOpen: (group: HitGroup) => boolean
  onToggle: (group: HitGroup) => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold">{title}</h3>
      {list.groups.length === 0 ? (
        <p className="text-xs text-muted-foreground">{de.xref.none}</p>
      ) : (
        <ul aria-label={title} className="flex flex-col">
          {list.groups.map((group) => (
            <HitGroupItem key={group.pcr} group={group} open={isOpen(group)} onToggle={() => onToggle(group)} />
          ))}
        </ul>
      )}
    </div>
  )
}

/** One PCR group: toggle with PCR name and number of lines, the Zusatz of a muted group, and – if open – its rows. */
function HitGroupItem({ group, open, onToggle }: { group: HitGroup; open: boolean; onToggle: () => void }) {
  const muted = group.state !== 'active'
  const label = de.xref.group(group.pcr, group.hits.length)
  return (
    <li className={cn('flex flex-col', muted && 'text-muted-foreground')}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <button
          type="button"
          aria-expanded={open}
          title={open ? de.pcrView.collapse : de.pcrView.expand}
          onClick={onToggle}
          className="inline-flex items-center gap-1 rounded-sm py-0.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight aria-hidden className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
          <span className="font-mono text-[13px] font-medium">{label}</span>
        </button>
        {group.state !== 'active' && <span className="text-xs">{de.xref.states[group.state]}</span>}
      </div>
      {open && (
        <ul aria-label={label} className="ml-1.5 flex flex-col border-l pl-3">
          {group.hits.map((hit) => (
            <SourceRow key={sourceKey(hit.source)} text={hit.line.raw} source={hit.source} deactivated={muted} />
          ))}
        </ul>
      )}
    </li>
  )
}
