/**
 * Strukturbilanz for `npm run accept:real` (#34): pure numbers over a Stand, separate from
 * their output: Schemastruktur (structureBalance) and Aufrufe und PCRs (contentBalance).
 */
export { formatContentBalance, formatStructureBalance } from './format'
export { structureBalance } from './structure-balance'
export { contentBalance } from './content-balance'
export type {
  BranchCount,
  CallCounts,
  ContentBalance,
  Frequencies,
  Frequency,
  Lengths,
  Longest,
  PcrStructure,
} from './content-balance'
export type { MainSchemaStructure, MultiCalledSchema, Spread, StructureBalance } from './structure-balance'
