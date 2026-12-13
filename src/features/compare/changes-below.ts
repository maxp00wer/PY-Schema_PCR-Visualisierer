/**
 * „Änderungen darunter“ (PROJ-5, GLOSSARY): per object of the Vergleichsstand, whether something in its Aufrufbaum
 * differs. Computed once per Vergleich (not on every Aufklappen), without React.
 */
import type { ChangesBelow } from '@/features/schema-graph'
import type { ObjectKind } from '@/model'
import { changeOf, pcrDiffOf, schemaDiffOf, type Comparison } from './compare'
import type { PartnerLookup } from './diagram-marks'

export type { ChangesBelow }

export interface ChangesBelowOptions {
  /** „Nur Text ausblenden“: an object whose changes are nur Text does not count. */
  readonly hideTextOnly?: boolean
}

const objectKey = (kind: ObjectKind, name: string) => `${kind}:${name}`

/**
 * „Änderungen darunter“ of `comparison`: in the Vergleichsstand, each object against its wirksamen Partner
 * (`partnerOf`) differs if it is neu or has own changes (geänderte, neue or entfernte Zeilen bzw. Fälle). Objects
 * without partner that are not neu (nicht vergleichbar) do not count. The callers of a differing object are not
 * geändert themselves, they only get „Änderungen darunter“. Recursive calls count once: an object never lies below
 * itself, also not via a cycle or a `GCY`-Selbstaufruf.
 */
export function changesBelowOf(
  comparison: Comparison,
  partnerOf: PartnerLookup,
  { hideTextOnly = false }: ChangesBelowOptions = {},
): ChangesBelow {
  const stand = comparison.compare

  const differs = (kind: ObjectKind, name: string): boolean => {
    const partner = partnerOf(kind, name)
    const diff =
      partner === undefined
        ? undefined
        : kind === 'schema'
          ? schemaDiffOf(comparison, partner, name)
          : pcrDiffOf(comparison, partner, name)
    if (!diff) return changeOf(comparison, 'compare', kind, name) === 'added'
    const { changed, added, removed } = diff.counts
    return changed + added + removed > 0 && !(hideTextOnly && diff.textOnly)
  }

  const differing = new Set<string>()
  for (const name of stand.schemas.keys()) if (differs('schema', name)) differing.add(objectKey('schema', name))
  for (const name of stand.pcrs.keys()) if (differs('pcr', name)) differing.add(objectKey('pcr', name))

  const callers = new Map<string, Set<string>>()
  for (const call of stand.calls) {
    const from = call.from.kind === 'schema-line' ? objectKey('schema', call.from.schema) : objectKey('pcr', call.from.pcr)
    const to = objectKey(call.to.kind, call.to.name)
    if (!callers.has(to)) callers.set(to, new Set())
    callers.get(to)!.add(from)
  }

  // Each differing object is a source that marks every object above it. An object keeps at most two distinct
  // sources: enough to know whether one of them is not the object itself, so every call is followed at most twice.
  const sources = new Map<string, string[]>()
  const queue: [string, string][] = []
  for (const key of differing) queue.push([key, key])
  while (queue.length > 0) {
    const [key, source] = queue.pop()!
    for (const caller of callers.get(key) ?? []) {
      const found = sources.get(caller) ?? []
      if (found.length >= 2 || found.includes(source)) continue
      sources.set(caller, [...found, source])
      queue.push([caller, source])
    }
  }

  const below = (kind: ObjectKind, name: string) => {
    const key = objectKey(kind, name)
    return (sources.get(key) ?? []).some((source) => source !== key)
  }
  return {
    below,
    within: (kind, name) => differing.has(objectKey(kind, name)) || below(kind, name),
  }
}
