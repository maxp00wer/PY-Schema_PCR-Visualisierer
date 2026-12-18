import type { Operation, PcrCase } from '@/model'
import { calledPcr, generatedWageType, PCR_CALL_OPERATIONS } from '@/parser'
import { OTHERWISE } from './arrange'

/**
 * What the PCR-Ansicht shows of a Fall and an operation, independent of the output (React view, Dokumentation), so
 * both always agree.
 */

/**
 * Label of a Fall: a Fall ohne Elternfall keeps its full variable key, the Ergebnis `*` is „sonst“, any other Ergebnis
 * is shown as is; the wage-type case (Ergebnis `''`) has none.
 */
export type CaseLabelText =
  | { readonly kind: 'none' }
  | { readonly kind: 'otherwise' }
  | { readonly kind: 'result'; readonly text: string }

export function caseLabelOf(pcrCase: Pick<PcrCase, 'variableKey' | 'result' | 'withoutParent'>): CaseLabelText {
  if (pcrCase.withoutParent) return { kind: 'result', text: pcrCase.variableKey }
  if (pcrCase.result === '') return { kind: 'none' }
  if (pcrCase.result === OTHERWISE) return { kind: 'otherwise' }
  return { kind: 'result', text: pcrCase.result }
}

/** A Fall without operations, comments and Unterfälle („keine Operation“). */
export const isEmptyCase = (pcrCase: PcrCase) =>
  pcrCase.operations.length === 0 && pcrCase.comments.length === 0 && pcrCase.subCases.length === 0

/**
 * Operand of a known operation as shown: `PCY`/`GCY` only the called PCR (flag and suffix stay in the raw lines, none
 * without a PCR name), a generated wage type, or the operand text.
 */
export type OperandText =
  | { readonly kind: 'pcr'; readonly name: string }
  | { readonly kind: 'wage-type'; readonly wageType: string }
  | { readonly kind: 'text'; readonly text: string }

export function operandOf(operation: Operation): OperandText | undefined {
  const pcr = calledPcr(operation)
  if (pcr !== undefined) return { kind: 'pcr', name: pcr }
  if (!operation.operand || PCR_CALL_OPERATIONS.has(operation.name)) return undefined
  const generated = generatedWageType(operation)
  return generated !== undefined ? { kind: 'wage-type', wageType: generated } : { kind: 'text', text: operation.operand }
}

/** Name of an operation as shown: an unknown operation is its raw text with „?“. */
export const operationNameOf = (operation: Operation) => (operation.known ? operation.name : `?${operation.raw.trim()}`)
