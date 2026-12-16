import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseExpected, readExpected } from './expected'

const FILE = 'vergleich/paar/erwartet.json'

const valid = {
  schemen: {
    objekte: { unveraendert: 5, geaendert: 2, neu: 1, entfernt: 0, nichtVergleichbar: 0 },
    zeilen: { geaendert: 3, neu: 2, entfernt: 1 },
  },
  pcrs: {
    objekte: { unveraendert: 7, geaendert: 1, neu: 0, entfernt: 0, nichtVergleichbar: 0 },
    faelle: { geaendert: 1, neu: 1, entfernt: 0 },
  },
}

describe('parseExpected: Sollwerte aus erwartet.json', () => {
  it('reads a valid file', () => {
    expect(parseExpected(JSON.stringify(valid), FILE)).toEqual({ status: 'ok', expected: valid })
  })

  const invalid = (text: string) => {
    const result = parseExpected(text, FILE)
    if (result.status !== 'invalid') throw new Error(`expected invalid, got ${result.status}`)
    return result.errors
  }
  const without = (path: string[]) => {
    const copy = structuredClone(valid) as Record<string, any>
    const parent = path.slice(0, -1).reduce((o, k) => o[k], copy)
    delete parent[path.at(-1)!]
    return copy
  }
  const withValue = (path: string[], value: unknown) => {
    const copy = structuredClone(valid) as Record<string, any>
    path.slice(0, -1).reduce((o, k) => o[k], copy)[path.at(-1)!] = value
    return copy
  }

  it('rejects invalid JSON, naming the file', () => {
    const errors = invalid('{ "schemen": ')
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatch(/^vergleich\/paar\/erwartet\.json: kein gültiges JSON \(/)
  })

  it('rejects a missing key, naming file and key path', () => {
    expect(invalid(JSON.stringify(without(['pcrs', 'faelle', 'neu'])))).toEqual([
      'vergleich/paar/erwartet.json: pcrs.faelle.neu: Schlüssel fehlt',
    ])
    expect(invalid(JSON.stringify(without(['schemen'])))).toEqual(['vergleich/paar/erwartet.json: schemen: Schlüssel fehlt'])
  })

  it('rejects an unknown key, naming file and key path', () => {
    expect(invalid(JSON.stringify(withValue(['schemen', 'objekte', 'umbenannt'], 0)))).toEqual([
      'vergleich/paar/erwartet.json: schemen.objekte.umbenannt: unbekannter Schlüssel',
    ])
    expect(invalid(JSON.stringify({ ...valid, kommentar: 'x' }))).toEqual([
      'vergleich/paar/erwartet.json: kommentar: unbekannter Schlüssel',
    ])
  })

  it('rejects a negative, fractional or non-numeric value', () => {
    expect(invalid(JSON.stringify(withValue(['schemen', 'zeilen', 'neu'], -1)))).toEqual([
      'vergleich/paar/erwartet.json: schemen.zeilen.neu: muss eine ganze Zahl ab 0 sein, ist -1',
    ])
    expect(invalid(JSON.stringify(withValue(['pcrs', 'objekte', 'geaendert'], 1.5)))).toEqual([
      'vergleich/paar/erwartet.json: pcrs.objekte.geaendert: muss eine ganze Zahl ab 0 sein, ist 1.5',
    ])
    expect(invalid(JSON.stringify(withValue(['pcrs', 'objekte', 'neu'], '2')))).toEqual([
      'vergleich/paar/erwartet.json: pcrs.objekte.neu: muss eine ganze Zahl ab 0 sein, ist "2"',
    ])
  })

  it('rejects a non-object where the file expects a group', () => {
    expect(invalid('[]')).toEqual(['vergleich/paar/erwartet.json: oberste Ebene: muss ein Objekt sein, ist []'])
    expect(invalid(JSON.stringify(withValue(['schemen', 'zeilen'], 3)))).toEqual([
      'vergleich/paar/erwartet.json: schemen.zeilen: muss ein Objekt sein, ist 3',
    ])
  })
})

describe('readExpected: erwartet.json eines Paars', () => {
  let dir: string | undefined
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
    dir = undefined
  })

  it('reports a missing file as „missing“', () => {
    dir = mkdtempSync(join(tmpdir(), 'erwartet-'))
    expect(readExpected(join(dir, 'erwartet.json'))).toEqual({ status: 'missing' })
  })

  it('reads an existing file and names it in errors', () => {
    dir = mkdtempSync(join(tmpdir(), 'erwartet-'))
    const path = join(dir, 'erwartet.json')
    writeFileSync(path, JSON.stringify(valid))
    expect(readExpected(path)).toEqual({ status: 'ok', expected: valid })
    writeFileSync(path, 'kein json')
    const result = readExpected(path)
    expect(result.status === 'invalid' && result.errors[0]?.startsWith(`${path}: kein gültiges JSON`)).toBe(true)
  })
})
