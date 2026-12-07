import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page, height = 1400) {
  await page.setViewportSize({ width: 1600, height })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('diagram.fixed.txt'))
  await expect(diagram(page)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const openAsDiagram = (page: Page) => details(page).getByRole('button', { name: 'Als Diagramm öffnen' })

test('a click on a calling line shows its target in the detail column; the diagram stays as it is', async ({ page }) => {
  await load(page)
  const groups = await diagram(page).getByRole('group').count()

  await node(page, /^005 COPY/).click()
  await expect(details(page).getByRole('heading', { name: 'ZD10' })).toBeVisible()
  await expect(details(page)).toContainText('Mehrfach aufgerufenes Unterschema')
  await expect(node(page, /^005 COPY/).getByRole('button', { name: 'ZD10 aufklappen' })).toHaveAttribute('aria-expanded', 'false')
  await expect(diagram(page).getByRole('group')).toHaveCount(groups)

  await node(page, /^012 PIT/).click()
  await expect(details(page).getByRole('heading', { name: 'ZDP2' })).toBeVisible()
  await expect(openAsDiagram(page)).toBeVisible()

  // A missing object: PROJ-1 view, no „Als Diagramm öffnen“.
  await node(page, /^024 COPY/).click()
  await expect(details(page).getByRole('heading', { name: 'ZD99' })).toBeVisible()
  await expect(details(page)).toContainText('Fehlt im Stand')
  await expect(openAsDiagram(page)).toHaveCount(0)
})

test('a click on a line without call shows its schema with the line highlighted and in view', async ({ page }) => {
  // A low window: the schema's lines do not fit into the detail column.
  await load(page, 500)
  const view = (await diagram(page).boundingBox())!
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2)
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 300)
      return node(page, /^027 PRINT/).count()
    })
    .toBeGreaterThan(0)

  await node(page, /^027 PRINT/).click()
  await expect(details(page).getByRole('heading', { name: 'ZD00' })).toBeVisible()
  const current = details(page).locator('[aria-current="true"]')
  await expect(current).toHaveCount(1)
  await expect(current).toContainText('ZD00 027 PRINT')
  await expect(current).toBeInViewport()

  // A Kommentarknoten selects its (first) line, too.
  await node(page, /^026 \*\*/).click()
  await expect(details(page).locator('[aria-current="true"]')).toContainText('ZD00 026 **')
})

test('a PCR node shows the PCR and the calling lines of the parent PCR with Fundstelle', async ({ page }) => {
  await load(page)
  await tree(page).getByRole('treeitem', { name: /^PCRs/ }).getByText('PCRs').click()
  await tree(page).getByRole('treeitem', { name: /ZDP2/ }).click()

  await node(page, /^ZDP3/).click()
  await expect(details(page).getByRole('heading', { name: 'ZDP3' })).toBeVisible()
  // The lines of the calling PCR ZDP2 are marked in „Aufgerufen aus“ (as text, not only colour).
  const callers = details(page)
    .getByRole('list', { name: 'Aufgerufen aus', exact: true })
    .getByRole('listitem')
    .filter({ hasText: 'im Diagramm' })
  await expect(callers).toHaveCount(2)
  await expect(callers.first()).toContainText('PCY ZDP3')
  await expect(callers.first()).toContainText('diagram.fixed.txt:')
  // The diagram root stays ZDP2.
  await expect(node(page, /^ZDP2/)).toBeVisible()
})

test('„Als Diagramm öffnen“ makes the schema the new root and selects it in the overview', async ({ page }) => {
  await load(page)

  await node(page, /^005 COPY/).click()
  await openAsDiagram(page).click()

  await expect(node(page, /^ZD10/)).toBeVisible()
  await expect(node(page, /^005 COPY/)).toHaveCount(0)
  await expect(tree(page).getByRole('treeitem', { name: /ZD10/ }).first()).toHaveAttribute('aria-selected', 'true')
})
