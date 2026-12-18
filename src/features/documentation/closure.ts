import { sourceKey, type Call, type ObjectKind, type Stand } from '@/model'

/** An object of the Stand, identified by Art and Name (a schema and a PCR may share a name). */
export interface ObjectRef {
  readonly kind: ObjectKind
  readonly name: string
}

export const objectKey = (object: ObjectRef) => `${object.kind}:${object.name}`

/** Aufrufhülle of a Startobjekt: everything it calls, directly or indirectly, deactivated calls included. */
export interface Closure {
  /** Startobjekt, then the schemas in order of their first call (depth-first in line order). */
  readonly schemas: readonly string[]
  /** All PCRs of the closure, sorted by name independent of the locale (Startobjekt first if it is a PCR). */
  readonly pcrs: readonly string[]
  /** Called objects that are in no export (Fehlende Objekte), in order of their first call. */
  readonly missing: readonly ObjectRef[]
  /** Art + Name of every contained object (for Sprungmarken). */
  readonly contains: (object: ObjectRef) => boolean
  /** PCRs of the Aufrufhülle left out by „ohne PCRs“ (defined in the Stand, but without a section); else none. */
  readonly omits: (object: ObjectRef) => boolean
}

export interface ClosureOptions {
  /**
   * „ohne PCRs“ (only with a Schema as Startobjekt): the closure holds only the schemas; calls into PCRs are not
   * followed, so Fehlende Objekte are only those called from a Schemazeile.
   */
  readonly withoutPcrs?: boolean
}

/** Calls per calling line (`sourceKey`) of a Schemazeile, and per calling PCR, in Stand order. Cached per Stand. */
interface CallsByCaller {
  readonly schemaLines: ReadonlyMap<string, readonly Call[]>
  readonly pcrs: ReadonlyMap<string, readonly Call[]>
}

const callCache = new WeakMap<Stand, CallsByCaller>()

export function callsByCaller(stand: Stand): CallsByCaller {
  const cached = callCache.get(stand)
  if (cached) return cached
  const schemaLines = new Map<string, Call[]>()
  const pcrs = new Map<string, Call[]>()
  const push = (map: Map<string, Call[]>, key: string, call: Call) => {
    const list = map.get(key)
    if (list) list.push(call)
    else map.set(key, [call])
  }
  for (const call of stand.calls) {
    if (call.from.kind === 'schema-line') push(schemaLines, sourceKey(call.source), call)
    else push(pcrs, call.from.pcr, call)
  }
  const result = { schemaLines, pcrs }
  callCache.set(stand, result)
  return result
}

/** Locale-independent order by UTF-16 code units (the same in every browser). */
export const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Follows all calls from the Startobjekt (Schemazeile → Schema, Schemazeile → PCR, PCR → PCR, deactivated ones too),
 * visiting each object once. Only reads the Stand (ADR 0001). With „ohne PCRs“ and a Schema as Startobjekt, the PCRs
 * of the full Aufrufhülle are left out (`omits`).
 */
export function closureOf(stand: Stand, start: ObjectRef, options: ClosureOptions = {}): Closure {
  const full = traverse(stand, start, true)
  if (!options.withoutPcrs || start.kind !== 'schema') return { ...full, omits: () => false }
  const schemasOnly = traverse(stand, start, false)
  const omitted = new Set(full.pcrs)
  return { ...schemasOnly, omits: (object) => object.kind === 'pcr' && omitted.has(object.name) }
}

function traverse(stand: Stand, start: ObjectRef, followPcrs: boolean): Omit<Closure, 'omits'> {
  const calls = callsByCaller(stand)
  const seen = new Set<string>()
  const schemas: string[] = []
  const pcrs: string[] = []
  const missing: ObjectRef[] = []
  const missingSeen = new Set<string>()

  const visit = (object: ObjectRef) => {
    const key = objectKey(object)
    if (seen.has(key)) return
    const defined = object.kind === 'schema' ? stand.schemas.get(object.name) : stand.pcrs.get(object.name)
    if (!defined) {
      if (!missingSeen.has(key)) {
        missingSeen.add(key)
        missing.push(object)
      }
      return
    }
    if (object.kind === 'pcr') {
      if (!followPcrs) return
      seen.add(key)
      pcrs.push(object.name)
      for (const call of calls.pcrs.get(object.name) ?? []) visit(call.to)
      return
    }
    seen.add(key)
    schemas.push(object.name)
    const schema = stand.schemas.get(object.name)!
    for (const line of schema.lines)
      for (const call of calls.schemaLines.get(sourceKey(line.source)) ?? []) visit(call.to)
  }
  visit(start)

  const [first, ...rest] = pcrs
  const sortedPcrs = start.kind === 'pcr' && first !== undefined ? [first, ...rest.sort(byName)] : [...pcrs].sort(byName)
  return { schemas, pcrs: sortedPcrs, missing, contains: (object) => seen.has(objectKey(object)) }
}
