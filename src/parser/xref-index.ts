import {
  ALL_WAGE_TYPES,
  type Call,
  type CallHit,
  type ObjectKind,
  type PcrLine,
  type Stand,
  type WageTypeHit,
  type WageTypeRole,
  type XrefHit,
  type XrefIndex,
} from '@/model'
import { generatedWageType } from './operations'

/** Builds the Querverweis-Index for the whole Stand. */
export function buildXrefIndex(stand: Stand): XrefIndex {
  const onlyViaDeactivated = onlyViaDeactivatedCalls(stand)
  const operations = new Map<string, XrefHit[]>()
  const wageTypes = new Map<string, WageTypeHit[]>()
  for (const pcr of stand.pcrs.values()) {
    for (const line of pcr.lines) {
      const hit: XrefHit = { pcr: pcr.name, line, source: line.source, onlyViaDeactivated: onlyViaDeactivated.has(key('pcr', pcr.name)) }
      for (const name of new Set(line.operations.map((o) => o.name))) push(operations, name, hit)
      for (const [wageType, role] of wageTypesOf(line)) push(wageTypes, wageType, { ...hit, role })
    }
  }
  const calls = new Map<string, CallHit[]>()
  for (const call of stand.calls) {
    const present = call.to.kind === 'schema' ? stand.schemas.has(call.to.name) : stand.pcrs.has(call.to.name)
    push(calls, call.to.name, { ...call, missing: !present, onlyViaDeactivated: onlyViaDeactivated.has(callerKey(call)) })
  }
  return { calls, operations, wageTypes, onlyViaDeactivated }
}

/**
 * „Nur über deaktivierte Aufrufe erreichbar“ for one object of the Stand: reachable from the main schemas, but only via
 * paths containing a deactivated call. The same answer as the Querverweise (`XrefHit`, `CallHit`).
 */
export function onlyViaDeactivated(stand: Stand, object: { readonly kind: ObjectKind; readonly name: string }): boolean {
  return stand.index.onlyViaDeactivated.has(key(object.kind, object.name))
}

const key = (kind: ObjectKind, name: string) => `${kind}:${name}`

const callerKey = (call: Call) =>
  call.from.kind === 'schema-line' ? key('schema', call.from.schema) : key('pcr', call.from.pcr)

/**
 * Objects (as `kind:name`) that are reachable from the main schemas, but only via
 * paths containing a deactivated call. PCR-line calls are never deactivated
 * themselves; they inherit the state of the path leading to their PCR.
 */
function onlyViaDeactivatedCalls(stand: Stand): Set<string> {
  const reachableActive = reachable(stand, (call) => !call.deactivated)
  const reachableAny = reachable(stand, () => true)
  return new Set([...reachableAny].filter((k) => !reachableActive.has(k)))
}

function reachable(stand: Stand, follow: (call: Call) => boolean): Set<string> {
  const callsFrom = new Map<string, Call[]>()
  for (const call of stand.calls) if (follow(call)) push(callsFrom, callerKey(call), call)
  const seen = new Set(stand.mainSchemas.map((name) => key('schema', name)))
  const queue = [...seen]
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    for (const call of callsFrom.get(next) ?? []) {
      const target = key(call.to.kind, call.to.name)
      if (!seen.has(target)) {
        seen.add(target)
        queue.push(target)
      }
    }
  }
  return seen
}

/** Wage types of a PCR line with their role, deduplicated per line and role. */
function wageTypesOf(line: PcrLine): [string, WageTypeRole][] {
  const result: [string, WageTypeRole][] = []
  // `****` in the wage type field means „all wage types“: not a concrete wage type.
  if (line.wageType !== '' && line.wageType !== ALL_WAGE_TYPES) result.push([line.wageType, 'processed'])
  const generated = line.operations.map(generatedWageType).filter((wt) => wt !== undefined)
  for (const wageType of new Set(generated)) result.push([wageType, 'generated'])
  return result
}

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}
