import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { addExport } from './index'

const SEP = '-'.repeat(80)
const name = (prefix: string, n: number) => prefix + n.toString(36).toUpperCase().padStart(3, '0')
const tab = (...fields: string[]) => fields.join('\t')
const fixed = (s: string, n: string, f: string, p1: string, p2: string, flag: string, text: string) =>
  `${s} ${n} ${f.padEnd(5)} ${p1.padEnd(4)} ${p2.padEnd(4)}           ${flag || ' '}   ${text}`

/**
 * Generates a synthetic export the size of a full customer schema: one main schema
 * calling `subSchemas` subschemas inline; every subschema calls PCRs with a printed
 * block (some PCRs printed again at a later call), with page headers in between.
 */
function generate(variant: 'tab' | 'fixed', subSchemas: number): string {
  const schemaLine = (s: string, n: number, f: string, p1: string, p2: string, flag: string, text: string) => {
    const no = String(n).padStart(3, '0')
    return variant === 'tab' ? tab(s, no, f, p1, p2, '', '', flag, text) : fixed(s, no, f, p1, p2, flag, text)
  }
  const lines: string[] = []
  let page = 1
  const header = () => lines.push(`01.12.2026   Schemen und Rechenregeln drucken   ${page++}`, SEP, '')
  header()
  let pcr = 0
  for (let i = 0; i < subSchemas; i++) {
    const sub = name('Y', i)
    lines.push(schemaLine('ZPER', i + 1, 'COPY', sub, '', '', `Unterschema ${i}`))
    for (let n = 1; n <= 10; n++) {
      const target = n % 5 === 0 && pcr > 0 ? name('X', pcr - 1) : name('X', pcr++)
      lines.push(schemaLine(sub, n, 'PIT', target, 'GEN', n === 7 ? '*' : '', `Regel ${n} für Lohnarten`))
      lines.push(`${target}*****         DAMT?0`)
      lines.push(`${target}*****<       1 ZERO=     ADDWTE*    Kommentar`)
      lines.push(`${target}*****=       1 NUM=&ZT01 ADDWT1000 RTE=      MULTINRA`)
    }
    if (i % 3 === 2) header()
  }
  return lines.join('\n')
}

describe.each(['tab', 'fixed'] as const)('addExport: performance (%s)', (variant) => {
  it('reads a generated export with about 15,000 lines in under one second', () => {
    const text = generate(variant, 350)
    const bytes = new TextEncoder().encode(text)
    expect(text.split('\n').length).toBeGreaterThan(14_500)
    expect(text.split('\n').length).toBeLessThan(16_000)

    const start = performance.now()
    const result = addExport(emptyStand(), { name: `performance.${variant}.txt`, bytes })
    const elapsed = performance.now() - start

    expect(result.status).toBe('accepted')
    if (result.status === 'accepted') {
      expect(result.stand.schemas.size).toBe(351)
      expect(result.diagnoses).toEqual([])
    }
    expect(elapsed).toBeLessThan(1000)
  })
})
