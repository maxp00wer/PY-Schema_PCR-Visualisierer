import { useMemo, useState, type ReactNode } from 'react'
import { SourceRow } from '@/features/import/detail-rows'
import {
  CaseLabel,
  ModeToggle,
  OperationBlock,
  PcrRefsProvider,
  Tree,
  TreeItem,
  WageTypeRef,
  type PcrMode,
  type PcrRefs,
} from '@/features/pcr-view'
import { TypeBadge } from '@/components/type-badge'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { ALL_WAGE_TYPES, sourceKey, type Pcr, type PcrCase } from '@/model'
import type { StandSide } from './compare'
import {
  arrangePcrDiff,
  caseDiffPath,
  casesParent,
  collapsedAtStart,
  orderedSubCaseDiffs,
  type ArrangedBranchDiff,
  type ArrangedPcrDiff,
} from './pcr-arrange'
import type { CaseDiff, PcrDiff } from './pcr-diff'
import { ChangeSymbol } from './schema-comparison'
import type { LineChange } from './schema-diff'

const TINT: Record<LineChange, string> = {
  unchanged: '',
  changed: 'bg-diff-changed-tint',
  added: 'bg-diff-added-tint',
  removed: 'bg-diff-removed-tint',
}

/** Verweis-Kontext per side: Verweise of the Ausgangsstand land there, those of the Vergleichsstand there. */
export type SideRefs = Readonly<Record<StandSide, PcrRefs>>

/**
 * Gegenüberstellung of a PCR pair in the detail column: the vereinigte Baum (ESG-Zweig → Lohnart → Fälle) with the
 * building blocks of the PCR-Ansicht. Each Fall carries its Änderungsart as symbol and text; a geänderter Fall shows
 * its Operationsfolge vorher and nachher, abweichende Operationen marked. Unveränderte entries start zugeklappt,
 * geänderte with their ancestors aufgeklappt (below „Entscheidung geändert“ also equal Unterfälle). „Rohzeilen“
 * shows the lines of both Stände.
 */
export function PcrComparison({
  base,
  compare,
  diff,
  refs,
}: {
  base: Pcr
  compare: Pcr
  diff: PcrDiff
  refs: SideRefs
}) {
  const arranged = useMemo(() => arrangePcrDiff(diff), [diff])
  const collapsed = useMemo(() => collapsedAtStart(arranged), [arranged])
  const [mode, setMode] = useState<PcrMode>('readable')
  const { changed, added, removed } = diff.counts
  const t = de.compare.juxtaposition
  return (
    <section aria-label={t.label} className="flex min-h-0 flex-col gap-3">
      <header className="space-y-0.5">
        <h2 className="flex items-center gap-2 font-mono text-base font-semibold break-all">
          <TypeBadge type="pcr" />
          {t.title(base.name, compare.name)}
        </h2>
        <p className="font-mono text-xs text-muted-foreground">{t.base(base.name)}</p>
        <p className="font-mono text-xs text-muted-foreground">{t.compare(compare.name)}</p>
        <p className="text-sm">
          <span>{t.differences(changed + added + removed)}</span>
          {changed + added + removed > 0 && (
            <span className="text-muted-foreground"> · {de.compare.lineCounts(changed, added, removed)}</span>
          )}
          {diff.textOnly && <span className="font-semibold"> · {de.compare.textOnly}</span>}
          {diff.decisionChanged && <span className="font-semibold"> · {de.compare.pcr.decisionChanged}</span>}
        </p>
      </header>
      <ModeToggle mode={mode} onChange={setMode} />
      {mode === 'readable' ? (
        <UnitedTree arranged={arranged} collapsed={collapsed} refs={refs} />
      ) : (
        <>
          <RawLines pcr={base} label={de.compare.pcr.rawLines(de.compare.base)} />
          <RawLines pcr={compare} label={de.compare.pcr.rawLines(de.compare.compare)} />
        </>
      )}
    </section>
  )
}

function RawLines({ pcr, label }: { pcr: Pcr; label: string }) {
  return (
    <div className="space-y-1">
      <h3 className="text-xs font-semibold text-muted-foreground">{label}</h3>
      <ul aria-label={label} className="flex flex-col overflow-auto">
        {pcr.lines.map((line) => (
          <SourceRow key={sourceKey(line.source)} text={line.raw} source={line.source} />
        ))}
      </ul>
    </div>
  )
}

/** The side whose Verweise an entry uses: the Ausgangsstand only for entfernte entries. */
const sideOf = (change: LineChange): StandSide => (change === 'removed' ? 'base' : 'compare')

/** Änderungsart of an ESG-Zweig or Lohnart: a whole neuer/entfernter one is named as text. */
function WholeMark({ change }: { change: LineChange }) {
  if (change !== 'added' && change !== 'removed') return <ChangeSymbol change={change} />
  return (
    <span className="inline-flex items-baseline gap-1 text-xs font-semibold">
      <span aria-hidden className={cn('font-mono', change === 'added' ? 'text-diff-added' : 'text-diff-removed')}>
        {de.compare.changes[change].symbol}
      </span>
      <span>{de.compare.pcr.whole(change === 'added' ? 'neu' : 'entfernt')}</span>
    </span>
  )
}

function UnitedTree({
  arranged,
  collapsed,
  refs,
}: {
  arranged: ArrangedPcrDiff
  collapsed: ReadonlySet<string>
  refs: SideRefs
}) {
  const single = arranged.esgLevel ? undefined : arranged.branches[0]
  const hints = single ? [de.pcrView.allEsg, ...(single.wageTypeLevel ? [] : [de.pcrView.allWageTypes])] : []
  const firstBranch = arranged.branches[0]
  const firstWt = firstBranch?.wageTypes[0]
  const first = !firstBranch
    ? undefined
    : arranged.esgLevel
      ? firstBranch.path
      : firstBranch.wageTypeLevel
        ? firstWt?.path
        : firstWt?.diff.cases[0] && caseDiffPath('', firstWt.diff.cases[0])
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {hints.length > 0 && (
        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          {hints.map((hint) => (
            <span key={hint}>{hint}</span>
          ))}
        </p>
      )}
      <Tree
        label={de.compare.pcr.tree}
        first={first}
        initiallyCollapsed={collapsed}
        className="flex min-w-0 flex-col text-sm"
      >
        {single
          ? branchContent(arranged, single, 1, refs)
          : arranged.branches.map((branch) => (
              <TreeItem
                key={branch.esg}
                path={branch.path}
                level={1}
                className={cn('font-medium', TINT[branch.diff.change])}
                row={
                  <>
                    <WholeMark change={branch.diff.change} />
                    <span>{de.pcrView.esg(branch.esg)} </span>
                    {!branch.wageTypeLevel && (
                      <span className="text-xs font-normal text-muted-foreground">{de.pcrView.allWageTypes}</span>
                    )}
                  </>
                }
              >
                {branchContent(arranged, branch, 2, refs)}
              </TreeItem>
            ))}
      </Tree>
    </div>
  )
}

function branchContent(arranged: ArrangedPcrDiff, branch: ArrangedBranchDiff, level: number, refs: SideRefs) {
  const cases = (wt: ArrangedBranchDiff['wageTypes'][number], caseLevel: number) =>
    wt.diff.cases.map((c) => (
      <CaseDiffItem key={c.variableKey} caseDiff={c} level={caseLevel} path={caseDiffPath(casesParent(arranged, branch, wt), c)} refs={refs} />
    ))
  if (!branch.wageTypeLevel) return branch.wageTypes.flatMap((wt) => cases(wt, level))
  return branch.wageTypes.map((wt) => (
    <TreeItem
      key={wt.wageType}
      path={wt.path}
      level={level}
      className={TINT[wt.diff.change]}
      row={
        <PcrRefsProvider value={refs[sideOf(wt.diff.change)]}>
          <WholeMark change={wt.diff.change} />
          <TypeBadge type="wageType" />{' '}
          <code className="font-mono text-[13px] font-medium text-el-wagetype">
            {wt.wageType === ALL_WAGE_TYPES ? wt.wageType : <WageTypeRef wageType={wt.wageType} />}{' '}
          </code>
          {wt.others && <span className="text-xs text-muted-foreground">{de.pcrView.otherWageTypes}</span>}
        </PcrRefsProvider>
      }
    >
      {cases(wt, level + 1)}
    </TreeItem>
  ))
}

/** Operationsfolge and comments of one side of a Fall, abweichende Operationen (`marked`) highlighted. */
function CaseContent({ pcrCase, marked = [] }: { pcrCase: PcrCase; marked?: readonly number[] }) {
  return (
    <>
      {pcrCase.operations.length > 0 && (
        <ul className="flex min-w-0 flex-[1_1_12rem] flex-wrap gap-1">
          {pcrCase.operations.map((operation, i) => (
            <OperationBlock
              key={i}
              operation={operation}
              decision={operation === pcrCase.decision}
              marked={marked.includes(i)}
            />
          ))}
        </ul>
      )}
      {pcrCase.comments.map((comment, i) => (
        <span key={i} className="min-w-0 text-xs text-muted-foreground italic [overflow-wrap:anywhere]">
          {' '}
          {comment}
        </span>
      ))}
      {pcrCase.operations.length === 0 && pcrCase.comments.length === 0 && (
        <span className="text-xs text-muted-foreground italic"> {de.pcrView.noOperation}</span>
      )}
    </>
  )
}

/** One side of a geänderten Fall: „vorher“ or „nachher“ with its own Verweis-Kontext. */
function Side({ label, children, refs }: { label: string; children: ReactNode; refs: PcrRefs }) {
  return (
    <span className="flex min-w-0 basis-full items-baseline gap-2">
      <span className="w-14 shrink-0 text-xs">{label}</span>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1">
        <PcrRefsProvider value={refs}>{children}</PcrRefsProvider>
      </span>
    </span>
  )
}

function CaseDiffItem({ caseDiff, level, path, refs }: { caseDiff: CaseDiff; level: number; path: string; refs: SideRefs }) {
  const { change, base, compare } = caseDiff
  const t = de.compare.juxtaposition
  const tags: string[] = []
  if (caseDiff.textOnly) tags.push(de.compare.textOnly)
  if (caseDiff.decisionChanged) tags.push(de.compare.pcr.decisionChanged)
  if (caseDiff.lineTypeChanged) tags.push(de.compare.pcr.lineTypeChanged)
  const subCases = orderedSubCaseDiffs(caseDiff)
  return (
    <TreeItem
      path={path}
      level={level}
      className={TINT[change]}
      row={
        <>
          <span className="w-3 shrink-0 text-center">
            <ChangeSymbol change={change} />
          </span>
          <CaseLabel pcrCase={caseDiff} />
          {change === 'changed' && base && compare ? (
            <>
              {tags.map((tag) => (
                <span key={tag} className="text-xs font-semibold">
                  {tag}
                </span>
              ))}
              <Side label={t.before} refs={refs.base}>
                <CaseContent pcrCase={base} marked={caseDiff.changedOperations.base} />
              </Side>
              <Side label={t.after} refs={refs.compare}>
                <CaseContent pcrCase={compare} marked={caseDiff.changedOperations.compare} />
              </Side>
            </>
          ) : change === 'removed' && base ? (
            <PcrRefsProvider value={refs.base}>
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1 line-through">
                <CaseContent pcrCase={base} />
              </span>
            </PcrRefsProvider>
          ) : compare ? (
            <PcrRefsProvider value={refs.compare}>
              <CaseContent pcrCase={compare} />
            </PcrRefsProvider>
          ) : null}
        </>
      }
    >
      {subCases.length > 0 &&
        subCases.map((sub) => (
          <CaseDiffItem key={sub.variableKey} caseDiff={sub} level={level + 1} path={caseDiffPath(path, sub)} refs={refs} />
        ))}
    </TreeItem>
  )
}
