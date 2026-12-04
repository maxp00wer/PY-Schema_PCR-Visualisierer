import { TypeBadge } from '@/components/type-badge'
import { de } from '@/i18n/de'
import type { Pcr } from '@/model'
import { type ArrangedBranch, type ArrangedWageType, arrangePcr, caseKey } from './arrange'
import { CaseItem } from './case-item'
import { TreeItem } from './tree-item'

/**
 * PCR-Ansicht: the Entscheidungsbaum of the model as an indented, fully expanded tree – ESG headers, wage-type
 * headers and Fälle. Trivial ESG and wage-type levels are hidden with a Kopfhinweis instead.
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
      <ul role="tree" aria-label={de.pcrView.tree} className="flex min-w-0 flex-col text-sm">
        {single
          ? branchContent(single, 1)
          : arranged.branches.map((branch) => (
              <TreeItem
                key={branch.esg}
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
                {branchContent(branch, 2)}
              </TreeItem>
            ))}
      </ul>
    </div>
  )
}

/** The wage-type headers of a branch, or – with the wage-type level hidden – its cases directly. */
function branchContent(branch: ArrangedBranch, level: number) {
  if (!branch.wageTypeLevel) return branch.wageTypes.flatMap((wt) => cases(wt, level))
  return branch.wageTypes.map((wt) => (
    <TreeItem
      key={wt.wageType}
      level={level}
      row={
        <>
          <TypeBadge type="wageType" />{' '}
          <code className="font-mono text-[13px] font-medium text-el-wagetype">{wt.wageType} </code>
          {wt.others && <span className="text-xs text-muted-foreground">{de.pcrView.otherWageTypes}</span>}
        </>
      }
    >
      {cases(wt, level + 1)}
    </TreeItem>
  ))
}

const cases = (wt: ArrangedWageType, level: number) =>
  wt.cases.map((pcrCase) => <CaseItem key={caseKey(pcrCase)} pcrCase={pcrCase} level={level} />)
