import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { EXAMPLE_COMPARE_EXPORTS, EXAMPLE_EXPORTS, exampleCompareFiles, exampleFiles } from '@/features/example/example'
import { loadFiles, type FileOutcome } from './load-files'
import { createStands, type Load } from './stands'

/** A Stand with the exports of the fixtures. */
function standOf(...names: string[]): Stand {
  let stand = emptyStand()
  for (const name of names) {
    const result = addExport(stand, fixture(name))
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    stand = result.stand
  }
  return stand
}

const file = (name: string) => new File([], name)
const exportNames = (stand: Stand | undefined) => stand?.exports.map((e) => e.fileName)

/**
 * A load that adds the fixtures named like the files, but only once `finish()` is called: so the test can act while
 * a file is still loading.
 */
function pausedLoad() {
  const waiting: (() => void)[] = []
  const load: Load = (stand, files) =>
    new Promise((resolve) => {
      waiting.push(() => {
        let next = stand
        const outcomes: FileOutcome[] = []
        for (const f of files) {
          const result = addExport(next, fixture(f.name))
          if (result.status === 'accepted') next = result.stand
          outcomes.push({ fileName: f.name, result })
        }
        resolve({ stand: next, outcomes })
      })
    })
  const settle = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve()
  }
  /** Waits until a load has started (it then waits for `finish()`). */
  const loading = async () => {
    await settle()
    if (waiting.length === 0) throw new Error('no load started')
  }
  const finish = async () => {
    await loading()
    waiting.shift()!()
    await settle()
  }
  return { load, loading, finish }
}

const BASE = 'compare-objects-base.fixed.txt'
const COMPARE = 'compare-objects-compare.fixed.txt'
const MORE = 'compare-pcr-base.fixed.txt'

describe('createStands: „Tauschen“ while a file is still loading', () => {
  async function comparing() {
    const paused = pausedLoad()
    const stands = createStands(paused.load, () => {}, () => {})
    stands.addFiles([file(BASE)])
    await paused.finish()
    stands.compareWith([file(COMPARE)])
    await paused.finish()
    return { stands, ...paused }
  }

  it('adds the files to the chosen Vergleichsstand, which is the Ausgangsstand after the swap', async () => {
    const { stands, loading, finish } = await comparing()

    stands.addFiles([file(MORE)], 'compare')
    await loading()
    stands.swap()
    await finish()

    expect(exportNames(stands.current().stand)).toEqual([COMPARE, MORE])
    expect(exportNames(stands.current().compare)).toEqual([BASE])
  })

  it('adds the files to the chosen Ausgangsstand, which is the Vergleichsstand after the swap', async () => {
    const { stands, loading, finish } = await comparing()

    stands.addFiles([file(MORE)], 'base')
    await loading()
    stands.swap()
    await finish()

    expect(exportNames(stands.current().stand)).toEqual([COMPARE])
    expect(exportNames(stands.current().compare)).toEqual([BASE, MORE])
  })

  it('follows the swap also while the load still waits in the queue', async () => {
    const { stands, finish } = await comparing()

    stands.addFiles([file(MORE)], 'compare')
    stands.swap()
    await finish()

    expect(exportNames(stands.current().stand)).toEqual([COMPARE, MORE])
    expect(exportNames(stands.current().compare)).toEqual([BASE])
  })

  it('drops the files for the Vergleichsstand if the Vergleich ended while loading', async () => {
    const { stands, loading, finish } = await comparing()

    stands.addFiles([file(MORE)], 'compare')
    await loading()
    stands.endComparison()
    await finish()

    expect(exportNames(stands.current().stand)).toEqual([BASE])
    expect(stands.current().compare).toBeUndefined()
  })

  it('reports every load with the Stand it produced', async () => {
    const { load, finish } = pausedLoad()
    const reported: Stand[] = []
    const stands = createStands(load, () => {}, (_, stand) => reported.push(stand))

    stands.addFiles([file(BASE)])
    await finish()

    expect(exportNames(reported[0])).toEqual(exportNames(standOf(BASE)))
  })
})

describe('createStands: Beispiel', () => {
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
  }

  it('„Beispiel laden“ reads the Beispiel by the gewöhnlichen Import into a Stand marked as Beispiel', async () => {
    const stands = createStands(loadFiles, () => {}, () => {})

    stands.loadExample(exampleFiles())
    await settle()

    expect(stands.current().example).toBe(true)
    expect(exportNames(stands.current().stand)).toEqual(EXAMPLE_EXPORTS.map((e) => e.name))
    expect(stands.current().stand.mainSchemas).toEqual(['ZABR'])
  })

  it('an own Stand is not the Beispiel, and „Neu beginnen“ drops the mark', async () => {
    const own = createStands(loadFiles, () => {}, () => {})
    own.addFiles([new File([fixture(BASE).bytes as Uint8Array<ArrayBuffer>], BASE)])
    await settle()
    expect(exportNames(own.current().stand)).toEqual([BASE])
    expect(own.current().example).toBe(false)

    const stands = createStands(loadFiles, () => {}, () => {})
    stands.loadExample(exampleFiles())
    await settle()
    stands.reset()
    expect(stands.current().example).toBe(false)
    expect(stands.current().stand.exports).toEqual([])
  })

  const own = (name: string) => new File([fixture(name).bytes as Uint8Array<ArrayBuffer>], name)
  async function withExample() {
    const stands = createStands(loadFiles, () => {}, () => {})
    stands.loadExample(exampleFiles())
    await settle()
    return stands
  }

  it('an own file added to the Beispiel replaces it by a gewöhnlichen Stand of the own file only', async () => {
    const stands = await withExample()

    stands.addFiles([own(BASE)])
    await settle()

    expect(exportNames(stands.current().stand)).toEqual([BASE])
    expect(stands.current().example).toBe(false)
    expect(stands.current().compare).toBeUndefined()
  })

  it('„Vergleichen mit …“ with the Beispiel starts no Vergleich but makes the files the gewöhnlichen Stand', async () => {
    const stands = await withExample()

    stands.compareWith([own(BASE), own(MORE)])
    await settle()

    expect(exportNames(stands.current().stand)).toEqual([BASE, MORE])
    expect(stands.current().compare).toBeUndefined()
    expect(stands.current().example).toBe(false)
  })

  it('a rejected file leaves the Beispiel and reports the rejection', async () => {
    const reported: (readonly FileOutcome[])[] = []
    const stands = createStands(loadFiles, () => {}, (outcomes) => reported.push(outcomes))
    stands.loadExample(exampleFiles())
    await settle()

    stands.addFiles([own('tab-variant-6-fields.txt')])
    stands.compareWith([own('foreign-text.txt')])
    await settle()

    expect(stands.current().example).toBe(true)
    expect(exportNames(stands.current().stand)).toEqual(EXAMPLE_EXPORTS.map((e) => e.name))
    expect(stands.current().compare).toBeUndefined()
    expect(reported.slice(1).map((outcomes) => outcomes.map((o) => o.result.status))).toEqual([['rejected'], ['rejected']])
  })

  it('of several files only the accepted ones form the new Stand', async () => {
    const stands = await withExample()

    stands.addFiles([own('tab-variant-6-fields.txt'), own(BASE), own('foreign-text.txt')])
    await settle()

    expect(exportNames(stands.current().stand)).toEqual([BASE])
    expect(stands.current().example).toBe(false)
  })

  it('a second own file then joins the own Stand as usual', async () => {
    const stands = await withExample()

    stands.addFiles([own(BASE)])
    stands.addFiles([own(MORE)])
    await settle()

    expect(exportNames(stands.current().stand)).toEqual([BASE, MORE])
    expect(stands.current().example).toBe(false)
  })

  const exampleNames = EXAMPLE_EXPORTS.map((e) => e.name)
  const compareNames = EXAMPLE_COMPARE_EXPORTS.map((e) => e.name)
  async function inExampleComparison() {
    const stands = await withExample()
    stands.compareExample(exampleCompareFiles())
    await settle()
    return stands
  }

  it('„Beispiel vergleichen“ loads the Vergleichsfassung as Vergleichsstand; the Stände stay the Beispiel', async () => {
    const stands = await inExampleComparison()

    expect(exportNames(stands.current().stand)).toEqual(exampleNames)
    expect(exportNames(stands.current().compare)).toEqual(compareNames)
    expect(stands.current().example).toBe(true)
  })

  it('„Beispiel vergleichen“ does nothing with an own Stand', async () => {
    const stands = createStands(loadFiles, () => {}, () => {})
    stands.addFiles([own(BASE)])
    stands.compareExample(exampleCompareFiles())
    await settle()

    expect(exportNames(stands.current().stand)).toEqual([BASE])
    expect(stands.current().compare).toBeUndefined()
    expect(stands.current().example).toBe(false)
  })

  it('„Tauschen“ during the Beispielvergleich keeps the Beispiel; „Vergleich beenden“ returns to the Beispiel', async () => {
    const stands = await inExampleComparison()

    stands.swap()
    expect(exportNames(stands.current().stand)).toEqual(compareNames)
    expect(exportNames(stands.current().compare)).toEqual(exampleNames)
    expect(stands.current().example).toBe(true)
    stands.endComparison()

    expect(exportNames(stands.current().stand)).toEqual(exampleNames)
    expect(stands.current().compare).toBeUndefined()
    expect(stands.current().example).toBe(true)
  })

  it('an own file during the Beispielvergleich replaces both Stände by a gewöhnlichen Stand of the own file', async () => {
    const stands = await inExampleComparison()

    stands.addFiles([own(BASE)], 'compare')
    await settle()

    expect(exportNames(stands.current().stand)).toEqual([BASE])
    expect(stands.current().compare).toBeUndefined()
    expect(stands.current().example).toBe(false)
  })

  it('a rejected file during the Beispielvergleich leaves it standing', async () => {
    const stands = await inExampleComparison()

    stands.addFiles([own('foreign-text.txt')])
    await settle()

    expect(exportNames(stands.current().stand)).toEqual(exampleNames)
    expect(exportNames(stands.current().compare)).toEqual(compareNames)
    expect(stands.current().example).toBe(true)
  })
})
