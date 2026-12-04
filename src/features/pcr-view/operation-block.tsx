import type { CaseOperation } from '@/model'

/**
 * One operation of a Fall as a block: name in the operation colour, operand separately in mono.
 * Hook for #47: decision marking (◆), generated wage type in the operand, unknown „?“ and PCY/GCY links.
 */
export function OperationBlock({ operation }: { operation: CaseOperation }) {
  return (
    <li className="inline-flex max-w-full items-baseline gap-1 rounded-sm border bg-background px-1 font-mono text-[13px] leading-5 [overflow-wrap:anywhere]">
      <span className="font-medium text-el-operation">{operation.name}</span>
      {operation.operand && (
        <>
          {' '}
          <span>{operation.operand}</span>
        </>
      )}
      {/* Separates the blocks in the text of the row (its accessible name); not rendered in the flex box. */}{' '}
    </li>
  )
}
