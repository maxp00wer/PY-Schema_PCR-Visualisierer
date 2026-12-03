import type { BadgeType } from '@/components/type-badge'
import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import type { Selection } from './selection'

export type GroupId = keyof typeof de.overview.groups

export interface OverviewItem {
  readonly key: string
  readonly badge?: BadgeType
  /** SAP identifier (shown in mono, unchanged). */
  readonly name: string
  readonly text: string
  readonly selection?: Selection
}

export interface OverviewGroup {
  readonly id: GroupId
  readonly label: string
  readonly items: readonly OverviewItem[]
}

/** The six overview groups in their fixed order, derived from the Stand. */
export function overviewGroups(stand: Stand): OverviewGroup[] {
  const main = new Set(stand.mainSchemas)
  const schemaItem = (name: string): OverviewItem => ({
    key: name,
    badge: main.has(name) ? 'schema' : 'subSchema',
    name,
    text: stand.schemas.get(name)?.text ?? '',
    selection: { kind: 'schema', name },
  })

  const items: Record<GroupId, OverviewItem[]> = {
    exports: stand.exports.map((exp, index) => ({
      key: String(index),
      name: exp.fileName,
      text: exp.date || de.overview.noDate,
      selection: { kind: 'export', index },
    })),
    mainSchemas: stand.mainSchemas.map(schemaItem),
    schemas: [...stand.schemas.keys()].map(schemaItem),
    pcrs: [...stand.pcrs.values()].map((pcr) => ({
      key: pcr.name,
      badge: 'pcr',
      name: pcr.name,
      text: pcr.text,
      selection: { kind: 'pcr', name: pcr.name },
    })),
    missing: stand.missing.map((m) => ({
      key: `${m.kind}:${m.name}`,
      badge: m.kind === 'pcr' ? 'pcr' : 'subSchema',
      name: m.name,
      text: '',
      selection: { kind: 'missing', objectKind: m.kind, name: m.name },
    })),
    diagnoses: stand.diagnoses.map((d, index) => ({
      key: String(index),
      name: de.detail.sourceRef(d.sources[0].fileName, d.sources[0].line),
      text: de.diagnosisKinds[d.kind],
      selection: { kind: 'diagnoses', index },
    })),
  }

  return (Object.keys(de.overview.groups) as GroupId[]).map((id) => ({
    id,
    label: de.overview.groups[id],
    items: items[id],
  }))
}
