import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page) {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('xref-search.fixed.txt'))
  await expect(overview(page)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, name: string | RegExp) => diagram(page).getByRole('group', { name })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const back = (page: Page) => details(page).getByRole('button', { name: 'Zurück' })
const sites = (page: Page) => details(page).getByRole('list', { name: 'Aufgerufen aus', exact: true }).getByRole('listitem')
const currentLine = (page: Page) => details(page).getByRole('list', { name: 'Zeilen' }).locator('[aria-current="true"]')

/** Opens the overview group (e.g. „PCRs“) and clicks the entry ending in `name`. */
async function pick(page: Page, groupLabel: string, name: string) {
  const group = overview(page).getByRole('treeitem', { name: new RegExp(`^${groupLabel} \\(\\d+\\)$`) })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText(groupLabel, { exact: true }).click()
  await group.getByRole('treeitem', { name: new RegExp(`(^|\\s)${name}(\\s|$)`) }).first().click()
  await expect(heading(page)).toHaveText(name)
}

/** The centre of `name`'s node lies near the centre of the diagram. */
async function expectCentred(page: Page, name: RegExp) {
  await expect
    .poll(async () => {
      const view = (await diagram(page).boundingBox())!
      const box = await node(page, name).boundingBox()
      if (!box) return Infinity
      return Math.abs(box.x + box.width / 2 - (view.x + view.width / 2)) + Math.abs(box.y + box.height / 2 - (view.y + view.height / 2))
    })
    .toBeLessThan(4)
}

test('a calling Schemazeile makes its schema the Diagrammwurzel with the line marked, centred and the tab stop', async ({
  page,
}) => {
  await load(page)
  await pick(page, 'PCRs', 'ZXP2')
  await expect(node(page, /^ZXP2/)).toBeVisible()
  await sites(page).first().getByRole('button', { name: /ZX10 003 PIT\s+ZXP2/ }).click()

  // Diagrammwurzel: ZX10.
  await expect(node(page, /^ZX10\b/)).toBeVisible()
  await expect(node(page, /^ZXP2/)).toHaveCount(0)
  // The node of the line is marked (as text, not only colour) – the other lines are not.
  const marked = node(page, /^003 PIT\s+ZXP2[\s\S]*markiert/)
  await expect(marked).toBeVisible()
  await expect(node(page, /markiert/)).toHaveCount(1)
  await expectCentred(page, /^003 PIT\s+ZXP2/)

  // Detailspalte: the schema with the line marked; no Verlauf.
  await expect(heading(page)).toHaveText('ZX10')
  await expect(currentLine(page)).toContainText(/003 PIT\s+ZXP2/)
  await expect(back(page)).toHaveCount(0)
  // The overview shows the schema (its group opened, as with „Als Diagramm öffnen“).
  await expect(overview(page).getByRole('treeitem', { name: /(^|\s)ZX10(\s|$)/ })).toBeVisible()

  // Tab from the overview leads to the marked node.
  await overview(page).locator('[tabindex="0"]').focus()
  await expect
    .poll(async () => {
      await page.keyboard.press('Tab')
      return marked.evaluate((el) => el === document.activeElement)
    })
    .toBe(true)
})

test('working up the PCY chain via „Aufgerufen aus“ to the line in the Hauptschema', async ({ page }) => {
  await load(page)
  await pick(page, 'PCRs', 'ZXP4')
  // PCR → calling PCR → calling PCR (jumps with Verlauf).
  await sites(page).first().getByRole('button').click()
  await expect(heading(page)).toHaveText('ZXP3')
  await sites(page).first().getByRole('button').click()
  await expect(heading(page)).toHaveText('ZXP2')
  await expect(back(page)).toBeVisible()
  // → Schemazeile in the sub-schema (from outside: Verlauf cleared).
  await sites(page).first().getByRole('button', { name: /ZX10 003 PIT\s+ZXP2/ }).click()
  await expect(heading(page)).toHaveText('ZX10')
  await expect(back(page)).toHaveCount(0)
  await expect(node(page, /^003 PIT\s+ZXP2[\s\S]*markiert/)).toBeVisible()
  // → Schemazeile in the Hauptschema.
  await sites(page).first().getByRole('button', { name: /ZX00 003 COPY\s+ZX10/ }).click()
  await expect(heading(page)).toHaveText('ZX00')
  await expect(currentLine(page)).toContainText(/003 COPY\s+ZX10/)
  await expect(node(page, /^003 COPY\s+ZX10[\s\S]*markiert/)).toBeVisible()
  await expect(node(page, /markiert/)).toHaveCount(1)
  await expect(details(page).getByText('Hauptschema, wird nicht aufgerufen')).toBeVisible()
})

test('the calling Schemazeile of a Fehlendes Objekt opens its schema with the line marked', async ({ page }) => {
  await load(page)
  await pick(page, 'Schemen', 'ZX10')
  await pick(page, 'Fehlend', 'ZXPF')
  await sites(page).first().getByRole('button', { name: /ZX00 006 PIT\s+ZXPF/ }).click()
  await expect(heading(page)).toHaveText('ZX00')
  await expect(node(page, /^006 PIT\s+ZXPF[\s\S]*markiert/)).toBeVisible()
  await expect(currentLine(page)).toContainText(/006 PIT\s+ZXPF/)
})

test('a click on another node keeps the view and drops the mark', async ({ page }) => {
  await load(page)
  await pick(page, 'Schemen', 'ZX10')
  await sites(page).first().getByRole('button', { name: /ZX00 003 COPY\s+ZX10/ }).click()
  const marked = node(page, /^003 COPY\s+ZX10[\s\S]*markiert/)
  await expect(marked).toBeVisible()
  const transform = () => diagram(page).locator('.react-flow__viewport').getAttribute('style')
  await expect.poll(transform).not.toBeNull()
  await expectCentred(page, /^003 COPY\s+ZX10/)
  const before = await transform()
  await node(page, /^001 COM/).click()
  await expect(node(page, /markiert/)).toHaveCount(0)
  expect(await transform()).toBe(before)
})
