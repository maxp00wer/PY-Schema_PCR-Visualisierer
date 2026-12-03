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
  'BTREC',
  'CMPER',
  'COLER',
  'COLOP',
  'CPAGE',
  'CUMWT',
  'DAYPR',
  'DIVID',
  'ELIMI',
  'ERROR',
  'FILLF',
  'FILLW',
  'GCY',
  'HRS',
  'IMPRE',
  'LRTST',
  'MCOMP',
  'MEANV',
  'MESSG',
  'MODIF',
  'MULTI',
  'NEXTR',
  'NUM',
  'OPIND',
  'OUTFP',
  'OUTWP',
  'OUTZL',
  'PAYTP',
  'PCY',
  'PPPAR',
  'PRINT',
  'PSPCG',
  'RE510',
  'RESET',
  'RETRO',
  'ROUND',
  'RTE',
  'SCOND',
  'SETCU',
  'SETIN',
  'SPLIT',
  'STATU',
  'SUBRC',
  'TABLE',
  'TFLAG',
  'TWPEQ',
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
  'WPBPC',
  'XMES',
  'ZERO',
]

/** German country-specific operations (Länderversion Deutschland). */
const GERMAN = [
  'ABEVL',
  'DAPPL',
  'DATZ',
  'DAV',
  'DBAU',
  'DKUG',
  'DKUSW',
  'DOUKA',
  'DST',
  'DSVDF',
  'DSVF0',
  'DSVF1',
  'DSVF2',
  'DSVF3',
  'DSVF4',
  'DSVF5',
  'DSVF6',
  'DSVF7',
  'DSVF8',
  'DSVGL',
  'DSVIT',
  'DSVM',
  'DSVS',
  'DSVTG',
  'DSVWE',
  'DSVWU',
  'DSVZR',
  'DSVZV',
  'DVB',
  'VKBAV',
]

export const OPERATIONS: readonly OperationDef[] = [
  ...WRITING.map((name) => ({ name, writesWageType: true })),
  ...[...INTERNATIONAL, ...GERMAN].map((name) => ({
    name,
    writesWageType: false,
  })),
]
