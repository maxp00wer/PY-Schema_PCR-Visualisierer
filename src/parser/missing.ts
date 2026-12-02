import type { Call, Diagnosis, MissingObject, SourceRef, Stand } from '@/model'

/**
 * Fehlende Objekte of the whole Stand: call targets that are in no export,
 * grouped by kind + name in order of the first call, with all callers.
 */
export function findMissing(stand: Pick<Stand, 'schemas' | 'pcrs' | 'calls'>): MissingObject[] {
  const byKey = new Map<string, { kind: Call['to']['kind']; name: string; callers: Call[] }>()
  for (const call of stand.calls) {
    const { kind, name } = call.to
    const present = kind === 'schema' ? stand.schemas.has(name) : stand.pcrs.has(name)
    if (present) continue
    const key = `${kind}:${name}`
    const entry = byKey.get(key)
    if (entry) entry.callers.push(call)
    else byKey.set(key, { kind, name, callers: [call] })
  }
  return [...byKey.values()]
}

/** One diagnosis „fehlendes Objekt“ per missing object; every caller is a Fundstelle. */
export function missingDiagnoses(stand: Pick<Stand, 'schemas' | 'pcrs'>, missing: readonly MissingObject[]): Diagnosis[] {
  return missing.map((m) => ({
    kind: 'missing-object',
    severity: 'info',
    sources: m.callers.map((c) => c.source),
    text: rawLineAt(stand, m.callers[0].source),
    subject: m.name,
  }))
}

function rawLineAt(stand: Pick<Stand, 'schemas' | 'pcrs'>, source: SourceRef): string {
  const same = (s: SourceRef) => s.fileName === source.fileName && s.line === source.line
  for (const owner of [...stand.schemas.values(), ...stand.pcrs.values()]) {
    const line = (owner.lines as readonly { raw: string; source: SourceRef }[]).find((l) => same(l.source))
    if (line) return line.raw
  }
  return ''
}
