import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import type { CaseOperation } from '@/model'
import { operandOf, operationNameOf } from './case-display'
import { PcrRef } from './pcr-ref'
import { usePcrRefs } from './pcr-refs'
import { OperationRef } from './operation-ref'
import { WageTypeRef } from './wage-type-ref'

/**
 * One operation of a Fall as a block: name in the operation colour (a Verweis on its PCR lines), operand separately in mono. `decision` marks the
 * Entscheidungsoperation (from the model) with ◆. A generated wage type is in the wage-type colour (a Verweis on its Fundstellen), an unknown
 * operation shows its raw text in the warning colour with „?“, and `PCY`/`GCY` show only the called PCR as a Verweis
 * (flag and suffix stay in the raw lines).
 */
export function OperationBlock({
  operation,
  decision = false,
  marked = false,
}: {
  operation: CaseOperation
  decision?: boolean
  /** Abweichende Operation of a Gegenüberstellung: bold border and underline (not only colour), named as text. */
  marked?: boolean
}) {
  return (
    <li
      data-marked={marked || undefined}
      className={cn(
        'inline-flex max-w-full items-baseline gap-1 rounded-sm border bg-background px-1 font-mono text-[13px] leading-5 [overflow-wrap:anywhere]',
        marked && 'border-2 border-foreground underline decoration-2 underline-offset-2',
      )}
    >
      {marked && <span className="sr-only">{de.compare.pcr.changedOperation} </span>}
      {operation.known ? (
        <>
          <span className="font-medium text-el-operation">
            <OperationRef operation={operation.name}>
              {decision && <span title={de.pcrView.decision}>◆</span>}
              {operationNameOf(operation)}
            </OperationRef>
          </span>
          <Operand operation={operation} />
        </>
      ) : (
        <span title={de.pcrView.unknownOperation} className="font-medium text-warning">
          <OperationRef operation={operation.name}>
            {decision && <span title={de.pcrView.decision}>◆</span>}
            {operationNameOf(operation)}
          </OperationRef>
        </span>
      )}
      {/* Separates the blocks in the text of the row (its accessible name); not rendered in the flex box. */}{' '}
    </li>
  )
}

function Operand({ operation }: { operation: CaseOperation }) {
  const refs = usePcrRefs()
  const operand = operandOf(operation)
  if (operand === undefined) return null
  if (operand.kind === 'pcr') {
    const open = refs.onOpen
    const pcr = operand.name
    return (
      <>
        {' '}
        <PcrRef name={pcr} missing={refs.isMissing(pcr)} onClick={open && (() => open(pcr))} />
      </>
    )
  }
  return (
    <>
      {' '}
      {operand.kind === 'wage-type' ? (
        <WageTypeRef wageType={operand.wageType} className="font-medium" />
      ) : (
        <span>{operand.text}</span>
      )}
    </>
  )
}
