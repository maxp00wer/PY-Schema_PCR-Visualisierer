import { describe, expect, it } from 'vitest'
import type { CompareBalance, KindBalance } from './compare-balance'
import { checkPairBothWays, FORWARD, SWAPPED, swapExpected, type Expected } from './expected'

const expected: Expected = {
  schemen: {
    objekte: { unveraendert: 5, geaendert: 2, neu: 1, entfernt: 3, nichtVergleichbar: 4 },
    zeilen: { geaendert: 6, neu: 7, entfernt: 8 },
  },
  pcrs: {
    objekte: { unveraendert: 9, geaendert: 10, neu: 11, entfernt: 0, nichtVergleichbar: 12 },
    faelle: { geaendert: 13, neu: 14, entfernt: 15 },
  },
}

describe('swapExpected: Sollwerte der getauschten Richtung', () => {
  it('swaps neu and entfernt for objects and Zeilen/Fälle, keeps everything else', () => {
    expect(swapExpected(expected)).toEqual({
      schemen: {
        objekte: { unveraendert: 5, geaendert: 2, neu: 3, entfernt: 1, nichtVergleichbar: 4 },
        zeilen: { geaendert: 6, neu: 8, entfernt: 7 },
      },
      pcrs: {
        objekte: { unveraendert: 9, geaendert: 10, neu: 0, entfernt: 11, nichtVergleichbar: 12 },
        faelle: { geaendert: 13, neu: 15, entfernt: 14 },
      },
    })
  })
})

const kind = (names: KindBalance['names'], unchanged: number, counts: KindBalance['counts']): KindBalance => ({
  objects: {
    unchanged,
    changed: names.changed.length,
    added: names.added.length,
    removed: names.removed.length,
    noncomparable: names.noncomparable.length,
  },
  counts,
  names,
})

/** Sollwerte of a small pair: one neues Schema, one entferntes PCR, one geändertes Schema. */
const small: Expected = {
  schemen: {
    objekte: { unveraendert: 2, geaendert: 1, neu: 1, entfernt: 0, nichtVergleichbar: 0 },
    zeilen: { geaendert: 1, neu: 2, entfernt: 0 },
  },
  pcrs: {
    objekte: { unveraendert: 3, geaendert: 0, neu: 0, entfernt: 1, nichtVergleichbar: 0 },
    faelle: { geaendert: 0, neu: 0, entfernt: 0 },
  },
}

const forward = (): CompareBalance => ({
  schemas: kind({ changed: ['ZA00'], added: ['ZA20'], removed: [], noncomparable: [] }, 2, { changed: 1, added: 2, removed: 0 }),
  pcrs: kind({ changed: [], added: [], removed: ['ZP02'], noncomparable: [] }, 3, { changed: 0, added: 0, removed: 0 }),
  identical: false,
  mainSchemas: [],
})

const swapped = (): CompareBalance => ({
  schemas: kind({ changed: ['ZA00'], added: [], removed: ['ZA20'], noncomparable: [] }, 2, { changed: 1, added: 0, removed: 2 }),
  pcrs: kind({ changed: [], added: ['ZP02'], removed: [], noncomparable: [] }, 3, { changed: 0, added: 0, removed: 0 }),
  identical: false,
  mainSchemas: [],
})

describe('checkPairBothWays: Sollwerte eines Paars in beiden Richtungen', () => {
  it('names both directions distinctly', () => {
    expect(FORWARD).toBe('Ausgangsstand → Vergleichsstand')
    expect(SWAPPED).toContain('getauscht')
  })

  it('notes a match in both directions', () => {
    expect(checkPairBothWays({ status: 'ok', expected: small }, forward(), swapped(), 'monat')).toEqual({
      lines: [`  Sollwerte ${FORWARD}: passend`, `  Sollwerte ${SWAPPED}: passend`],
      failures: [],
    })
  })

  it('fails on an Abweichung only in the getauschte Richtung, naming the found objects', () => {
    const balance = swapped()
    const deviating = {
      ...balance,
      pcrs: kind({ changed: [], added: [], removed: ['ZP02'], noncomparable: [] }, 3, balance.pcrs.counts),
    }
    const deviations = [
      `Paar monat, ${SWAPPED}: pcrs.objekte.neu Soll 1, Ist 0 (gefunden: keine)`,
      `Paar monat, ${SWAPPED}: pcrs.objekte.entfernt Soll 0, Ist 1 (gefunden: ZP02)`,
    ]
    expect(checkPairBothWays({ status: 'ok', expected: small }, forward(), deviating, 'monat')).toEqual({
      lines: [`  Sollwerte ${FORWARD}: passend`, `  Sollwerte ${SWAPPED}: 2 Abweichungen`, ...deviations.map((d) => `    ${d}`)],
      failures: deviations,
    })
  })

  it('reports Abweichungen of both directions, forward first', () => {
    const balance = forward()
    const deviatingForward = { ...balance, schemas: { ...balance.schemas, counts: { changed: 1, added: 3, removed: 0 } } }
    const result = checkPairBothWays({ status: 'ok', expected: small }, deviatingForward, swapped(), 'jahr')
    expect(result.failures).toEqual([`Paar jahr, ${FORWARD}: schemen.zeilen.neu Soll 2, Ist 3`])
  })

  it('notes a missing file once and does not fail', () => {
    expect(checkPairBothWays({ status: 'missing' }, forward(), swapped(), 'monat')).toEqual({
      lines: ['  Sollwerte: keine Sollwerte (erwartet.json fehlt)'],
      failures: [],
    })
  })

  it('reports the errors of an invalid file once', () => {
    const errors = ['a/erwartet.json: schemen: Schlüssel fehlt']
    expect(checkPairBothWays({ status: 'invalid', errors }, forward(), swapped(), 'monat')).toEqual({
      lines: ['  Sollwerte: erwartet.json fehlerhaft', '    a/erwartet.json: schemen: Schlüssel fehlt'],
      failures: errors,
    })
  })
})
