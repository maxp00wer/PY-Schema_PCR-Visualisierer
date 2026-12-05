import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { addExport } from './index'

const SEP = '-'.repeat(80)
const name = (prefix: string, n: number) => prefix + n.toString(36).toUpperCase().padStart(3, '0')
const fixed = (s: string, n: string, f: string, p1: string, p2: string, flag: string, text: string) =>
  `${s} ${n} ${f.padEnd(5)} ${p1.padEnd(4)} ${p2.padEnd(4)}           ${flag || ' '}   ${text}`

/**
 * Lines of a PCR print, in key order (as RPDASC00 prints them): a decision (DAMT?0)
 * with three sub-cases, one of them with two sub-cases of its own.
 */
const pcrLines = (pcr: string) => [
  `${pcr}*****         DAMT?0`,
  `${pcr}*****0       1 AMT?1`,
  `${pcr}*****0 *     1 ADDWT3000`,
  `${pcr}*****0 1     1 ADDWT2000`,
  `${pcr}*****<       1 ZERO=     ADDWTE*    Kommentar`,
  `${pcr}*****=       1 NUM=&ZT01 ADDWT1000 RTE=      MULTINRA`,
]

/** How often every PCR is printed: RPDASC00 prints a PCR again at every call (real D000: ~16 times). */
const PRINTS_PER_PCR = 10
/** PCR calls per subschema. */
const CALLS_PER_SUBSCHEMA = 10

/**
 * Generates a synthetic export the size of a full customer schema: one main schema
 * calling `subSchemas` subschemas inline; every subschema calls {@link CALLS_PER_SUBSCHEMA}
 * PCRs, each with a printed block. Like RPDASC00, every PCR is printed again at each of
 * its calls ({@link PRINTS_PER_PCR} calls per PCR, spread over the export and its pages);
 * the first print of every subschema continues on the next page.
 */
function generate(subSchemas: number): string {
  const schemaLine = (s: string, n: number, f: string, p1: string, p2: string, flag: string, text: string) => {
    const no = String(n).padStart(3, '0')
    return fixed(s, no, f, p1, p2, flag, text)
  }
  const calls = subSchemas * CALLS_PER_SUBSCHEMA
  const pcrCount = Math.ceil(calls / PRINTS_PER_PCR)
  const lines: string[] = []
  let page = 1
  const header = () => lines.push(`01.12.2026   Schemen und Rechenregeln drucken   ${page++}`, SEP, '')
  header()
  let call = 0
  for (let i = 0; i < subSchemas; i++) {
    const sub = name('Y', i)
    lines.push(schemaLine('ZPER', i + 1, 'COPY', sub, '', '', `Unterschema ${i}`))
    for (let n = 1; n <= CALLS_PER_SUBSCHEMA; n++) {
      const target = name('X', call++ % pcrCount)
      lines.push(schemaLine(sub, n, 'PIT', target, 'GEN', n === 7 ? '*' : '', `Regel ${n} für Lohnarten`))
      const print = pcrLines(target)
      if (n === 1) {
        lines.push(...print.slice(0, 3))
        header()
        lines.push(...print.slice(3))
      } else lines.push(...print)
    }
    if (i % 3 === 2) header()
  }
  return lines.join('\n')
}

describe('addExport: performance', () => {
  it('reads a generated export with about 25,000 lines, every PCR printed 10 times, in under half a second', () => {
    const text = generate(350)
    const bytes = new TextEncoder().encode(text)
    expect(text.split('\n').length).toBeGreaterThan(14_500)
    expect(text.split('\n').length).toBeLessThan(27_000)
    // Like RPDASC00, every PCR is printed again at every call: printed / unique PCR lines ≥ 10.
    const pcrLinesPrinted = text.split('\n').filter((l) => /^X/.test(l))
    expect(pcrLinesPrinted.length / new Set(pcrLinesPrinted).size).toBeGreaterThanOrEqual(PRINTS_PER_PCR)

    const start = performance.now()
    const result = addExport(emptyStand(), { name: 'performance.fixed.txt', bytes })
    const elapsed = performance.now() - start

    expect(result.status).toBe('accepted')
    if (result.status === 'accepted') {
      expect(result.stand.schemas.size).toBe(351)
      expect(result.diagnoses).toEqual([])
      // A print continued on the next page stays one print: each PCR has one occurrence per call.
      expect(result.stand.pcrs.get(name('X', 0))!.occurrences).toHaveLength(PRINTS_PER_PCR)
    }
    expect(elapsed).toBeLessThan(500)
  })
})
