import { describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport } from './index'

const file = 'brackets-deactivated-start.fixed.txt'

function load() {
  const result = addExport(emptyStand(), fixture(file))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

const bracketDiagnoses = (subject: string) =>
  load().diagnoses.filter((d) => d.kind === 'unclosed-bracket' && d.subject === subject)

describe('addExport: active bracket end whose start is deactivated', () => {
  it('gives no diagnosis for deactivated IF and ELSE with an active ENDIF, and keeps the inner active IF/ENDIF', () => {
    expect(bracketDiagnoses('ZT52')).toEqual([])
    expect(load().schemas.get('ZT52')!.brackets).toEqual([{ kind: 'if', start: 4, end: 6, children: [] }])
  })

  it('gives no diagnosis for a simple deactivated IF with an active ENDIF', () => {
    expect(bracketDiagnoses('ZT53')).toEqual([])
    expect(load().schemas.get('ZT53')!.brackets).toEqual([])
  })

  it('treats BLOCK BEG/END and LPBEG/LPEND the same way', () => {
    expect(bracketDiagnoses('ZT54')).toEqual([])
    expect(load().schemas.get('ZT54')!.brackets).toEqual([])
  })

  it('still reports an end without any start and an open active start', () => {
    expect(bracketDiagnoses('ZT55')).toEqual([
      {
        kind: 'unclosed-bracket',
        severity: 'warning',
        sources: [{ fileName: file, line: 31 }],
        text: 'ZT55 003 ENDIF                         Ende ohne Anfang',
        subject: 'ZT55',
      },
      {
        kind: 'unclosed-bracket',
        severity: 'warning',
        sources: [{ fileName: file, line: 32 }],
        text: 'ZT55 004 IF                            Nie geschlossen',
        subject: 'ZT55',
      },
    ])
  })
})
