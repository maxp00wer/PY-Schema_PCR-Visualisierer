/**
 * Operationstabelle: known PCR operations. `writesWageType` marks operations
 * whose operand is a generated wage type (used by the cross-reference index).
 * The table may grow without changing the parser.
 */
export interface OperationDef {
  readonly name: string
  readonly writesWageType: boolean
}

/** Operations that write the wage type given as operand. */
const WRITING = ['ADDCU', 'ADDNA', 'ADDWT', 'ADDWTE', 'ADDWTH', 'ADDWTI', 'ADDWTS', 'SUBWT', 'SUBWTI']

/** International standard operations (SAP documentation „Operationen in der Personalabrechnung“). */
const INTERNATIONAL = [
  'ADDNC',
  'ADDOT',
  'ADXIT',
  'AMT',
  'APPL',
  'AREGR',
  'ARRRS',
  'CMPER',
  'COLER',
  'COLOP',
  'DAYPR',
  'DIVID',
  'ELIMI',
  'ERROR',
  'FILLF',
  'GCY',
  'HRS',
  'IMPRE',
  'LRTST',
  'MESSG',
  'MODIF',
  'MULTI',
  'NEXTR',
  'NUM',
  'OPIND',
  'OUTFP',
  'OUTWP',
  'PAYTP',
  'PCY',
  'PPPAR',
  'PRE510',
  'PRINT',
  'RESET',
  'RETRO',
  'ROUND',
  'RTE',
  'SCOND',
  'SETCU',
  'SETIN',
  'SUBRC',
  'TABLE',
  'TFLAG',
  'UPDTB',
  'VAKEY',
  'VALBS',
  'VALEN',
  'VAOFF',
  'VARGB',
  'VARST',
  'VWTCL',
  'WGTYP',
  'WPALL',
  'ZERO',
]

/** German country-specific operations (Länderversion Deutschland). */
const GERMAN = ['DAV', 'DBAU', 'DST', 'DSVS', 'DSVZR', 'DSVZV']

export const OPERATIONS: readonly OperationDef[] = [
  ...WRITING.map((name) => ({ name, writesWageType: true })),
  ...[...INTERNATIONAL, ...GERMAN].map((name) => ({ name, writesWageType: false })),
]
