import { describe, expect, it } from 'vitest'
import type { SchemaLine } from '@/model'
import { lineLabel } from './line-label'

const line = (fields: Partial<SchemaLine>): SchemaLine => ({
  schema: 'ZD00',
  lineNo: '005',
  function: '',
  par1: '',
  par2: '',
  par3: '',
  par4: '',
  deactivated: false,
  text: '',
  raw: '',
  source: { fileName: 'x', line: 1 },
  ...fields,
})

describe('lineLabel', () => {
  it('shows line number, Funktion, Par1–Par4 and text in printed column widths', () => {
    expect(lineLabel(line({ function: 'COPY', par1: 'ZD10', text: 'Erster Aufruf' }))).toBe(
      '005 COPY  ZD10                Erster Aufruf',
    )
    expect(lineLabel(line({ function: 'PRINT', par1: 'NP', par2: 'IT' }))).toBe('005 PRINT NP   IT')
  })
})
