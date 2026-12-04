/**
 * Überlagerungsprüfung von `accept:real:ui` (#41) am Ablaufdiagramm, ohne echte Exporte: Der Inhalt
 * der Leinwand läuft absichtlich unter den Bedienelementen von React Flow durch (Hinweis „React Flow“,
 * Zoom-Knöpfe, Legende). Das ist keine Überlagerung; zwei Texte auf der Leinwand sind es weiterhin,
 * ebenso ein Bedienelement, das ein anderes oder einen Text außerhalb des Diagramms überdeckt.
 */
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { findLayoutProblems, type LayoutProblem } from '../../scripts/accept-real-ui/layout.ts'
import { choose, diagram, loadExport, waitForToasts } from '../../scripts/accept-real-ui/ui.ts'
import { LAID_OVER, layTextOver } from './lay-over.ts'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

interface Rect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

const ATTRIBUTION = 'a[aria-label="React Flow attribution"]'
/** The panel with the zoom buttons (bottom left). */
const CONTROLS = '.react-flow__panel.bottom.left'
/** A Diagrammzeile: the code of a line in a node of the canvas. */
const ROW = '.react-flow__node code'

/** Box of the visible text of an element (its text, cut to the element where it clips). */
const textBox = (page: Page, selector: string, index = 0) =>
  page.locator(selector).nth(index).evaluate((el): Rect => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const text = range.getBoundingClientRect()
    const own = el.getBoundingClientRect()
    const clipped = getComputedStyle(el).overflowX !== 'visible'
    return {
      left: clipped ? Math.max(text.left, own.left) : text.left,
      top: text.top,
      right: clipped ? Math.min(text.right, own.right) : text.right,
      bottom: text.bottom,
    }
  })

const overlapPx = (a: Rect, b: Rect) => ({
  x: Math.min(a.right, b.right) - Math.max(a.left, b.left),
  y: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
})

const mentions = (p: LayoutProblem, text: string) =>
  p.kind === 'overlap' && [p.element.text, p.other.text].some((t) => t.startsWith(text))

/** Pans the canvas with the mouse, as a person would, by (dx, dy). */
async function pan(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 5 })
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 5 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await loadExport(page, fixture('diagram.fixed.txt'), 375)
  await choose(page, 'Schemen', 'ZD00')
  await expect(diagram(page)).toBeVisible()
  await waitForToasts(page)
})

test('eine Diagrammzeile unter dem Hinweis „React Flow“ ist keine Überlagerung (375 px)', async ({ page }) => {
  // Pan the canvas until the first row's text runs under the attribution (bottom right).
  const attribution = await textBox(page, ATTRIBUTION)
  const row = await textBox(page, ROW)
  const from = { x: (row.left + row.right) / 2, y: (row.top + row.bottom) / 2 }
  const dx = attribution.left + 10 - (row.right - 10)
  const dy = (attribution.top + attribution.bottom) / 2 - from.y
  await pan(page, from, dx, dy)

  // The overlap really is there: the row's visible text and the attribution's text share a row.
  const rowText = (await page.locator(ROW).first().textContent())!.replace(/\s+/g, ' ').trim()
  const after = await textBox(page, ROW)
  const both = overlapPx(after, await textBox(page, ATTRIBUTION))
  expect(both.x, `Zeile „${rowText}“ waagrecht unter dem Hinweis`).toBeGreaterThan(5)
  expect(both.y, `Zeile „${rowText}“ senkrecht unter dem Hinweis`).toBeGreaterThan(5)

  const problems = await findLayoutProblems(page.locator('body'))
  expect(problems.filter((p) => mentions(p, 'React Flow') || mentions(p, rowText))).toEqual([])
})

test('zwei Texte auf der Leinwand, die sich überschneiden, werden weiter gemeldet (375 px)', async ({ page }) => {
  // A second text laid onto the first row, inside the same node of the canvas.
  const rowText = (await page.locator(ROW).first().textContent())!.replace(/\s+/g, ' ').trim()
  const node = page.locator('.react-flow__node').filter({ has: page.locator('code') }).first()
  await layTextOver(node.locator('code').first(), node)

  const problems = await findLayoutProblems(page.locator('body'))
  expect(problems.some((p) => mentions(p, rowText) && mentions(p, LAID_OVER))).toBe(true)
})

test('eine Diagrammzeile unter den Zoom-Knöpfen ist keine Überlagerung (375 px)', async ({ page }) => {
  // Pan the canvas until the first row's text runs under the zoom buttons (bottom left).
  const controls = (await page.locator(CONTROLS).boundingBox())!
  const row = await textBox(page, ROW)
  const from = { x: (row.left + row.right) / 2, y: (row.top + row.bottom) / 2 }
  const dx = controls.x + 10 - row.left
  const dy = controls.y + controls.height / 2 - from.y
  await pan(page, from, dx, dy)

  // The overlap really is there: the row's visible text lies under the panel of the zoom buttons.
  const rowText = (await page.locator(ROW).first().textContent())!.replace(/\s+/g, ' ').trim()
  const box = (await page.locator(CONTROLS).boundingBox())!
  const panel = { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height }
  const both = overlapPx(await textBox(page, ROW), panel)
  expect(both.x, `Zeile „${rowText}“ waagrecht unter den Zoom-Knöpfen`).toBeGreaterThan(5)
  expect(both.y, `Zeile „${rowText}“ senkrecht unter den Zoom-Knöpfen`).toBeGreaterThan(5)

  const problems = await findLayoutProblems(page.locator('body'))
  expect(problems.filter((p) => mentions(p, rowText))).toEqual([])
})

test('ein Text außerhalb des Diagramms über dem Hinweis „React Flow“ wird gemeldet (375 px)', async ({ page }) => {
  await layTextOver(page.locator(ATTRIBUTION))

  const problems = await findLayoutProblems(page.locator('body'))
  expect(problems.some((p) => mentions(p, 'React Flow') && mentions(p, LAID_OVER))).toBe(true)
})

test('zwei Bedienelemente, die sich überschneiden, werden gemeldet (375 px)', async ({ page }) => {
  // A text in the panel of the zoom buttons, laid onto the attribution (another panel).
  await layTextOver(page.locator(ATTRIBUTION), page.locator(CONTROLS))

  const problems = await findLayoutProblems(page.locator('body'))
  expect(problems.some((p) => mentions(p, 'React Flow') && mentions(p, LAID_OVER))).toBe(true)
})
