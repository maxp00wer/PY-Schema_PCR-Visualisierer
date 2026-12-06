import { TypeBadge } from '@/components/type-badge'
import { de } from '@/i18n/de'
import { ALL_WAGE_TYPES, type Pcr } from '@/model'
import { type ArrangedBranch, type ArrangedWageType, arrangePcr, caseKey, childPath } from './arrange'
import { CaseItem } from './case-item'
import { Tree, TreeItem } from './tree-item'
import { WageTypeRef } from './wage-type-ref'

/**
 * PCR-Ansicht: the Entscheidungsbaum of the model as an indented, fully expanded tree – ESG headers, wage-type
 * headers and Fälle. Trivial ESG and wage-type levels are hidden with a Kopfhinweis instead. Klappzustand and focus
 * live in `Tree`; a newly shown PCR remounts the view (`key={pcr.name}` on `PcrDetail`) and starts fully expanded.
 */
export function PcrView({ pcr }: { pcr: Pcr }) {
  const arranged = arrangePcr(pcr)
  const single = arranged.esgLevel ? undefined : arranged.branches[0]
  const hints = single ? [de.pcrView.allEsg, ...(single.wageTypeLevel ? [] : [de.pcrView.allWageTypes])] : []
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {hints.length > 0 && (
        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          {hints.map((hint) => (
            <span key={hint}>{hint}</span>
          ))}
        </p>
      )}
      <Tree label={de.pcrView.tree} first={firstPath(arranged.branches, single)} className="flex min-w-0 flex-col text-sm">
        {single
          ? branchContent(single, 1, '')
          : arranged.branches.map((branch) => (
              <TreeItem
                key={branch.esg}
                path={esgPath(branch)}
                level={1}
                className="font-medium"
                row={
                  <>
                    <span>{de.pcrView.esg(branch.esg)} </span>
                    {!branch.wageTypeLevel && (
                      <span className="text-xs font-normal text-muted-foreground">{de.pcrView.allWageTypes}</span>
                    )}
                  </>
                }
              >
                {branchContent(branch, 2, esgPath(branch))}
              </TreeItem>
            ))}
      </Tree>
    </div>
  )
}

const esgPath = (branch: ArrangedBranch) => childPath('', `esg:${branch.esg}`)
const wageTypePath = (parent: string, wt: ArrangedWageType) => childPath(parent, `la:${wt.wageType}`)

/** Path of the first entry of the view (the first tab stop). */
function firstPath(branches: readonly ArrangedBranch[], single: ArrangedBranch | undefined): string | undefined {
  if (!single) return branches[0] && esgPath(branches[0])
  const wt = single.wageTypes[0]
  if (!wt) return undefined
  if (single.wageTypeLevel) return wageTypePath('', wt)
  return wt.cases[0] && childPath('', caseKey(wt.cases[0]))
}

/** The wage-type headers of a branch, or – with the wage-type level hidden – its cases directly. */
function branchContent(branch: ArrangedBranch, level: number, parent: string) {
  if (!branch.wageTypeLevel) return branch.wageTypes.flatMap((wt) => cases(wt, level, parent))
  return branch.wageTypes.map((wt) => (
    <TreeItem
      key={wt.wageType}
      path={wageTypePath(parent, wt)}
      level={level}
      row={
        <>
          <TypeBadge type="wageType" />{' '}
          <code className="font-mono text-[13px] font-medium text-el-wagetype">
            {wt.wageType === ALL_WAGE_TYPES ? wt.wageType : <WageTypeRef wageType={wt.wageType} />}{' '}
          </code>
          {wt.others && <span className="text-xs text-muted-foreground">{de.pcrView.otherWageTypes}</span>}
        </>
      }
    >
      {cases(wt, level + 1, wageTypePath(parent, wt))}
    </TreeItem>
  ))
}

const cases = (wt: ArrangedWageType, level: number, parent: string) =>
  wt.cases.map((pcrCase) => (
    <CaseItem key={caseKey(pcrCase)} pcrCase={pcrCase} level={level} path={childPath(parent, caseKey(pcrCase))} />
  ))
