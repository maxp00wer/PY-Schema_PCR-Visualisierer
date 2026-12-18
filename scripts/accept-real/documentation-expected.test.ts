import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { emptyStand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import type { DocumentCounts } from './documentation-balance'
import {
  checkDocumentationExpected,
  parseDocumentationExpected,
  readDocumentationExpected,
  startsOf,
  type DocumentationExpectedResult,
} from './documentation-expected'

const FILE = 'dokumentation/erwartet.json'

// Synthetic Sollwerte, never those of a real export.
const counts: DocumentCounts = {
  schemen: 4,
  schemazeilen: 18,
  pcrs: 4,
  faelle: 4,
  nurDeaktiviert: 1,
  nichtEnthalten: 0,
  fehlend: 1,
  diagnosen: 2,
}
const valid = { 'documentation.fixed.txt': { ZDO0: counts, ZDO1: { ...counts, schemen: 2 } }, 'leer.txt': {} }

const invalid = (text: string) => {
  const result = parseDocumentationExpected(text, FILE)
  if (result.status !== 'invalid') throw new Error(`expected invalid, got ${result.status}`)
  return result.errors
}

describe('parseDocumentationExpected: Sollwerte der Dokumentation', () => {
  it('reads a valid file', () => {
    expect(parseDocumentationExpected(JSON.stringify(valid), FILE)).toEqual({ status: 'ok', expected: valid })
  })

  it('rejects invalid JSON, naming the file', () => {
    const errors = invalid('{ "D000.txt": ')
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatch(/^dokumentation\/erwartet\.json: kein gültiges JSON \(/)
  })

  it('rejects a wrong shape, naming export, Startobjekt and key', () => {
    const { fehlend: _, ...withoutMissing } = counts
    expect(
      invalid(
        JSON.stringify({
          'A.txt': { ZDO0: { ...withoutMissing, pcrs: -1, faelle: 1.5, extra: 0 } },
          'B.txt': { ZDO0: '4' },
          'C.txt': [],
        }),
      ),
    ).toEqual([
      'dokumentation/erwartet.json: A.txt › ZDO0 › pcrs: muss eine ganze Zahl ab 0 sein, ist -1',
      'dokumentation/erwartet.json: A.txt › ZDO0 › faelle: muss eine ganze Zahl ab 0 sein, ist 1.5',
      'dokumentation/erwartet.json: A.txt › ZDO0 › fehlend: Schlüssel fehlt',
      'dokumentation/erwartet.json: A.txt › ZDO0 › extra: unbekannter Schlüssel',
      'dokumentation/erwartet.json: B.txt › ZDO0: muss ein Objekt sein, ist "4"',
      'dokumentation/erwartet.json: C.txt: muss ein Objekt sein, ist []',
    ])
    expect(invalid('[]')).toEqual(['dokumentation/erwartet.json: oberste Ebene: muss ein Objekt sein, ist []'])
  })
})

describe('readDocumentationExpected', () => {
  let dir: string | undefined
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

  it('gives „missing“ without a file and reads an existing one', () => {
    dir = mkdtempSync(join(tmpdir(), 'dokumentation-'))
    const path = join(dir, 'erwartet.json')
    expect(readDocumentationExpected(path)).toEqual({ status: 'missing' })
    writeFileSync(path, JSON.stringify(valid))
    expect(readDocumentationExpected(path)).toEqual({ status: 'ok', expected: valid })
    writeFileSync(path, '{')
    expect(readDocumentationExpected(path).status).toBe('invalid')
  })
})

describe('checkDocumentationExpected: Dokument gegen Sollwerte', () => {
  const ok: DocumentationExpectedResult = { status: 'ok', expected: valid }

  it('passes when every value matches', () => {
    expect(checkDocumentationExpected(ok, 'documentation.fixed.txt', 'ZDO0', counts)).toEqual({
      lines: ['  Sollwerte: passend'],
      failures: [],
    })
  })

  it('fails for every Abweichung, naming export, Startobjekt, key, Soll and Ist', () => {
    const check = checkDocumentationExpected(ok, 'documentation.fixed.txt', 'ZDO0', { ...counts, pcrs: 3, diagnosen: 5 })
    expect(check.failures).toEqual([
      'documentation.fixed.txt, Startobjekt ZDO0: pcrs Soll 4, Ist 3',
      'documentation.fixed.txt, Startobjekt ZDO0: diagnosen Soll 2, Ist 5',
    ])
    expect(check.lines).toEqual([
      '  Sollwerte: 2 Abweichungen',
      '    documentation.fixed.txt, Startobjekt ZDO0: pcrs Soll 4, Ist 3',
      '    documentation.fixed.txt, Startobjekt ZDO0: diagnosen Soll 2, Ist 5',
    ])
  })

  it('checks without Sollwerte, but says so, when the file or the entry is missing', () => {
    const message = '  Sollwerte: ⚠ ohne Sollwerte geprüft'
    expect(checkDocumentationExpected({ status: 'missing' }, 'documentation.fixed.txt', 'ZDO0', counts)).toEqual({
      lines: [`${message} (dokumentation/erwartet.json fehlt)`],
      failures: [],
    })
    expect(checkDocumentationExpected(ok, 'D000.txt', 'ZDO0', counts)).toEqual({
      lines: [`${message} (kein Eintrag für Export D000.txt)`],
      failures: [],
    })
    expect(checkDocumentationExpected(ok, 'documentation.fixed.txt', 'ZDO9', counts)).toEqual({
      lines: [`${message} (kein Eintrag für Startobjekt ZDO9)`],
      failures: [],
    })
  })

  it('matches export names regardless of Unicode normalisation', () => {
    const expected = { ['D000_Prüfung.txt'.normalize('NFD')]: { D000: counts } }
    expect(
      checkDocumentationExpected({ status: 'ok', expected }, 'D000_Prüfung.txt'.normalize('NFC'), 'D000', counts).lines,
    ).toEqual(['  Sollwerte: passend'])
  })

  it('makes an invalid file a failure', () => {
    const check = checkDocumentationExpected({ status: 'invalid', errors: ['x: kaputt'] }, 'A.txt', 'ZDO0', counts)
    expect(check).toEqual({ lines: ['  Sollwerte: dokumentation/erwartet.json fehlerhaft', '    x: kaputt'], failures: ['x: kaputt'] })
  })
})

describe('startsOf: Startobjekte of an export', () => {
  const result = addExport(emptyStand(), fixture('documentation.fixed.txt'))
  if (result.status !== 'accepted') throw new Error('expected accepted')
  const stand = result.stand

  it('documents every Hauptschema, also without Sollwerte', () => {
    expect(startsOf(stand, { status: 'missing' }, 'documentation.fixed.txt')).toEqual({
      starts: [{ kind: 'schema', name: 'ZDO0' }],
      failures: [],
    })
  })

  it('adds the further Startobjekte of the Sollwerte, and fails for one not in the Stand', () => {
    const expected = { 'documentation.fixed.txt': { ZDO0: counts, ZDO1: counts, ZDPA: counts, ZXXX: counts } }
    expect(startsOf(stand, { status: 'ok', expected }, 'documentation.fixed.txt')).toEqual({
      starts: [
        { kind: 'schema', name: 'ZDO0' },
        { kind: 'schema', name: 'ZDO1' },
        { kind: 'pcr', name: 'ZDPA' },
      ],
      failures: ['documentation.fixed.txt, Startobjekt ZXXX: weder Schema noch PCR im Stand (dokumentation/erwartet.json)'],
    })
  })
})
