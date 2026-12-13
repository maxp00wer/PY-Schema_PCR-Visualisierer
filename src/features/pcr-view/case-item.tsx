import { de } from '@/i18n/de'
import type { PcrCase } from '@/model'
import { OTHERWISE, caseKey, childPath, orderedSubCases } from './arrange'
import { OperationBlock } from './operation-block'
import { TreeItem } from './tree-item'

/**
 * A Fall with its Ergebnis, its Operationsfolge as wrapping blocks, its comments and, indented below, its Unterfälle
 * („sonst“ last). The tooltip names the Fundstellen of all its lines.
 */
export function CaseItem({ pcrCase, level, path }: { pcrCase: PcrCase; level: number; path: string }) {
  const subCases = orderedSubCases(pcrCase)
  const empty = pcrCase.operations.length === 0 && pcrCase.comments.length === 0 && subCases.length === 0
  const title = de.pcrView.sources(
    pcrCase.lines.map((line) => de.detail.sourceRef(line.source.fileName, line.source.line)),
  )
  return (
    <TreeItem
      path={path}
      level={level}
      title={title}
      row={
        <>
          <CaseLabel pcrCase={pcrCase} />
          {/* No aria-label: it would replace the row's text as the name of the Fall. */}
          {pcrCase.operations.length > 0 && (
            <ul className="flex min-w-0 flex-[1_1_12rem] flex-wrap gap-1">
              {pcrCase.operations.map((operation, i) => (
                <OperationBlock key={i} operation={operation} decision={operation === pcrCase.decision} />
              ))}
            </ul>
          )}
          {pcrCase.comments.map((comment, i) => (
            <span key={i} className="min-w-0 text-xs text-muted-foreground italic [overflow-wrap:anywhere]">
              {' '}
              {comment}
            </span>
          ))}
          {empty && <span className="text-xs text-muted-foreground italic"> {de.pcrView.noOperation}</span>}
        </>
      }
    >
      {subCases.length > 0 &&
        subCases.map((sub) => (
          <CaseItem key={caseKey(sub)} pcrCase={sub} level={level + 1} path={childPath(path, caseKey(sub))} />
        ))}
    </TreeItem>
  )
}

/** Ergebnis in mono (`= 1`, `= /108`), `*` as „`*` sonst“; a Fall ohne Elternfall keeps its full variable key. */
export function CaseLabel({ pcrCase }: { pcrCase: Pick<PcrCase, 'variableKey' | 'result' | 'withoutParent'> }) {
  if (pcrCase.withoutParent)
    return <code className="shrink-0 font-mono text-[13px] font-semibold">= {pcrCase.variableKey} </code>
  if (pcrCase.result === '') return null
  if (pcrCase.result === OTHERWISE)
    return (
      <span className="shrink-0 font-semibold">
        <code className="font-mono text-[13px]">*</code> {de.pcrView.otherwise}{' '}
      </span>
    )
  return <code className="shrink-0 font-mono text-[13px] font-semibold">= {pcrCase.result} </code>
}
