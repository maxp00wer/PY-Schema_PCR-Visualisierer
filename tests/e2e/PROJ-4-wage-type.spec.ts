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
const wageTypeRef = (page: Page, name: string) => pcrView(page).getByRole('button', { name, exact: true })
const section = (page: Page, name: 'Verarbeitet' | 'Erzeugt') => details(page).getByRole('list', { name, exact: true })
/** Group toggles of a section, as their accessible names in order. */
const groupNames = (list: Locator) =>
  list.getByRole('button', { name: /^PCR / }).evaluateAll((toggles) => toggles.map((t) => t.getAttribute('aria-label')))
const group = (list: Locator, pcr: string) => list.getByRole('button', { name: new RegExp(`^PCR ${pcr} `) })

async function showPcr(page: Page, name: string) {
  const pcrs = overview(page).getByRole('treeitem', { name: /^PCRs/ })
  if ((await pcrs.getAttribute('aria-expanded')) !== 'true') await pcrs.getByText('PCRs').click()
  await overview(page).getByRole('treeitem', { name: new RegExp(`${name}$`) }).click()
  await expect(heading(page)).toHaveText(name)
}

async function openWageType(page: Page, pcr: string, wageType: string) {
  await showPcr(page, pcr)
  await wageTypeRef(page, wageType).first().click()
  await expect(heading(page)).toHaveText(wageType)
}

test('the Lohnart of a wage-type node opens the Lohnarten-Detail as a jump; „Zurück“ leads back to the PCR', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZXP1')
  const selected = overview(page).getByRole('treeitem', { selected: true })
  await expect(selected).toHaveAccessibleName(/ZXP1$/)
  const diagramGroups = await diagram(page).getByRole('group').allInnerTexts()

  await wageTypeRef(page, '/101').first().click()
  await expect(heading(page)).toHaveText('/101')
  await expect(details(page).getByTitle('Lohnart')).toHaveText('LA')
  await expect(details(page)).toContainText('verarbeitet in 4 PCRs · erzeugt in 3 PCRs')
  await expect(details(page)).toContainText('PCRs, die nur nach **** verzweigen, und ADDWT * sind nicht aufgeführt.')
  await expect(details(page).getByRole('heading', { level: 3, name: 'Verarbeitet' })).toBeVisible()
  await expect(details(page).getByRole('heading', { level: 3, name: 'Erzeugt' })).toBeVisible()

  // Diagrammwurzel and overview selection stay.
  await expect(selected).toHaveAccessibleName(/ZXP1$/)
  expect(await diagram(page).getByRole('group').allInnerTexts()).toEqual(diagramGroups)

  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP1')
  await expect(back(page)).toHaveCount(0)
})

test('groups per PCR: active ones first, muted groups last with their Zusatz; a line in both roles is in both sections', async ({
  page,
}) => {
  await load(page)
  await openWageType(page, 'ZXP1', '/101')
  const processed = section(page, 'Verarbeitet')
  const generated = section(page, 'Erzeugt')
  expect(await groupNames(processed)).toEqual(['PCR ZXP1 (1)', 'PCR ZXP3 (1)', 'PCR ZXP6 (1)', 'PCR ZXPN (1)'])
  expect(await groupNames(generated)).toEqual(['PCR ZXP1 (1)', 'PCR ZXP4 (1)', 'PCR ZXP6 (1)'])

  const groupItem = (list: Locator, pcr: string) =>
    list.getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^PCR ${pcr} `) }) })
  await expect(groupItem(processed, 'ZXP6')).toContainText('nur über deaktivierte Aufrufe')
  await expect(groupItem(processed, 'ZXPN')).toContainText('nicht aufgerufen')
  await expect(groupItem(processed, 'ZXP1')).not.toContainText('nicht aufgerufen')

  // The line that processes and generates /101 is in both sections, as raw line with Fundstelle.
  const both = 'ZXP1*/101          ADDWT *   ADDWT /101'
  await expect(processed.getByRole('list', { name: 'PCR ZXP1 (1)' })).toContainText(both)
  await expect(generated.getByRole('list', { name: 'PCR ZXP1 (1)' })).toContainText(both)
  await expect(generated.getByRole('list', { name: 'PCR ZXP1 (1)' })).toContainText('xref-search.fixed.txt:16')
})

test('a Lohnart in only one role shows „keine“ for the other', async ({ page }) => {
  await load(page)
  await openWageType(page, 'ZXP1', '/102')
  await expect(details(page)).toContainText('verarbeitet in 1 PCR · erzeugt in 0 PCRs')
  await expect(section(page, 'Verarbeitet')).toBeVisible()
  await expect(section(page, 'Erzeugt')).toHaveCount(0)
  await expect(details(page).getByText('keine', { exact: true })).toBeVisible()
})

test('a generated wage type in the operand is a Verweis, also in a Folgezeile, and works with Enter', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXP1')
  await wageTypeRef(page, '/103').focus()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('/103')
  await expect(section(page, 'Verarbeitet')).toHaveCount(0)
  await expect(section(page, 'Erzeugt')).toContainText('ADDWT /103')
  await expect(back(page)).toBeVisible()
})

test('`****`, other operands and the mode „Rohzeilen“ stay text', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZXP4')
  await expect(pcrView(page).getByRole('button', { name: '/101', exact: true })).toBeVisible()
  await expect(pcrView(page)).toContainText('AMT = 1')
  await expect(pcrView(page).getByRole('button', { name: '= 1' })).toHaveCount(0)

  await showPcr(page, 'ZXP1')
  // `****` next to concrete wage types („alle übrigen“) is no Verweis.
  await expect(pcrView(page)).toContainText('****')
  await expect(pcrView(page).getByRole('button', { name: '****' })).toHaveCount(0)

  await details(page).getByRole('button', { name: 'Rohzeilen' }).click()
  await expect(details(page).getByRole('button', { name: '/101', exact: true })).toHaveCount(0)
})

test('groups toggle by mouse and keyboard; more than 50 lines start collapsed, at most 50 expanded', async ({
  page,
}) => {
  await load(page)
  await openWageType(page, 'ZXM1', '9051')
  const generated = section(page, 'Erzeugt')
  await expect(group(generated, 'ZXM1')).toHaveAttribute('aria-expanded', 'false')
  await expect(group(generated, 'ZXM2')).toHaveAttribute('aria-expanded', 'false')
  // Collapsed groups render no rows.
  await expect(generated.getByRole('listitem')).toHaveCount(2)

  await group(generated, 'ZXM1').click()
  await expect(group(generated, 'ZXM1')).toHaveAttribute('aria-expanded', 'true')
  await expect(generated.getByRole('list', { name: 'PCR ZXM1 (25)' }).getByRole('listitem')).toHaveCount(25)
  await group(generated, 'ZXM2').focus()
  await page.keyboard.press('Enter')
  await expect(group(generated, 'ZXM2')).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Space')
  await expect(group(generated, 'ZXM2')).toHaveAttribute('aria-expanded', 'false')

  await back(page).click()
  await wageTypeRef(page, '9050').first().click()
  await expect(heading(page)).toHaveText('9050')
  await expect(group(section(page, 'Erzeugt'), 'ZXM1')).toHaveAttribute('aria-expanded', 'true')
  await expect(group(section(page, 'Erzeugt'), 'ZXM2')).toHaveAttribute('aria-expanded', 'true')
})

test('the Startzustand stays when an added export pushes the open list over 50 lines; user toggles keep their meaning', async ({
  page,
}) => {
  await load(page)
  await openWageType(page, 'ZXM1', '9050')
  const generated = section(page, 'Erzeugt')
  await expect(group(generated, 'ZXM1')).toHaveAttribute('aria-expanded', 'true')
  await group(generated, 'ZXM1').click()
  await expect(group(generated, 'ZXM1')).toHaveAttribute('aria-expanded', 'false')

  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei hinzufügen', exact: true }).click()
  await (await chooser).setFiles(fixture('xref-search-limit.fixed.txt'))
  await expect(group(generated, 'ZXP8')).toBeVisible()
  await expect(heading(page)).toHaveText('9050')
  // 51 lines now, but the list opened with 50: still expanded, the user's collapsed group stays collapsed.
  await expect(group(generated, 'ZXM1')).toHaveAttribute('aria-expanded', 'false')
  await expect(group(generated, 'ZXM2')).toHaveAttribute('aria-expanded', 'true')
  await expect(group(generated, 'ZXP8')).toHaveAttribute('aria-expanded', 'true')
})

test('adding an export updates the open Lohnarten list', async ({ page }) => {
  await load(page)
  await openWageType(page, 'ZXP1', '/101')
  await expect(details(page)).toContainText('verarbeitet in 4 PCRs')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei hinzufügen', exact: true }).click()
  await (await chooser).setFiles(fixture('xref-search-more.fixed.txt'))
  await expect(details(page)).toContainText('verarbeitet in 5 PCRs')
  await expect(heading(page)).toHaveText('/101')
  expect(await groupNames(section(page, 'Verarbeitet'))).toEqual([
    'PCR ZXP1 (1)',
    'PCR ZXP3 (1)',
    'PCR ZXP7 (1)',
    'PCR ZXP6 (1)',
    'PCR ZXPN (1)',
  ])
})
