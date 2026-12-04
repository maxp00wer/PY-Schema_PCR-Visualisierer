import { describe, expect, test } from 'vitest'
import { summarizeLayoutProblems, type ElementInfo, type LayoutProblem } from './layout'

const code = (text: string): ElementInfo => ({ tag: 'code', classes: 'min-w-0 flex-1 font-mono', label: null, text })
const source = (text: string): ElementInfo => ({ tag: 'span', classes: 'shrink-0 font-mono', label: null, text })

describe('summarizeLayoutProblems', () => {
  test('one header per kind of element (pair) with the count, then every hit below it', () => {
    const problems: LayoutProblem[] = [
      { kind: 'overflow', element: code('ZT00 001 COM Text'), contentPx: 512, boxPx: 194 },
      { kind: 'overlap', element: code('ZT00 001 COM Text'), other: source('lang.txt:4'), overlapPx: 120 },
      { kind: 'overflow', element: code('ZT00 002 COM Text'), contentPx: 530, boxPx: 194 },
      { kind: 'overlap', element: code('ZT00 002 COM Text'), other: source('lang.txt:5'), overlapPx: 130 },
      { kind: 'overflow', element: { tag: 'h2', classes: '', label: 'Titel', text: 'Sehr langer Titel' }, contentPx: 300, boxPx: 200 },
    ]
    expect(summarizeLayoutProblems(problems)).toEqual([
      'Überlauf 2×: <code class="min-w-0 flex-1 font-mono">',
      '  „ZT00 001 COM Text“ (Inhalt 512 px, Platz 194 px)',
      '  „ZT00 002 COM Text“ (Inhalt 530 px, Platz 194 px)',
      'Überlagerung 2×: <code class="min-w-0 flex-1 font-mono"> ↔ <span class="shrink-0 font-mono">',
      '  „ZT00 001 COM Text“ ↔ „lang.txt:4“ (120 px)',
      '  „ZT00 002 COM Text“ ↔ „lang.txt:5“ (130 px)',
      'Überlauf 1×: <h2 aria-label="Titel">',
      '  „Sehr langer Titel“ (Inhalt 300 px, Platz 200 px)',
    ])
  })

  test('nothing found, nothing to report', () => {
    expect(summarizeLayoutProblems([])).toEqual([])
  })
})
