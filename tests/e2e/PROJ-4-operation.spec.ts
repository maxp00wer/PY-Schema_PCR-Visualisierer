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
const lines = (page: Page) => details(page).getByRole('list', { name: 'PCR-Zeilen', exact: true })
/** Group toggles of the list, as their texts in order. */
const groupNames = (list: Locator) =>
  list.getByRole('button', { name: /^PCR / }).evaluateAll((toggles) => toggles.map((t) => t.getAttribute('aria-label')))
const group = (list: Locator, pcr: string) => list.getByRole('button', { name: new RegExp(`^PCR ${pcr} `) })

async function showPcr(page: Page, name: string) {
  const pcrs = overview(page).getByRole('treeitem', { name: /^PCRs/ })
  if ((await pcrs.getAttribute('aria-expanded')) !== 'true') await pcrs.getByText('PCRs').click()
  await overview(page).getByRole('treeitem', { name: new RegExp(`${name}$`) }).click()
  await expect(heading(page)).toHaveText(name)
}

async function openOperation(page: Page, pcr: string, operation: string) {
  await showPcr(page, pcr)
  await ref(page, operation).first().click()
  await expect(heading(page)).toHaveText(operation)
}

test('an Operationsname opens the Operations-Detail with Enter as a jump; groups per PCR, muted ones last', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZXP1')
  const selected = overview(page).getByRole('treeitem', { selected: true })
  const diagramGroups = await diagram(page).getByRole('group').allInnerTexts()

  await ref(page, 'ADDWT').first().focus()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ADDWT')
  await expect(details(page).getByTitle('Operation', { exact: true })).toHaveText('OP')
  await expect(details(page)).toContainText('in 7 PCRs, 17 Zeilen')
  await expect(details(page)).not.toContainText('unbekannte Operation')
  expect(await groupNames(lines(page))).toEqual([
    'PCR ZXP1 (5)',
    'PCR ZXP2 (7)',
    'PCR ZXP3 (1)',
    'PCR ZXP4 (1)',
    'PCR ZXP5 (1)',
    'PCR ZXP6 (1)',
    'PCR ZXPN (1)',
  ])
  const groupItem = (pcr: string) =>
    lines(page).getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^PCR ${pcr} `) }) })
  await expect(groupItem('ZXP6')).toContainText('nur über deaktivierte Aufrufe')
  await expect(groupItem('ZXPN')).toContainText('nicht aufgerufen')
  // At most 50 lines: all groups start expanded, with raw line and Fundstelle.
  await expect(group(lines(page), 'ZXP1')).toHaveAttribute('aria-expanded', 'true')
  await expect(lines(page).getByRole('list', { name: 'PCR ZXP3 (1)' })).toContainText('ZXP3*/101         PADDWT *   PCY ZXP4')
  await expect(lines(page).getByRole('list', { name: 'PCR ZXP3 (1)' })).toContainText('xref-search.fixed.txt:30')

  // Diagrammwurzel and overview selection stay.
  await expect(selected).toHaveAccessibleName(/ZXP1$/)
  expect(await diagram(page).getByRole('group').allInnerTexts()).toEqual(diagramGroups)

  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP1')
  await expect(back(page)).toHaveCount(0)
})

test('an unknown operation is a Verweis too and shows „unbekannte Operation“', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXP5')
  // In the PCR-Ansicht an unknown operation shows „?“ plus its raw text.
  await ref(page, '?QQQ77').click()
  await expect(heading(page)).toHaveText('QQQ77')
  await expect(details(page)).toContainText('unbekannte Operation')
  await expect(details(page)).toContainText('in 1 PCR, 1 Zeile')
  expect(await groupNames(lines(page))).toEqual(['PCR ZXP5 (1)'])
})

test('more than 50 lines start collapsed; groups toggle by mouse and keyboard', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXM1')
  await ref(page, 'ADDCU').first().click()
  await expect(heading(page)).toHaveText('ADDCU')
  await expect(details(page)).toContainText('in 2 PCRs, 51 Zeilen')
  await expect(group(lines(page), 'ZXM1')).toHaveAttribute('aria-expanded', 'false')
  await expect(group(lines(page), 'ZXM2')).toHaveAttribute('aria-expanded', 'false')
  // Collapsed groups render no rows.
  await expect(lines(page).getByRole('listitem')).toHaveCount(2)

  await group(lines(page), 'ZXM1').click()
  await expect(group(lines(page), 'ZXM1')).toHaveAttribute('aria-expanded', 'true')
  await expect(lines(page).getByRole('list', { name: 'PCR ZXM1 (25)' }).getByRole('listitem')).toHaveCount(25)
  await group(lines(page), 'ZXM2').focus()
  await page.keyboard.press('Enter')
  await expect(group(lines(page), 'ZXM2')).toHaveAttribute('aria-expanded', 'true')
  await expect(lines(page).getByRole('list', { name: 'PCR ZXM2 (26)' }).getByRole('listitem')).toHaveCount(26)
  await page.keyboard.press('Space')
  await expect(group(lines(page), 'ZXM2')).toHaveAttribute('aria-expanded', 'false')
})

test('operation names are no Verweise in the mode „Rohzeilen“', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXP1')
  await expect(ref(page, 'ADDWT').first()).toBeVisible()
  await details(page).getByRole('button', { name: 'Rohzeilen' }).click()
  await expect(details(page).getByRole('button', { name: 'ADDWT', exact: true })).toHaveCount(0)
  await expect(details(page).getByRole('button', { name: 'ELIMI', exact: true })).toHaveCount(0)
})

test('„Zurück“ goes back step by step over PCR, Lohnart and Operation', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXP2')
  await ref(page, 'ZXP3').click()
  await expect(heading(page)).toHaveText('ZXP3')
  await ref(page, '/101').first().click()
  await expect(heading(page)).toHaveText('/101')
  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP3')
  await ref(page, 'ELIMI').first().click()
  await expect(heading(page)).toHaveText('ELIMI')

  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP3')
  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP2')
  await expect(back(page)).toHaveCount(0)
})

test('adding an export updates the open operation list', async ({ page }) => {
  await load(page)
  await openOperation(page, 'ZXP1', 'ADDWT')
  await expect(details(page)).toContainText('in 7 PCRs, 17 Zeilen')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei hinzufügen', exact: true }).click()
  await (await chooser).setFiles(fixture('xref-search-more.fixed.txt'))
  await expect(details(page)).toContainText('in 8 PCRs, 18 Zeilen')
  await expect(heading(page)).toHaveText('ADDWT')
  expect(await groupNames(lines(page))).toContain('PCR ZXP7 (1)')
})
