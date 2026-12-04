import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { emptyStand } from '@/model/stand'
import { addExport } from '@/parser'
import { planViews, screenshotFile } from './plan'

const fixture = (name: string) => {
  const bytes = new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'fixtures', 'rpdasc00', name)))
  const result = addExport(emptyStand(), { name, bytes })
  if (result.status === 'rejected') throw new Error(result.reason)
  return result.stand
}

describe('planViews', () => {
  test('names the objects of the six views for a Stand that has them all', () => {
    expect(planViews(fixture('diagram.fixed.txt'))).toEqual([
      { view: 'start' },
      { view: 'hauptschema-aufgeklappt', schema: 'ZD00' },
      { view: 'schema-details', schema: 'ZD00' },
      { view: 'pcr-details', pcr: 'ZDP2' },
      { view: 'pcr-aufrufbaum', pcr: 'ZDP2' },
      { view: 'diagnosen' },
    ])
  })

  test('on a tie the PCR that comes first in the Stand wins', () => {
    const plan = planViews(fixture('pcr-calls.fixed.txt'))
    expect(plan.find((p) => p.view === 'pcr-details')).toEqual({ view: 'pcr-details', pcr: 'ZP60' })
    expect(plan.find((p) => p.view === 'pcr-aufrufbaum')).toEqual({ view: 'pcr-aufrufbaum', pcr: 'ZP60' })
  })

  test('views the export does not have are skipped with a reason', () => {
    expect(planViews(fixture('single-schema.fixed.txt'))).toEqual([
      { view: 'start' },
      { view: 'hauptschema-aufgeklappt', schema: 'ZT00' },
      { view: 'schema-details', schema: 'ZT00' },
      { view: 'pcr-details', skipped: 'keine PCR im Export' },
      { view: 'pcr-aufrufbaum', skipped: 'keine PCR ruft eine PCR auf' },
      { view: 'diagnosen', skipped: 'keine Diagnosen' },
    ])
  })
})

describe('screenshotFile', () => {
  test('names export, view, theme and width, safe for the file system', () => {
    expect(screenshotFile('Kunde D000 (Prod).txt', 'pcr-details', 'dark', 375)).toBe(
      'Kunde-D000-Prod__pcr-details__dunkel__375px.png',
    )
  })
})
