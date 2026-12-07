import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page, file = 'xref-search.fixed.txt') {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture(file))
  await expect(overview(page)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const pcrView = (page: Page) => details(page).getByRole('tree', { name: 'PCR-Ansicht' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const back = (page: Page) => details(page).getByRole('button', { name: 'Zurück' })
const callSites = (page: Page) => details(page).getByRole('list', { name: 'Aufgerufen aus', exact: true })
const sites = (page: Page) => callSites(page).getByRole('listitem')

/** Opens the overview group (e.g. „PCRs“) and clicks the entry ending in `name`. */
async function pick(page: Page, groupLabel: string, name: string) {
  const group = overview(page).getByRole('treeitem', { name: new RegExp(`^${groupLabel} \\(\\d+\\)$`) })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText(groupLabel, { exact: true }).click()
  await group.getByRole('treeitem', { name: new RegExp(`(^|\\s)${name}(\\s|$)`) }).first().click()
  await expect(heading(page)).toHaveText(name)
}

test('a sub-schema called twice shows both Aufrufstellen above its lines; a Hauptschema says it is not called', async ({
  page,
}) => {
  await load(page)
  await pick(page, 'Schemen', 'ZX20')
  await expect(details(page).getByRole('heading', { name: 'Aufgerufen aus', exact: true })).toBeVisible()
  await expect(sites(page)).toHaveCount(2)
  await expect(sites(page).nth(0)).toContainText(/ZX00 004 COPY\s+ZX20/)
  await expect(sites(page).nth(0)).toContainText('xref-search.fixed.txt:88')
  await expect(sites(page).nth(1)).toContainText(/ZX00 005 COPY\s+ZX20/)
  await expect(sites(page).nth(1)).toContainText('xref-search.fixed.txt:92')
  // The section stands above the lines of the schema.
  const sitesBox = (await callSites(page).boundingBox())!
  const linesBox = (await details(page).getByRole('list', { name: 'Zeilen' }).boundingBox())!
  expect(sitesBox.y).toBeLessThan(linesBox.y)

  await pick(page, 'Hauptschemen', 'ZX00')
  await expect(details(page).getByText('Hauptschema, wird nicht aufgerufen')).toBeVisible()
  await expect(callSites(page)).toHaveCount(0)
})

test('a deactivated Aufrufstelle is muted and says „deaktiviert“', async ({ page }) => {
  await load(page)
  await pick(page, 'Schemen', 'ZX30')
  await expect(sites(page)).toHaveCount(1)
  await expect(sites(page).first()).toContainText(/ZX00 002 COPY\s+ZX30/)
  await expect(sites(page).first()).toContainText('deaktiviert')
})

test('a PCR from the overview shows „Aufgerufen aus“ without marks; one without Aufrufstelle says so', async ({
  page,
}) => {
  await load(page)
  await pick(page, 'PCRs', 'ZXP4')
  await expect(sites(page)).toHaveCount(1)
  await expect(sites(page).first()).toContainText('ZXP3*/101         PADDWT *   PCY ZXP4')
  await expect(sites(page).first()).not.toContainText('im Diagramm')

  await pick(page, 'PCRs', 'ZXP1')
  await expect(sites(page).first()).toContainText(/ZX10 002 PIT\s+ZXP1/)

  await pick(page, 'PCRs', 'ZXPN')
  await expect(details(page).getByText('Keine Aufrufstelle im Stand')).toBeVisible()
  await expect(callSites(page)).toHaveCount(0)
})

test('a PCR-Knoten marks the lines of the calling PCR in „Aufgerufen aus“', async ({ page }) => {
  await load(page)
  await pick(page, 'PCRs', 'ZXP3')
  await diagram(page).getByRole('group', { name: /^ZXP4/ }).first().click()
  await expect(heading(page)).toHaveText('ZXP4')
  await expect(sites(page)).toHaveCount(1)
  // Marked as text, not only colour.
  await expect(sites(page).first()).toContainText('im Diagramm')
  await expect(details(page).getByRole('heading', { name: /Aufgerufen aus ZXP3/ })).toHaveCount(0)
})

test('a calling PCR line opens the calling PCR with the Fall of the line marked; „Zurück“ leads back', async ({
  page,
}) => {
  await load(page)
  await pick(page, 'PCRs', 'ZXP4')
  const row = sites(page).first().getByRole('button')
  await row.focus()
  await page.keyboard.press('Enter')

  await expect(heading(page)).toHaveText('ZXP3')
  const marked = pcrView(page).getByRole('treeitem', { selected: true })
  await expect(marked).toHaveCount(1)
  await expect(marked).toContainText('PCY')
  await expect(marked).toContainText('Fundstelle')
  // One step further up: ZXP3 is called from ZXP2.
  await expect(sites(page).first()).toContainText('ZXP2*/106         PADDWT *   PCY ZXP3')
  await sites(page).first().getByRole('button').click()
  await expect(heading(page)).toHaveText('ZXP2')

  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP3')
  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP4')
  await expect(back(page)).toHaveCount(0)
})

test('the Aufrufstellen of a Fehlendes Objekt are clickable under „Aufgerufen aus“', async ({ page }) => {
  await load(page, 'pcr-calls.fixed.txt')
  await pick(page, 'Fehlend', 'ZP65')
  await expect(details(page).getByText('Fehlt im Stand')).toBeVisible()
  await expect(sites(page)).toHaveCount(1)
  await sites(page).first().getByRole('button', { name: /ZP62\*{5}\s+GCY ZP65/ }).click()
  await expect(heading(page)).toHaveText('ZP62')
  await expect(pcrView(page).getByRole('treeitem', { selected: true })).toContainText('GCY')
  await back(page).click()
  await expect(heading(page)).toHaveText('ZP65')
})

test('adding an export updates the shown Aufrufstellen', async ({ page }) => {
  await load(page, 'pcr-calls.fixed.txt')
  await pick(page, 'PCRs', 'ZP62')
  await expect(sites(page)).toHaveCount(1)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei hinzufügen', exact: true }).click()
  await (await chooser).setFiles(fixture('pcr-calls-more.fixed.txt'))
  await expect(sites(page)).toHaveCount(2)
  await expect(sites(page).nth(1)).toContainText(/ZT61 001 PIT\s+ZP62/)
})
