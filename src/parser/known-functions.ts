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
}
