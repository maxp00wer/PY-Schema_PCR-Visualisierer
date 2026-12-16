/**
 * #96: the collapsed Legende top right does not cover the root node of the diagram right after opening and after a
 * new Diagrammwurzel, with and without Vergleich, at 1440 × 900 and 375 × 812.
 */
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const toggle = (page: Page) => diagram(page).getByRole('button', { name: 'Legende' })
/** The root node: the Schema node at the top of the diagram. */
const rootNode = (page: Page, schema: string) =>
  diagram(page).locator('.react-flow__node-schema').filter({ hasText: schema }).first()

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** The collapsed Legende and the root node do not overlap (retried until the start view is set). */
async function expectRootClear(page: Page, root: Locator) {
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(root).toBeVisible()
  await expect(async () => {
    const button = (await toggle(page).boundingBox())!
    const node = (await root.boundingBox())!
    expect(overlaps(button, node), `Legende ${JSON.stringify(button)} vs. root ${JSON.stringify(node)}`).toBe(false)
  }).toPass({ timeout: 5000 })
  // The Legende stays top right.
  const area = (await diagram(page).boundingBox())!
  const button = (await toggle(page).boundingBox())!
  expect(button.x + button.width).toBeGreaterThan(area.x + area.width - 64)
  expect(button.y).toBeLessThan(area.y + 64)
}

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
]

for (const viewport of VIEWPORTS) {
  test.describe(`at ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport })

    test('without Vergleich the collapsed Legende does not cover the root node', async ({ page }) => {
      await page.goto('/')
      await choose(page, 'Datei auswählen', 'compare-graph-base.fixed.txt')
      await expectRootClear(page, rootNode(page, 'ZG00'))
    })

    test('in the Vergleich the collapsed Legende does not cover the root node, also after a new root', async ({
      page,
    }) => {
      await page.goto('/')
      await choose(page, 'Datei auswählen', 'compare-graph-base.fixed.txt')
      await choose(page, 'Vergleichen mit …', 'compare-graph-compare.fixed.txt')
      await expect(changes(page)).toBeVisible()
      await expectRootClear(page, rootNode(page, 'ZG00'))

      await changes(page).getByRole('list', { name: 'Schemen' }).getByRole('button', { name: /ZG10/ }).click()
      await expectRootClear(page, rootNode(page, 'ZG10'))
    })
  })
}
