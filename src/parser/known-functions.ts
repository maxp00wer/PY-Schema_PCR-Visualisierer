import type { ObjectKind } from '@/model'

export type ParamKey = 'par1' | 'par2' | 'par3' | 'par4'

/** Where a known schema function names the object it calls. */
export interface KnownCallFunction {
  readonly param: ParamKey
  readonly target: ObjectKind
}

/**
 * Bekannte Funktionen (spec #1, „Aufruferkennung über bekannte Funktionen“).
 * Supplements the structural call detection: these produce calls (and missing
 * objects) even if no block of the called object follows. Extend freely.
 */
export const KNOWN_CALL_FUNCTIONS: Readonly<Record<string, KnownCallFunction>> = {
  COPY: { param: 'par1', target: 'schema' },
  PIT: { param: 'par1', target: 'pcr' },
  ACTIO: { param: 'par1', target: 'pcr' },
  PORT: { param: 'par1', target: 'pcr' },
  PRT: { param: 'par1', target: 'pcr' },
  PLRT: { param: 'par1', target: 'pcr' },
  PDT: { param: 'par1', target: 'pcr' },
  PAIT: { param: 'par1', target: 'pcr' },
  PALP: { param: 'par1', target: 'pcr' },
  PGRT: { param: 'par1', target: 'pcr' },
  MOD: { param: 'par1', target: 'pcr' },
  IF: { param: 'par1', target: 'pcr' },
  ARPRV: { param: 'par3', target: 'pcr' },
}

/** PCR operations whose operand names the called PCR (PCR → PCR calls). Extend freely. */
export const PCR_CALL_OPERATIONS: ReadonlySet<string> = new Set(['PCY', 'GCY'])
