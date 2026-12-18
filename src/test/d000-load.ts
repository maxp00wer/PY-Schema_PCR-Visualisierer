/**
 * Synthetic export the size of the real D000 (PROJ-5 performance), shared by the performance tests of the Vergleich
 * and the Dokumentation. Unterschemen are named `Y…`, PCRs `X…` (see `name`); the Hauptschema is `ZPER`.
 */
const SEP = '-'.repeat(80)
export const name = (prefix: string, n: number) => prefix + n.toString(36).toUpperCase().padStart(3, '0')
const schemaLine = (s: string, n: number, f: string, p1: string, p2: string, text: string) =>
  `${s} ${String(n).padStart(3, '0')} ${f.padEnd(5)} ${p1.padEnd(4)} ${p2.padEnd(4)}               ${text}`

/** Size of the real D000: about 104 Schemen with 2,440 Zeilen, 494 PCRs with 6,862 Fällen. */
export const SUBSCHEMAS = 103
const LINES_PER_SUBSCHEMA = 23
export const PCRS = 494
const WAGE_TYPES = ['****', '/101', '/102']

/** Lines of one wage type of a PCR: a decision with sub-cases, one of them with sub-cases of its own. */
const wageTypeLines = (pcr: string, wt: string, decision: string, dropLast: boolean) => {
  const lines = [
    `${pcr}*${wt}         D${decision}`,
    `${pcr}*${wt}0       1 AMT?1`,
    `${pcr}*${wt}0 *     1 ADDWT3000`,
    `${pcr}*${wt}0 1     1 ADDWT2000`,
    `${pcr}*${wt}<       1 ZERO=     ADDWTE*    Kommentar`,
    `${pcr}*${wt}=       1 NUM=&ZT01 ADDWT1000 RTE=      MULTINRA`,
  ]
  return dropLast ? lines.slice(0, -1) : lines
}

/**
 * Synthetic export the size of the real D000. The `modified` copy differs slightly: changed texts and parameters,
 * inserted Schemazeilen (the following lines renumbered), a removed Unterschema, a new PCR, changed Entscheidungen
 * and removed Fälle.
 */
export function generateD000Export(modified = false): Uint8Array {
  const lines: string[] = []
  let page = 1
  const header = () => lines.push(`01.12.2026   Schemen und Rechenregeln drucken   ${page++}`, SEP, '')
  const printed = new Set<string>()
  const printPcr = (pcr: string, n: number) => {
    if (printed.has(pcr)) return
    printed.add(pcr)
    const decision = modified && n % 25 === 0 ? 'AMT?1' : 'AMT?0'
    for (const wt of WAGE_TYPES) lines.push(...wageTypeLines(pcr, wt, decision, modified && n % 30 === 0 && wt === '/102'))
  }
  header()
  let call = 0
  for (let i = 0; i < SUBSCHEMAS; i++) {
    if (modified && i === SUBSCHEMAS - 1) continue
    const sub = name('Y', i)
    lines.push(schemaLine('ZPER', i + 1, 'COPY', sub, '', `Unterschema ${i}`))
    let no = 1
    for (let n = 1; n <= LINES_PER_SUBSCHEMA; n++) {
      if (modified && i % 20 === 0 && n === 5) lines.push(schemaLine(sub, no++, 'COM', '', '', 'Neue Zeile'))
      const pcrNo = call++ % PCRS
      const target = name('X', pcrNo)
      const text = modified && n % 10 === 0 ? `Regel ${n} geaendert` : `Regel ${n} für Lohnarten`
      const p2 = modified && i % 15 === 0 && n === 3 ? 'NOAB' : 'GEN'
      lines.push(schemaLine(sub, no++, 'PIT', target, p2, text))
      printPcr(target, pcrNo)
    }
    if (modified && i === 0) {
      lines.push(schemaLine(sub, no++, 'PIT', 'XNEU', 'GEN', 'Neue PCR'))
      printPcr('XNEU', 1)
    }
    if (i % 3 === 2) header()
  }
  return new TextEncoder().encode(lines.join('\n'))
}
