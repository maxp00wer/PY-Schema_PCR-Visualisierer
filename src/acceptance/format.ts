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
