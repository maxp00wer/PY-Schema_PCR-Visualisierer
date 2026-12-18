import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { addExport } from '@/parser'
import { generateD000Export, PCRS, SUBSCHEMAS } from '@/test/d000-load'
import { createDocumentation, type DocumentationFormat } from './documentation'
import { DOCUMENT_FONTS } from './fonts'

describe('Dokumentation: performance', () => {
  it.each<DocumentationFormat>(['html', 'markdown'])(
    'documents the Hauptschema of a Stand the size of the real D000 as %s in under 1 s',
    (format) => {
      const result = addExport(emptyStand(), { name: 'documentation-performance.fixed.txt', bytes: generateD000Export() })
      if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
      const stand = result.stand
      expect(stand.mainSchemas).toEqual(['ZPER'])

      const start = performance.now()
      const documentation = createDocumentation(stand, {
        start: { kind: 'schema', name: 'ZPER' },
        format,
        fonts: format === 'html' ? DOCUMENT_FONTS : undefined,
      })
      const elapsed = performance.now() - start

      expect(documentation.counts).toMatchObject({ schemas: SUBSCHEMAS + 1, pcrs: PCRS })
      expect(documentation.content.length).toBeGreaterThan(500_000)
      expect(elapsed).toBeLessThan(1_000)
    },
  )
})
