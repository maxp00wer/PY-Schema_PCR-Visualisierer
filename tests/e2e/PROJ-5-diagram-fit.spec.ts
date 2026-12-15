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
const node = (page: Page, name: string | RegExp) => diagram(page).getByRole('group', { name })
/** Vergleichsmarkierungen of a node: Änderungsart and „Änderungen darunter“. */
const marks = (locator: Locator) => locator.locator('[data-change], [data-changes-below]')

/** Every Vergleichsmarkierung rendered in the diagram lies within its visible area (retried until the fit is done). */
async function expectMarksInView(page: Page) {
  await expect(async () => {
    const view = (await diagram(page).boundingBox())!
    const all = marks(diagram(page))
    expect(await all.count()).toBeGreaterThan(0)
    for (const mark of await all.all()) {
      const box = (await mark.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(view.x)
      expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width)
    }
  }).toPass({ timeout: 5000 })
}

test.use({ viewport: { width: 1440, height: 900 } })

test('at 1440 px the diagram is fitted to its width at the start of the Vergleich and at each new root', async ({
  page,
}) => {
  await page.goto('/')
  await choose(page, 'Datei auswählen', 'compare-graph-base.fixed.txt')
  await choose(page, 'Vergleichen mit …', 'compare-graph-compare.fixed.txt')
  await expect(changes(page)).toBeVisible()

  // Start of the Vergleich: the markers at the right edge of the root's nodes are visible.
  await expect(marks(node(page, /^002 COPY ZG10/))).toContainText('Änderungen darunter')
  await expectMarksInView(page)

  // A new Diagrammwurzel from the Änderungsliste is fitted again.
  await changes(page).getByRole('list', { name: 'Schemen' }).getByRole('button', { name: /ZG10/ }).click()
  await expect(node(page, /^003 PRINT/)).toBeVisible()
  await expectMarksInView(page)
})
