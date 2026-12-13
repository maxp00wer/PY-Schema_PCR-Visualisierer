import { useEffect, useRef } from 'react'
import { Badge } from '@/components/ui/badge'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { Diagnosis, DiagnosisKind, Stand } from '@/model'

const KINDS = Object.keys(de.diagnosisKinds) as DiagnosisKind[]

/** Centre: all diagnoses of the Stand, grouped by kind (fixed order), each with kind, Fundstellen and original line. */
export function DiagnosesList({
  stand,
  current,
  title = de.diagnoses.title,
}: {
  stand: Stand
  current: number | undefined
  /** Heading; during a Vergleich it names the Stand. */
  title?: string
}) {
  const entries = stand.diagnoses.map((diagnosis, index) => ({ diagnosis, index }))
  const groups = KINDS.map((kind) => ({ kind, entries: entries.filter((e) => e.diagnosis.kind === kind) })).filter(
    (g) => g.entries.length > 0,
  )

  return (
    <section aria-label={de.diagnoses.label} className="flex w-full max-w-4xl flex-col gap-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {groups.length === 0 && <p className="text-sm text-muted-foreground">{de.diagnoses.none}</p>}
      {groups.map(({ kind, entries: groupEntries }) => {
        const headingId = `diagnoses-${kind}`
        return (
          <section key={kind} aria-labelledby={headingId} className="flex flex-col gap-1.5">
            <h3 id={headingId} className="text-sm font-medium">
              {de.diagnoses.group(de.diagnosisKinds[kind], groupEntries.length)}
            </h3>
            <ul aria-label={de.diagnosisKinds[kind]} className="flex flex-col divide-y rounded-md border">
              {groupEntries.map(({ diagnosis, index }) => (
                <DiagnosisEntry key={index} diagnosis={diagnosis} current={index === current} />
              ))}
            </ul>
          </section>
        )
      })}
    </section>
  )
}

function DiagnosisEntry({ diagnosis, current }: { diagnosis: Diagnosis; current: boolean }) {
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (current) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [current])

  return (
    <li
      ref={ref}
      aria-current={current || undefined}
      className={cn('flex min-w-0 flex-col gap-1 px-3 py-2', current && 'bg-accent text-accent-foreground')}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium">{de.diagnosisKinds[diagnosis.kind]}</span>
        <Badge
          variant="outline"
          className={cn(diagnosis.severity === 'warning' && 'border-warning')}
        >
          {de.diagnosisSeverity[diagnosis.severity]}
        </Badge>
        {diagnosis.subject && <span className="font-mono text-[13px]">{diagnosis.subject}</span>}
        <span className="ml-auto flex flex-wrap gap-x-3 font-mono text-muted-foreground">
          {diagnosis.sources.map((s) => (
            <span key={`${s.fileName}:${s.line}`}>{de.detail.sourceRef(s.fileName, s.line)}</span>
          ))}
        </span>
      </div>
      <code className="overflow-x-auto font-mono text-[13px] whitespace-pre">{diagnosis.text.trimEnd()}</code>
    </li>
  )
}
