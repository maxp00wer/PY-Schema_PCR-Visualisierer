import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { addExport, type ExportFile } from '@/parser'
import { fixture } from '@/test/fixture'
import { overviewGroups } from './overview'

const inline = (name: string, text: string): ExportFile => ({ name, bytes: new TextEncoder().encode(text) })

function exportTexts(file: ExportFile) {
  const result = addExport(emptyStand(), file)
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return overviewGroups(result.stand)
    .find((g) => g.id === 'exports')!
    .items.map((i) => [i.name, i.text])
}

describe('overviewGroups: exports', () => {
  it('shows the date of the list header', () => {
    expect(exportTexts(fixture('single-schema.fixed.txt'))).toEqual([['single-schema.fixed.txt', '01.12.2026']])
  })

  it('shows a fallback when the export has no header date', () => {
    expect(exportTexts(inline('no-header.fixed.txt', 'ZT00 001 COM                           Ohne Kopfzeile\n'))).toEqual([
      ['no-header.fixed.txt', 'ohne Datum'],
    ])
  })
})
