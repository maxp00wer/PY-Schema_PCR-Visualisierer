import { SourceRow } from '@/features/import/detail-rows'
import type { Selection } from '@/features/import/selection'
import { de } from '@/i18n/de'
import { sameSource, sourceKey, type ObjectKind, type SourceRef, type Stand } from '@/model'
import { callSites } from './xref'

/** A Schemazeile, addressed by its schema and line number. */
export interface SchemaLineRef {
  readonly schema: string
  readonly lineNo: string
}

/**
 * Abschnitt „Aufgerufen aus“ of a schema, a PCR or a Fehlendes Objekt: all Aufrufstellen as raw lines with Fundstelle,
 * deactivated ones muted with „deaktiviert“, the ones in `marked` (the current Diagrammzusammenhang) highlighted with a
 * Zusatz (both as text when a marked one is deactivated). A calling PCR line is a Verweis (jump to the calling PCR with
 * the Fall of the line marked); a Selbstaufruf is not.
 * A calling Schemazeile is a Verweis too (`onOpenSchemaLine`: its schema as Diagrammwurzel with the line marked).
 * Reads the Stand on every render, so an added export shows at once.
 */
export function CallSitesSection({
  stand,
  object,
  marked = [],
  onJump,
  onOpenSchemaLine,
}: {
  stand: Stand
  object: { readonly kind: ObjectKind; readonly name: string }
  /** Fundstellen of the Aufrufstellen from the current Diagrammzusammenhang. */
  marked?: readonly SourceRef[]
  onJump?: (target: Selection) => void
  /** Selection from outside: the schema of a calling Schemazeile becomes Diagrammwurzel, the line is marked. */
  onOpenSchemaLine?: (line: SchemaLineRef) => void
}) {
  const { sites, main } = callSites(stand, object)
  const title = de.detail.callSites.title
  return (
    <div className="flex flex-col gap-1 border-b pb-3">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {sites.length === 0 ? (
        <p className="text-xs text-muted-foreground">{main ? de.detail.callSites.main : de.detail.callSites.none}</p>
      ) : (
        <ul aria-label={title} className="flex flex-col overflow-auto">
          {sites.map((site) => {
            const target = site.target
            const isMarked = marked.some((source) => sameSource(source, site.source))
            const selfCall = object.kind === 'pcr' && target.kind === 'pcr-line' && target.pcr === object.name
            return (
              <SourceRow
                key={sourceKey(site.source)}
                text={site.text}
                source={site.source}
                deactivated={site.deactivated}
                hint={site.deactivated ? de.detail.deactivated : undefined}
                tag={
                  [site.deactivated && de.detail.deactivated, isMarked && de.detail.callSites.marked]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                current={isMarked}
                onActivate={
                  target.kind === 'schema-line'
                    ? onOpenSchemaLine && (() => onOpenSchemaLine({ schema: target.schema, lineNo: target.lineNo }))
                    : onJump && !selfCall
                      ? () => onJump({ kind: 'pcr', name: target.pcr, source: target.source })
                      : undefined
                }
                activateTitle={
                  target.kind === 'schema-line' ? de.detail.callSites.openSchemaLine : de.detail.callSites.openPcrLine
                }
              />
            )
          })}
        </ul>
      )}
    </div>
  )
}
