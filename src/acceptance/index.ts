/**
 * Strukturbilanz for `npm run accept:real` (#34): pure numbers over a Stand, separate from
 * their output. Further parts (calls, PCRs) add their own numbers and format lines here.
 */
export { formatStructureBalance } from './format'
export { structureBalance } from './structure-balance'
export type { MainSchemaStructure, MultiCalledSchema, Spread, StructureBalance } from './structure-balance'
