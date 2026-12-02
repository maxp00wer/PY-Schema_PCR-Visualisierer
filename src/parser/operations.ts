/**
 * Operationstabelle: known PCR operations. `writesWageType` marks operations
 * whose operand is a generated wage type (used by the cross-reference index).
 * The table may grow without changing the parser.
 */
export interface OperationDef {
  readonly name: string
  readonly writesWageType: boolean
}

const WRITING = ['ADDWT', 'ADDWTE', 'ADDWTI', 'ADDWTH', 'ADDCU', 'ADDNA', 'SUBWT', 'SUBWTI']

const OTHER = [
  'ADDCU',
  'ADDNA',
  'AMT',
  'AREGR',
  'COLER',
  'DIVID',
  'ELIMI',
  'ERROR',
  'FILLF',
  'GCY',
  'IMPRE',
  'LRTST',
  'MODIF',
  'MULTI',
  'NEXTR',
  'NUM',
  'OPIND',
  'OUTWP',
  'PCY',
  'PPPAR',
  'PRINT',
  'RESET',
  'RETRO',
  'RTE',
  'SCOND',
  'SUBRC',
  'VAKEY',
  'VALBS',
  'VWTCL',
  'WGTYP',
  'WPALL',
  'ZERO',
]

export const OPERATIONS: readonly OperationDef[] = [
  ...WRITING.map((name) => ({ name, writesWageType: true })),
  ...OTHER.filter((name) => !WRITING.includes(name)).map((name) => ({ name, writesWageType: false })),
]
