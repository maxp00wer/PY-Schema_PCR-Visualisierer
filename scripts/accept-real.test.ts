/**
 * Abnahme mit echten Exporten: `npm run accept:real`.
 *
 * Liest jede Datei in `fixtures/private/` (gitignored, nie committen) einzeln in
 * einen leeren Stand und gibt eine Bilanz aus. Prüft nichts automatisch: Die
 * Zahlen bewertet der Mensch, z. B. „0 fehlende Objekte“ bei aufgelösten Exporten.
 * Darunter je Export die Strukturbilanz: Schemastruktur, Aufrufe und PCRs, PCR-Innenstruktur sowie Querverweis-Index (scripts/accept-real, reine Funktionen über den Stand).
 * Ohne Dateien wird der Lauf übersprungen.
 */
import { readFileSync } from 'node:fs'
import { test } from 'vitest'
import { emptyStand } from '@/model/stand'
import { addExport } from '@/parser'
import { contentBalance } from './accept-real/content-balance'
import { countBy } from './accept-real/count'
import { formatContentBalance, formatPcrBalance, formatStructureBalance, formatXrefBalance } from './accept-real/format'
import { pcrBalance } from './accept-real/pcr-balance'
import { structureBalance } from './accept-real/structure-balance'
import { xrefBalance } from './accept-real/xref-balance'
import { privateExports } from './paths'

const files = privateExports()

test.skipIf(files.length === 0)('Abnahme mit echten Exporten aus fixtures/private', () => {
  for (const { name, path } of files) {
    const bytes = new Uint8Array(readFileSync(path))
    const start = performance.now()
    const result = addExport(emptyStand(), { name, bytes })
    const ms = Math.round(performance.now() - start)

    if (result.status === 'rejected') {
      console.log(`\n■ ${name}: abgelehnt (${result.reason}), ${ms} ms`)
      continue
    }

    const { stand } = result
    const pcrLines = [...stand.pcrs.values()].reduce((n, p) => n + p.lines.length, 0)
    const schemaLines = [...stand.schemas.values()].flatMap((s) => s.lines)
    const byKind = countBy(stand.diagnoses, (d): string => d.kind)
    const unknownOps = countBy(
      [...stand.pcrs.values()].flatMap((p) => p.lines.flatMap((l) => l.operations)).filter((o) => !o.known),
      (o) => o.name,
    )
    const firstLines = (kind: string) =>
      stand.diagnoses
        .filter((d) => d.kind === kind)
        .slice(0, 5)
        .map((d) => `    Z. ${d.sources[0]?.line}: ${d.text.trimEnd().slice(0, 90)}`)

    console.log(
      [
        `\n■ ${name}: ${ms} ms`,
        `  Hauptschemen: ${stand.mainSchemas.join(', ')}`,
        `  Schemen ${stand.schemas.size} (Zeilen ${schemaLines.length}, deaktiviert ${schemaLines.filter((l) => l.deactivated).length})`,
        `  PCRs ${stand.pcrs.size} (Zeilen ${pcrLines}), Aufrufe ${stand.calls.length}`,
        `  Diagnosen: ${[...byKind].map(([k, n]) => `${k} ${n}`).join(', ') || 'keine'}`,
        `  Fehlende Objekte: ${stand.missing.map((m) => `${m.kind}:${m.name}`).join(', ') || 'keine'}`,
        `  Unbekannte Operationen: ${[...unknownOps].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([o, n]) => `${o} ${n}`).join(', ') || 'keine'}`,
        ...['unknown-line', 'conflict', 'unclosed-bracket'].flatMap((k) =>
          byKind.has(k) ? [`  Erste ${k}:`, ...firstLines(k)] : [],
        ),
        ...formatStructureBalance(structureBalance(stand)),
        ...formatContentBalance(contentBalance(stand)),
        ...formatPcrBalance(pcrBalance(stand)),
        ...formatXrefBalance(xrefBalance(stand)),
      ].join('\n'),
    )
  }
})
