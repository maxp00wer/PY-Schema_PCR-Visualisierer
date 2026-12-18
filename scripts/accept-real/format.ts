import type { CompareBalance, KindBalance } from './compare-balance'
import type { ContentBalance, Longest } from './content-balance'
import type { Frequency } from './count'
import type { DocumentationBalance } from './documentation-balance'
import type { PcrBalance } from './pcr-balance'
import type { StructureBalance } from './structure-balance'
import type { XrefBalance } from './xref-balance'

/** German number format for the console (`19.470`, `22,5`). */
const formatNumber = (n: number) => n.toLocaleString('de-DE')

/** The Schemastruktur part of the Strukturbilanz as indented console lines (one export). */
export function formatStructureBalance(balance: StructureBalance): string[] {
  const { mainSchemas, linesPerSchema: spread, maxBracketDepth, multiCalledSchemas } = balance
  return [
    '  Strukturbilanz – Schemastruktur:',
    ...(mainSchemas.length === 0
      ? ['    Hauptschemen: keine']
      : mainSchemas.map(
          (m) =>
            `    Hauptschema ${m.name}: COPY-Tiefe ${formatNumber(m.copyDepth)}, vollständig aufgeklappt ${formatNumber(m.expandedLines)} Zeilen`,
        )),
    spread
      ? `    Zeilen je Schema: min ${formatNumber(spread.min)}, Median ${formatNumber(spread.median)}, max ${formatNumber(spread.max)}`
      : '    Zeilen je Schema: keine Schemen',
    `    Klammertiefe max: ${formatNumber(maxBracketDepth)}`,
    `    Mehrfach aufgerufene Unterschemen (Top 10): ${
      multiCalledSchemas.map((s) => `${s.name} ${formatNumber(s.callingLines)}`).join(', ') || 'keine'
    }`,
  ]
}

const plural = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`

/** The PCR-Innenstruktur part of the Strukturbilanz as indented console lines (one export). */
export function formatPcrBalance(balance: PcrBalance): string[] {
  const { linesPerPcr: l, largestPcrs, wageTypesPerBranch: w, onlyAllWageTypes, lines, operationsPerCase: o } = balance
  return [
    '  Strukturbilanz – PCR-Innenstruktur:',
    l
      ? `    Zeilen je PCR: min ${formatNumber(l.min)}, Median ${formatNumber(l.median)}, p90 ${formatNumber(l.p90)}, max ${formatNumber(l.max)}`
      : '    Zeilen je PCR: keine PCRs',
    `    Größte PCRs (Top 5): ${
      largestPcrs.map((p) => `${p.name} ${plural(p.lines, 'Zeile', 'Zeilen')} ${plural(p.branches, 'Zweig', 'Zweige')}`).join(', ') ||
      'keine'
    }`,
    w
      ? `    Lohnarten je ESG-Zweig: Median ${formatNumber(w.median)}, max ${formatNumber(w.max)}`
      : '    Lohnarten je ESG-Zweig: keine Zweige',
    `    PCRs nur mit Lohnart ****: ${formatNumber(onlyAllWageTypes.pcrs)}, davon nur mit ESG *: ${formatNumber(onlyAllWageTypes.onlyAllEsg)}`,
    `    Folgezeilen ${formatNumber(lines.followUp)}, Zeilen mit Kommentar ${formatNumber(lines.withComment)}, Zeilen ohne Operation ${formatNumber(lines.withoutOperation)}`,
    o
      ? `    Operationen je Fall: Median ${formatNumber(o.median)}, p99 ${formatNumber(o.p99)}, max ${formatNumber(o.max)}`
      : '    Operationen je Fall: keine Fälle',
  ]
}

const frequencies = (list: readonly Frequency[]) => list.map((f) => `${f.name} ${formatNumber(f.count)}`).join(', ') || 'keine'

const longest = (l: Longest | undefined, none: string) =>
  l ? `${formatNumber(l.length)} Zeichen (${l.object}, ${l.source.fileName} Z. ${l.source.line})` : none

/** The Aufrufe-und-PCRs part of the Strukturbilanz as indented console lines (one export). */
export function formatContentBalance(balance: ContentBalance): string[] {
  const { calls, pcrs, cases, frequent, longest: lengths } = balance
  return [
    '  Strukturbilanz – Aufrufe und PCRs:',
    `    Aufrufe: Schema → Schema ${formatNumber(calls.schemaToSchema)}, Schema → PCR ${formatNumber(calls.schemaToPcr)}, PCR → PCR ${formatNumber(calls.pcrToPcr)}, deaktiviert ${formatNumber(calls.deactivated)}`,
    `    PCR → PCR-Kettentiefe max (Aufrufe): ${formatNumber(pcrs.maxChainDepth)}, PCRs mit Selbstaufruf: ${formatNumber(pcrs.selfCalling)}`,
    `    ESG-Zweige je PCR: ${
      pcrs.branchesPerPcr
        .map(
          (b) =>
            `${formatNumber(b.branches)} ${b.branches === 1 ? 'Zweig' : 'Zweige'} ${formatNumber(b.pcrs)} ${b.pcrs === 1 ? 'PCR' : 'PCRs'}`,
        )
        .join(', ') || 'keine PCRs'
    }`,
    `    Fälle ${formatNumber(cases.count)}, Falltiefe max (Ergebnisse): ${formatNumber(cases.maxDepth)}, Fälle ohne Elternfall: ${formatNumber(cases.withoutParent)}`,
    `    Häufigste Funktionen (Top 15): ${frequencies(frequent.functions)}`,
    `    Häufigste Operationen (Top 15): ${frequencies(frequent.operations)}`,
    `    Häufigste Lohnarten (Top 15): ${frequencies(frequent.wageTypes)}`,
    `    Längste Schemazeile: ${longest(lengths.schemaLine, 'keine')}`,
    `    Längste PCR-Zeile: ${longest(lengths.pcrLine, 'keine')}`,
    `    Längster Text: ${longest(lengths.text, 'keiner')}`,
  ]
}

/** The Querverweis-Index part of the Strukturbilanz as indented console lines (one export). */
export function formatXrefBalance(balance: XrefBalance): string[] {
  const { wageTypes: w, hitsPerWageType: h, pcrsPerOperation: p, onlyViaDeactivated: d } = balance
  return [
    '  Strukturbilanz – Querverweis-Index:',
    `    Lohnarten ${formatNumber(w.count)}: nur verarbeitet ${formatNumber(w.onlyProcessed)}, nur erzeugt ${formatNumber(w.onlyGenerated)}, beides ${formatNumber(w.both)}`,
    h
      ? `    Fundstellen je Lohnart: Median ${formatNumber(h.median)}, p90 ${formatNumber(h.p90)}, max ${formatNumber(h.max)}`
      : '    Fundstellen je Lohnart: keine Lohnarten',
    `    Lohnarten mit den meisten Fundstellen (Top 10): ${frequencies(balance.mostHitWageTypes)}`,
    `    Operationen ${formatNumber(balance.operations)}, PCRs je Operation: ${
      p ? `Median ${formatNumber(p.median)}, max ${formatNumber(p.max)}` : 'keine Operationen'
    }`,
    `    Operationen in den meisten PCRs (Top 10): ${frequencies(balance.mostUsedOperations)}`,
    `    Treffer nur über deaktivierte Aufrufe erreichbar: Aufrufe ${formatNumber(d.calls)}, Operationen ${formatNumber(d.operations)}, Lohnarten ${formatNumber(d.wageTypes)}`,
  ]
}

const CHANGE_LABELS = { changed: 'geändert', added: 'neu', removed: 'entfernt', noncomparable: 'nicht vergleichbar', unchanged: 'unverändert' } as const

/** The Vergleichsbilanz of one Vergleichspaar as indented console lines. */
export function formatCompareBalance(balance: CompareBalance): string[] {
  const kind = (label: string, unit: string, { objects, counts }: KindBalance) =>
    `    ${label}: ${(['changed', 'added', 'removed', 'noncomparable', 'unchanged'] as const)
      .map((c) => `${CHANGE_LABELS[c]} ${formatNumber(objects[c])}`)
      .join(', ')}; ${unit} geändert ${formatNumber(counts.changed)}, neu ${formatNumber(counts.added)}, entfernt ${formatNumber(counts.removed)}`
  return [
    `  Vergleichsbilanz${balance.identical ? ': Keine Unterschiede' : ':'}`,
    kind('Schemen', 'Zeilen', balance.schemas),
    kind('PCRs', 'Fälle', balance.pcrs),
    ...(balance.mainSchemas.length === 0
      ? ['    Hauptschemen: keine']
      : balance.mainSchemas.map(
          (m) =>
            `    Hauptschema ${m.name}: ${CHANGE_LABELS[m.change]}, ${m.below ? 'Änderungen darunter' : 'keine Änderungen darunter'}`,
        )),
  ]
}

/**
 * The Dokumentationsbilanz of one Startobjekt as indented console lines: the independently counted Aufrufhülle, then
 * per format time, size, Byte-Gleichheit and what the Dokument contains.
 */
export function formatDocumentationBalance(balance: DocumentationBalance): string[] {
  const c = balance.closure
  return [
    `  Aufrufhülle: ${plural(c.schemen, 'Schema', 'Schemen')}, ${plural(c.schemazeilen, 'Schemazeile', 'Schemazeilen')}, ` +
      `${plural(c.pcrs, 'PCR', 'PCRs')}, ${plural(c.faelle, 'Fall', 'Fälle')}; nicht enthalten ${formatNumber(c.nichtEnthalten)}, ` +
      `fehlend ${formatNumber(c.fehlend)}, Diagnosen ${formatNumber(c.diagnosen)}`,
    ...balance.formats.map(({ format, ms, bytes, identical, counts: d }) =>
      [
        `  ${format === 'html' ? 'HTML' : 'Markdown'}: ${formatNumber(ms)} ms, ${formatNumber(Math.round(bytes / 1024))} KB, ${identical ? 'byte-gleich' : 'NICHT byte-gleich'}`,
        `Dokument ${formatNumber(d.schemen)} / ${formatNumber(d.schemazeilen)} / ${formatNumber(d.pcrs)} / ${formatNumber(d.faelle)}`,
        `nur deaktiviert ${formatNumber(d.nurDeaktiviert)}, nicht enthalten ${formatNumber(d.nichtEnthalten)}, fehlend ${formatNumber(d.fehlend)}, Diagnosen ${formatNumber(d.diagnosen)}`,
      ].join('; '),
    ),
  ]
}
