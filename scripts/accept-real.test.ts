/**
 * Abnahme mit echten Exporten: `npm run accept:real`.
 *
 * Liest jede Datei in `fixtures/private/` (gitignored, nie committen) einzeln in
 * einen leeren Stand und gibt eine Bilanz aus. Prüft nichts automatisch: Die
 * Zahlen bewertet der Mensch, z. B. „0 fehlende Objekte“ bei aufgelösten Exporten.
 * Darunter je Export die Strukturbilanz: Schemastruktur, Aufrufe und PCRs, PCR-Innenstruktur sowie Querverweis-Index (scripts/accept-real, reine Funktionen über den Stand).
 * Ohne Dateien wird der Lauf übersprungen.
 *
 * Vergleichspaare in `fixtures/private/vergleich/<name>/ausgang/*.txt` und `…/vergleich/*.txt`: Je Paar werden
 * beide Stände eingelesen, verglichen und eine Vergleichsbilanz ausgegeben (Objekte je Änderungsart, geänderte, neue
 * und entfernte Zeilen bzw. Fälle, „Änderungen darunter“ am Hauptschema, Rechenzeit ohne Einlesen). Hat das Paar eine
 * `erwartet.json`, wird die Bilanz Ausgangsstand → Vergleichsstand gegen diese Sollwerte geprüft und danach die Bilanz
 * eines zweiten Vergleichs mit getauschten Ständen („Tauschen“) gegen die daraus abgeleiteten Sollwerte, bei denen
 * „neu“ und „entfernt“ den Platz tauschen (accept-real/expected.ts).
 * Der Lauf schlägt fehl bei einem Absturz, wenn der Vergleich der Hinrichtung länger als 1 s rechnet, bei einer fehlerhaften
 * `erwartet.json` oder einer Abweichung von den Sollwerten, und zwar erst, nachdem alle Paare geprüft sind.
 * Ohne Paare wird er übersprungen.
 *
 * Dokumentationsbilanz (PROJ-6): Je Export und Hauptschema (und je weiterem Startobjekt aus den Sollwerten) wird die
 * Dokumentation in beiden Formaten erzeugt, wie die App sie herunterlädt (HTML mit eingebetteten Schriften, ohne
 * „ohne PCRs“), und aus dem Dateitext zurückgelesen. Rot wird der Lauf, wenn Schemen, Schemazeilen, PCRs, Fälle oder
 * die Einträge in „Hinweise zum Stand“ von der hier unabhängig gezählten Aufrufhülle abweichen, die Erzeugung über 1 s
 * dauert, zweimal erzeugen nicht byte-gleich ist, Markdown und HTML verschieden zählen oder die HTML-Datei einen
 * externen Verweis hat (accept-real/documentation-balance.ts). Dazu die festen Sollwerte aus
 * `fixtures/private/dokumentation/erwartet.json` (accept-real/documentation-expected.ts): Abweichung oder fehlerhafte
 * Datei ist rot; ohne Datei oder Eintrag wird deutlich „ohne Sollwerte geprüft“ gemeldet.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import type { Stand } from '@/model'
import { emptyStand } from '@/model/stand'
import { DOCUMENT_FONTS } from '@/features/documentation/fonts'
import { addExport } from '@/parser'
import { compareBalance } from './accept-real/compare-balance'
import { contentBalance } from './accept-real/content-balance'
import { countBy } from './accept-real/count'
import { checkDocumentationBalance, documentationBalance } from './accept-real/documentation-balance'
import {
  checkDocumentationExpected,
  EXPECTED_FILE,
  readDocumentationExpected,
  startsOf,
} from './accept-real/documentation-expected'
import { checkPairBothWays, readExpected } from './accept-real/expected'
import {
  formatCompareBalance,
  formatContentBalance,
  formatDocumentationBalance,
  formatPcrBalance,
  formatStructureBalance,
  formatXrefBalance,
} from './accept-real/format'
import { pcrBalance } from './accept-real/pcr-balance'
import { structureBalance } from './accept-real/structure-balance'
import { xrefBalance } from './accept-real/xref-balance'
import { PRIVATE_DIR, privateExports, privatePairs, type PrivatePair } from './paths'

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

const pairs = privatePairs()

/** Reads the exports of one side of a pair into one Stand, as „Exporte hinzufügen“ does. */
function standOf(files: PrivatePair['base']): Stand {
  let stand = emptyStand()
  for (const { name, path } of files) {
    const result = addExport(stand, { name, bytes: new Uint8Array(readFileSync(path)) })
    if (result.status === 'rejected') throw new Error(`${name}: abgelehnt (${result.reason})`)
    stand = result.stand
  }
  return stand
}

test.skipIf(pairs.length === 0)('Vergleichspaare aus fixtures/private/vergleich', () => {
  const slow: string[] = []
  const failures: string[] = []
  for (const pair of pairs) {
    const base = standOf(pair.base)
    const compare = standOf(pair.compare)
    const start = performance.now()
    const balance = compareBalance(base, compare)
    const ms = Math.round(performance.now() - start)
    if (ms > 1_000) slow.push(`${pair.name} ${ms} ms`)
    // Getauschte Richtung wie „Tauschen“ in der App: ein eigener Vergleich, ohne 1-s-Grenze.
    const swapped = compareBalance(compare, base)
    const check = checkPairBothWays(readExpected(join(pair.dir, 'erwartet.json')), balance, swapped, pair.name)
    failures.push(...check.failures)
    console.log(
      [
        `\n■ Paar ${pair.name}: Vergleich ${ms} ms`,
        `  Ausgangsstand: ${pair.base.map((f) => f.name).join(', ')}`,
        `  Vergleichsstand: ${pair.compare.map((f) => f.name).join(', ')}`,
        ...formatCompareBalance(balance),
        ...check.lines,
      ].join('\n'),
    )
  }
  expect.soft(slow, 'Vergleich über 1 s').toEqual([])
  expect(failures, 'Sollwerte aus erwartet.json').toEqual([])
})

test.skipIf(files.length === 0)('Dokumentationsbilanz der echten Exporte aus fixtures/private', () => {
  const expected = readDocumentationExpected(join(PRIVATE_DIR, EXPECTED_FILE))
  const failures = new Set<string>()
  if (expected.status === 'missing')
    console.log(`\n⚠ Dokumentation: ${EXPECTED_FILE} fehlt, alle Startobjekte werden ohne Sollwerte geprüft`)
  for (const { name, path } of files) {
    const result = addExport(emptyStand(), { name, bytes: new Uint8Array(readFileSync(path)) })
    if (result.status === 'rejected') continue
    const { starts, failures: unknown } = startsOf(result.stand, expected, name)
    for (const failure of unknown) failures.add(failure)
    if (starts.length === 0) console.log(`\n■ Dokumentation ${name}: keine Hauptschemen, nichts zu dokumentieren`)
    for (const start of starts) {
      const balance = documentationBalance(result.stand, start, DOCUMENT_FONTS)
      const problems = checkDocumentationBalance(balance, name)
      const check = checkDocumentationExpected(expected, name, start.name, balance.formats[1].counts)
      for (const failure of [...problems, ...check.failures]) failures.add(failure)
      console.log(
        [
          `\n■ Dokumentation ${name}, Startobjekt ${start.kind === 'pcr' ? 'PCR' : 'Schema'} ${start.name}`,
          ...formatDocumentationBalance(balance),
          `  Bilanz: ${problems.length === 0 ? 'passend' : `${problems.length} Abweichung(en)`}`,
          ...problems.map((p) => `    ${p}`),
          ...check.lines,
        ].join('\n'),
      )
    }
  }
  expect([...failures], 'Dokumentationsbilanz und Sollwerte aus dokumentation/erwartet.json').toEqual([])
})
