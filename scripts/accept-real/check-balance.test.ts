import { describe, expect, it } from 'vitest'
import type { CompareBalance, KindBalance } from './compare-balance'
import { checkBalance, checkPair } from './expected'
import type { Expected } from './expected'

const expected: Expected = {
  schemen: {
    objekte: { unveraendert: 5, geaendert: 2, neu: 1, entfernt: 0, nichtVergleichbar: 0 },
    zeilen: { geaendert: 3, neu: 2, entfernt: 1 },
  },
  pcrs: {
    objekte: { unveraendert: 7, geaendert: 1, neu: 0, entfernt: 0, nichtVergleichbar: 0 },
    faelle: { geaendert: 1, neu: 1, entfernt: 0 },
  },
}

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

/** A Vergleichsbilanz that matches `expected`. */
const matching = (): CompareBalance => ({
  schemas: kind({ changed: ['ZA00', 'ZA10'], added: ['ZA20'], removed: [], noncomparable: [] }, 5, {
    changed: 3,
    added: 2,
    removed: 1,
  }),
  pcrs: kind({ changed: ['ZP01'], added: [], removed: [], noncomparable: [] }, 7, { changed: 1, added: 1, removed: 0 }),
  identical: false,
  mainSchemas: [],
})

const context = { pair: 'monat', direction: 'Ausgangsstand → Vergleichsstand' }

describe('checkBalance: Vergleichsbilanz gegen Sollwerte', () => {
  it('finds no Abweichung when the Vergleichsbilanz matches', () => {
    expect(checkBalance(expected, matching(), context)).toEqual([])
  })

  it('names Paar, Richtung, Wert, Soll and Ist of an Abweichung', () => {
    const balance = matching()
    const deviating = { ...balance, schemas: { ...balance.schemas, counts: { changed: 3, added: 4, removed: 1 } } }
    expect(checkBalance(expected, deviating, context)).toEqual([
      'Paar monat, Ausgangsstand → Vergleichsstand: schemen.zeilen.neu Soll 2, Ist 4',
    ])
  })

  it('names the found objects when a Zahl of objects deviates', () => {
    const balance = matching()
    const deviating = {
      ...balance,
      pcrs: kind({ changed: ['ZP01'], added: [], removed: ['ZP02', 'ZP03'], noncomparable: [] }, 7, balance.pcrs.counts),
    }
    expect(checkBalance(expected, deviating, context)).toEqual([
      'Paar monat, Ausgangsstand → Vergleichsstand: pcrs.objekte.entfernt Soll 0, Ist 2 (gefunden: ZP02, ZP03)',
    ])
  })

  it('names no objects for unverändert', () => {
    const balance = matching()
    const deviating = { ...balance, schemas: kind(balance.schemas.names, 6, balance.schemas.counts) }
    expect(checkBalance(expected, deviating, context)).toEqual([
      'Paar monat, Ausgangsstand → Vergleichsstand: schemen.objekte.unveraendert Soll 5, Ist 6',
    ])
  })

  it('shows at most ten names, then „… und n weitere“', () => {
    const balance = matching()
    const many = Array.from({ length: 12 }, (_, i) => `ZN${String(i).padStart(2, '0')}`)
    const deviating = {
      ...balance,
      schemas: kind({ ...balance.schemas.names, noncomparable: many }, 5, balance.schemas.counts),
    }
    expect(checkBalance(expected, deviating, context)).toEqual([
      'Paar monat, Ausgangsstand → Vergleichsstand: schemen.objekte.nichtVergleichbar Soll 0, Ist 12 (gefunden: ZN00, ZN01, ZN02, ZN03, ZN04, ZN05, ZN06, ZN07, ZN08, ZN09 … und 2 weitere)',
    ])
  })

  it('shows exactly ten names without „weitere“', () => {
    const balance = matching()
    const ten = Array.from({ length: 10 }, (_, i) => `ZT${i}`)
    const deviating = { ...balance, schemas: kind({ ...balance.schemas.names, added: ten }, 5, balance.schemas.counts) }
    expect(checkBalance(expected, deviating, context)).toEqual([
      `Paar monat, Ausgangsstand → Vergleichsstand: schemen.objekte.neu Soll 1, Ist 10 (gefunden: ${ten.join(', ')})`,
    ])
  })

  it('reports every Abweichung, in the order of erwartet.json, with the given Richtung', () => {
    const balance = matching()
    const deviating = {
      ...balance,
      schemas: kind({ ...balance.schemas.names, changed: [] }, 5, balance.schemas.counts),
      pcrs: { ...balance.pcrs, counts: { changed: 1, added: 1, removed: 3 } },
    }
    expect(checkBalance(expected, deviating, { pair: 'jahr', direction: 'getauscht' })).toEqual([
      'Paar jahr, getauscht: schemen.objekte.geaendert Soll 2, Ist 0 (gefunden: keine)',
      'Paar jahr, getauscht: pcrs.faelle.entfernt Soll 0, Ist 3',
    ])
  })
})

describe('checkPair: Sollwerte eines Paars in einer Richtung', () => {
  it('notes „keine Sollwerte (erwartet.json fehlt)“ and does not fail without a file', () => {
    expect(checkPair({ status: 'missing' }, matching(), context)).toEqual({
      lines: ['  Sollwerte Ausgangsstand → Vergleichsstand: keine Sollwerte (erwartet.json fehlt)'],
      failures: [],
    })
  })

  it('fails with the errors of an invalid file', () => {
    const errors = ['a/erwartet.json: schemen: Schlüssel fehlt']
    expect(checkPair({ status: 'invalid', errors }, matching(), context)).toEqual({
      lines: ['  Sollwerte Ausgangsstand → Vergleichsstand: erwartet.json fehlerhaft', '    a/erwartet.json: schemen: Schlüssel fehlt'],
      failures: errors,
    })
  })

  it('notes a match and fails with every Abweichung', () => {
    expect(checkPair({ status: 'ok', expected }, matching(), context)).toEqual({
      lines: ['  Sollwerte Ausgangsstand → Vergleichsstand: passend'],
      failures: [],
    })
    const balance = matching()
    const deviating = { ...balance, pcrs: { ...balance.pcrs, counts: { changed: 1, added: 1, removed: 3 } } }
    const deviation = 'Paar monat, Ausgangsstand → Vergleichsstand: pcrs.faelle.entfernt Soll 0, Ist 3'
    expect(checkPair({ status: 'ok', expected }, deviating, context)).toEqual({
      lines: ['  Sollwerte Ausgangsstand → Vergleichsstand: 1 Abweichung', `    ${deviation}`],
      failures: [deviation],
    })
  })
})
