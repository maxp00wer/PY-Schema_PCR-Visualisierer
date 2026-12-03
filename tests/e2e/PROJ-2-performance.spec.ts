import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const renderedNodes = (page: Page) => diagram(page).locator('[data-diagram-node]')
const viewportTransform = (page: Page) => diagram(page).locator('.react-flow__viewport').getAttribute('style')

test('with everything expanded only the nodes in view are in the DOM, and the diagram still pans', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('diagram.fixed.txt'))
  await expect(diagram(page)).toBeVisible()

  // Walk the whole diagram by keyboard, expanding every call on the way (→ expands, ↓ goes on).
  await page.getByRole('tree', { name: 'Übersicht' }).locator('[tabindex="0"]').focus()
  await expect
    .poll(async () => {
      await page.keyboard.press('Tab')
      return page.evaluate(() => document.activeElement?.hasAttribute('data-diagram-node') ?? false)
    })
    .toBe(true)

  const walked = new Set<string>()
  for (let step = 0; step < 300; step++) {
    const id = await page.evaluate(() => document.activeElement?.getAttribute('data-diagram-node') ?? '')
    if (!walked.has(id)) {
      walked.add(id)
      await page.keyboard.press('ArrowRight')
    }
    const before = id
    await page.keyboard.press('ArrowDown')
    // The next node may come into view (and the DOM) only with the next frames.
    const moved = await page
      .waitForFunction((id) => (document.activeElement?.getAttribute('data-diagram-node') ?? id) !== id, before, { timeout: 1000 })
      .then(() => true, () => false)
    if (!moved) break
  }

  // The whole fixture is expanded (38 nodes, far taller than the view); once React Flow has
  // measured the new nodes, the DOM only holds those in view.
  expect(walked.size).toBeGreaterThanOrEqual(38)
  await expect.poll(() => renderedNodes(page).count()).toBeLessThan(walked.size / 2)

  // Still pans by the mouse wheel.
  const view = (await diagram(page).boundingBox())!
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2)
  const before = await viewportTransform(page)
  await page.mouse.wheel(0, -400)
  await expect.poll(() => viewportTransform(page)).not.toBe(before)
})
