/**
 * Schmale Screenshots langer Ansichten von `accept:real:ui` (#78), hier ohne echte Exporte: dieselbe
 * Aufnahme, die `accept:real:ui` nach jeder Ansicht macht, auf einer synthetischen Fixture. Bei
 * 375 px ist die Detailspalte des Operations-Details von ADDCU (51 Zeilen, alle Gruppen geöffnet)
 * deutlich höher als der Bildschirm.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { captureView } from '../../scripts/accept-real-ui/capture.ts'
import { findLayoutProblems } from '../../scripts/accept-real-ui/layout.ts'
import { chooseHit, loadExport, waitForToasts } from '../../scripts/accept-real-ui/ui.ts'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

const NARROW = { width: 375, height: 812 }

/**
 * Opens the Operations-Detail of ADDCU at 375 px with all groups open (over 50 lines they start
 * closed) and returns the Detailspalte.
 */
async function showAddcu(page: Page): Promise<Locator> {
  await loadExport(page, fixture('xref-search.fixed.txt'), NARROW.width)
  await waitForToasts(page)
  const column = await chooseHit(page, 'Operationen', 'ADDCU')
  const closed = column.getByRole('button', { name: /^PCR /, expanded: false })
  await expect(closed.first()).toBeVisible()
  while ((await closed.count()) > 0) await closed.first().click()
  await page.mouse.move(0, 0)
  return column
}

interface Picture {
  readonly width: number
  readonly height: number
  /** Share of pixels in the lowest `band` px that differ from the band's most common colour. */
  readonly bottomInk: number
}

/** Decodes the PNG in the browser (canvas) and measures its lowest `band` px. */
function measure(page: Page, png: Buffer, band: number): Promise<Picture> {
  return page.evaluate(
    async ({ base64, band }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const context = canvas.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      const { data } = context.getImageData(0, bitmap.height - band, bitmap.width, band)
      const counts = new Map<number, number>()
      for (let i = 0; i < data.length; i += 4) {
        const colour = (data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3]
        counts.set(colour, (counts.get(colour) ?? 0) + 1)
      }
      const pixels = data.length / 4
      return { width: bitmap.width, height: bitmap.height, bottomInk: 1 - Math.max(...counts.values()) / pixels }
    },
    { base64: png.toString('base64'), band },
  )
}

test('bei 375 px zeigt das Bild einer Detailspalte, die höher als der Bildschirm ist, auch unten Inhalt statt leerer Fläche', async ({
  page,
}, testInfo) => {
  const column = await showAddcu(page)
  const box = await column.boundingBox()
  expect(box!.height, 'Detailspalte deutlich höher als der Bildschirm').toBeGreaterThan(1.5 * NARROW.height)

  const path = testInfo.outputPath('addcu__375px.png')
  await captureView(page, column, path, { viewport: false })

  const picture = await measure(page, readFileSync(path), 200)
  expect(picture.width).toBe(NARROW.width)
  expect(picture.height).toBeGreaterThan(1.5 * NARROW.height)
  // The last group's raw lines and Fundstellen lie there: text, not one blank colour.
  expect(picture.bottomInk, 'Anteil Inhalt in den unteren 200 px').toBeGreaterThan(0.01)
})

test('nach der schmalen Aufnahme sind Fenstergröße und Scrollstand wie nach einer Element-Aufnahme im Fenster, die Überlauf- und Überlagerungserkennung findet dasselbe', async ({
  page,
}, testInfo) => {
  const column = await showAddcu(page)
  // Somewhere in the middle, as after `scrollIntoViewIfNeeded` for „Aufgerufen aus“.
  const scroller = page.locator('main').locator('xpath=..')
  const scrollTo = (top: number) => scroller.evaluate((el, top) => (el.scrollTop = top), top)
  const scrollTop = () => scroller.evaluate((el) => el.scrollTop)
  // What the element screenshot without resizing left: the part scrolled into view from there.
  await scrollTo(900)
  await column.scrollIntoViewIfNeeded()
  const expectedTop = await scrollTop()
  const expectedProblems = await findLayoutProblems(column)
  await scrollTo(900)
  expect(await scrollTop()).toBe(900)

  await captureView(page, column, testInfo.outputPath('addcu__375px.png'), { viewport: false })

  expect(page.viewportSize()).toEqual(NARROW)
  expect(await page.evaluate(() => window.innerHeight)).toBe(NARROW.height)
  expect(await scrollTop()).toBe(expectedTop)
  expect(await findLayoutProblems(column)).toEqual(expectedProblems)
})

test('bei 375 px zeigt das Bild des sichtbaren Bereichs weiter genau den Bildschirm', async ({ page }, testInfo) => {
  const column = await showAddcu(page)
  const path = testInfo.outputPath('viewport__375px.png')
  await captureView(page, column, path, { viewport: true })

  const picture = await measure(page, readFileSync(path), 1)
  expect({ width: picture.width, height: picture.height }).toEqual(NARROW)
  expect(page.viewportSize()).toEqual(NARROW)
})
