import type { Stand } from './types'

/** The empty Stand (start state and result of „Neu beginnen“). */
export function emptyStand(): Stand {
  return {
    exports: [],
    schemas: new Map(),
    pcrs: new Map(),
    mainSchemas: [],
    calls: [],
    missing: [],
    diagnoses: [],
    index: { calls: new Map(), operations: new Map(), wageTypes: new Map(), onlyViaDeactivated: new Set() },
  }
}

/** True if nothing has been loaded yet. */
export function isEmptyStand(stand: Stand): boolean {
  return stand.exports.length === 0
}
