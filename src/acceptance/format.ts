import type { ContentBalance, Frequency, Longest } from './content-balance'
import type { StructureBalance } from './structure-balance'

/** German number format for the console (`19.470`, `22,5`). */
const num = (n: number) => n.toLocaleString('de-DE')

/** The Schemastruktur part of the Strukturbilanz as indented console lines (one export). */
export function formatStructureBalance(balance: StructureBalance): string[] {
  const { mainSchemas, linesPerSchema: spread, maxBracketDepth, multiCalledSchemas } = balance
  return [
    '  Strukturbilanz – Schemastruktur:',
    ...(mainSchemas.length === 0
      ? ['    Hauptschemen: keine']
      : mainSchemas.map(
          (m) =>
            `    Hauptschema ${m.name}: COPY-Tiefe ${num(m.copyDepth)}, vollständig aufgeklappt ${num(m.expandedLines)} Zeilen`,
        )),
    spread
      ? `    Zeilen je Schema: min ${num(spread.min)}, Median ${num(spread.median)}, max ${num(spread.max)}`
      : '    Zeilen je Schema: keine Schemen',
    `    Klammertiefe max: ${num(maxBracketDepth)}`,
    `    Mehrfach aufgerufene Unterschemen (Top 10): ${
      multiCalledSchemas.map((s) => `${s.name} ${num(s.callingLines)}`).join(', ') || 'keine'
    }`,
  ]
}

const frequencies = (list: readonly Frequency[]) => list.map((f) => `${f.name} ${num(f.count)}`).join(', ') || 'keine'

const longest = (l: Longest | undefined, none: string) =>
  l ? `${num(l.length)} Zeichen (${l.object}, ${l.source.fileName} Z. ${l.source.line})` : none

/** The Aufrufe-und-PCRs part of the Strukturbilanz as indented console lines (one export). */
export function formatContentBalance(balance: ContentBalance): string[] {
  const { calls, pcrs, frequent, longest: lengths } = balance
  return [
    '  Strukturbilanz – Aufrufe und PCRs:',
    `    Aufrufe: Schema → Schema ${num(calls.schemaToSchema)}, Schema → PCR ${num(calls.schemaToPcr)}, PCR → PCR ${num(calls.pcrToPcr)}, deaktiviert ${num(calls.deactivated)}`,
    `    PCR → PCR-Kettentiefe max: ${num(pcrs.maxChainDepth)}, PCRs mit Selbstaufruf: ${num(pcrs.selfCalling)}`,
    `    ESG-Zweige je PCR: ${
      pcrs.branchesPerPcr
        .map(
          (b) =>
            `${num(b.branches)} ${b.branches === 1 ? 'Zweig' : 'Zweige'} ${num(b.pcrs)} ${b.pcrs === 1 ? 'PCR' : 'PCRs'}`,
        )
        .join(', ') || 'keine PCRs'
    }`,
    `    Häufigste Funktionen (Top 15): ${frequencies(frequent.functions)}`,
    `    Häufigste Operationen (Top 15): ${frequencies(frequent.operations)}`,
    `    Häufigste Lohnarten (Top 15): ${frequencies(frequent.wageTypes)}`,
    `    Längste Schemazeile: ${longest(lengths.schemaLine, 'keine')}`,
    `    Längste PCR-Zeile: ${longest(lengths.pcrLine, 'keine')}`,
    `    Längster Text: ${longest(lengths.text, 'keiner')}`,
  ]
}
