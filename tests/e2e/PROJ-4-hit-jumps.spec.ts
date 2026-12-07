import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('xref-search.fixed.txt'))
  await expect(diagram(page)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const pcrView = (page: Page) => details(page).getByRole('tree', { name: 'PCR-Ansicht' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const back = (page: Page) => details(page).getByRole('button', { name: 'Zurück' })
const ref = (page: Page, name: string) => pcrView(page).getByRole('button', { name, exact: true })
const section = (page: Page, name: string) => details(page).getByRole('list', { name, exact: true })
/** The Fundstelle row of a list with this line number of the fixture. */
const hitRow = (list: Locator, line: number) =>
  list.getByRole('button', { name: new RegExp(`xref-search\\.fixed\\.txt:${line}$`) })
/** The marked Fall of the PCR-Ansicht. */
const marked = (page: Page) => pcrView(page).getByRole('treeitem', { selected: true })

async function showPcr(page: Page, name: string) {
  const pcrs = overview(page).getByRole('treeitem', { name: /^PCRs/ })
  if ((await pcrs.getAttribute('aria-expanded')) !== 'true') await pcrs.getByText('PCRs').click()
  await overview(page).getByRole('treeitem', { name: new RegExp(`${name}$`) }).click()
  await expect(heading(page)).toHaveText(name)
}

test('the PCR name of a group opens the PCR as a jump; „Zurück“ leads back to the Lohnart', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXP1')
  const selected = overview(page).getByRole('treeitem', { selected: true })
  const diagramGroups = await diagram(page).getByRole('group').allInnerTexts()

  await ref(page, '/101').first().click()
  await expect(heading(page)).toHaveText('/101')
  await section(page, 'Verarbeitet').getByRole('button', { name: 'ZXP3', exact: true }).click()
  await expect(heading(page)).toHaveText('ZXP3')
  // A group's PCR shows no marked Fall.
  await expect(pcrView(page)).toBeVisible()
  await expect(marked(page)).toHaveCount(0)

  // Diagrammwurzel and overview selection stay.
  await expect(selected).toHaveAccessibleName(/ZXP1$/)
  expect(await diagram(page).getByRole('group').allInnerTexts()).toEqual(diagramGroups)

  await back(page).click()
  await expect(heading(page)).toHaveText('/101')
})

test('a Fundstelle opens the PCR „Lesbar“ with its Fall marked, visible and focused – also with Enter', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZXP1')
  await ref(page, '/101').first().click()
  await expect(heading(page)).toHaveText('/101')

  const row = hitRow(section(page, 'Verarbeitet'), 30)
  await expect(row).toContainText('ZXP3*/101         PADDWT *   PCY ZXP4')
  await row.focus()
  await page.keyboard.press('Enter')

  await expect(heading(page)).toHaveText('ZXP3')
  await expect(details(page).getByRole('button', { name: 'Lesbar' })).toHaveAttribute('aria-pressed', 'true')
  await expect(marked(page)).toHaveCount(1)
  // The marking is text as well, not only colour.
  await expect(marked(page)).toContainText('Fundstelle')
  await expect(marked(page)).toContainText('PCY')
  await expect(marked(page)).toBeFocused()
  await expect(marked(page)).toBeInViewport()
})

test('a Fundstelle on a Folgezeile marks its Fall; collapsed and nested ancestors are expanded', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXP1')
  // Collapse the wage type /102 that holds the Fall with the Folgezeile.
  await pcrView(page).getByRole('treeitem', { name: /\/102/ }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(pcrView(page).getByRole('treeitem', { name: /\/102/ })).toHaveAttribute('aria-expanded', 'false')

  await ref(page, 'ADDWT').first().click()
  await expect(heading(page)).toHaveText('ADDWT')
  // Line 19 is the Folgezeile `ZXP1*/102*       1 ADDWT /103` of the Fall `*` („sonst“), below `/102` and its case.
  await hitRow(section(page, 'PCR-Zeilen'), 19).click()

  await expect(heading(page)).toHaveText('ZXP1')
  await expect(marked(page)).toHaveAccessibleName(/^\* sonst/)
  await expect(marked(page)).toContainText('ADDWT /103')
  await expect(marked(page)).toHaveAttribute('aria-level', '3')
  await expect(pcrView(page).getByRole('treeitem', { name: /\/102/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(marked(page)).toBeFocused()
  await expect(marked(page)).toBeInViewport()
})

test('„Zurück“ over several stages: Lohnart → Fundstelle → Operation → Fundstelle', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXP1')

  await ref(page, '/101').first().click()
  await expect(heading(page)).toHaveText('/101')
  await hitRow(section(page, 'Verarbeitet'), 30).click()
  await expect(heading(page)).toHaveText('ZXP3')
  await ref(page, 'ADDWT').first().click()
  await expect(heading(page)).toHaveText('ADDWT')
  await hitRow(section(page, 'PCR-Zeilen'), 31).click()
  await expect(heading(page)).toHaveText('ZXP4')
  await expect(marked(page)).toContainText('ADDWT')

  await back(page).click()
  await expect(heading(page)).toHaveText('ADDWT')
  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP3')
  await expect(marked(page)).toContainText('PCY')
  await back(page).click()
  await expect(heading(page)).toHaveText('/101')
  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP1')
  await expect(back(page)).toHaveCount(0)
})
