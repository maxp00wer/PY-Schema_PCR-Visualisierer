import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('pcr-tree.fixed.txt'))
  await expect(diagram(page)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const pcrView = (page: Page) => details(page).getByRole('tree', { name: 'PCR-Ansicht' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const back = (page: Page) => details(page).getByRole('button', { name: 'Zurück' })
const ref = (page: Page, name: string | RegExp) => pcrView(page).getByRole('button', { name })

async function showPcr(page: Page, name: string) {
  const group = overview(page).getByRole('treeitem', { name: /^PCRs/ })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText('PCRs').click()
  await overview(page).getByRole('treeitem', { name: new RegExp(`${name}$`) }).click()
  await expect(heading(page)).toHaveText(name)
}

test('a PCY chain over three PCRs is followed by click and walked back with „Zurück“ step by step', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB02')
  await expect(back(page)).toHaveCount(0)

  await ref(page, 'ZB03').click()
  await expect(heading(page)).toHaveText('ZB03')
  await expect(back(page)).toBeVisible()
  await ref(page, 'ZB04').click()
  await expect(heading(page)).toHaveText('ZB04')

  await back(page).click()
  await expect(heading(page)).toHaveText('ZB03')
  await expect(back(page)).toBeVisible()
  await back(page).click()
  await expect(heading(page)).toHaveText('ZB02')
  await expect(back(page)).toHaveCount(0)
})

test('a jump to a missing PCR shows the fehlendes Objekt; „Zurück“ leads back', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB04')
  await ref(page, 'ZB99 (fehlt)').click()
  await expect(heading(page)).toHaveText('ZB99')
  await expect(details(page)).toContainText('Fehlt im Stand')
  await back(page).click()
  await expect(heading(page)).toHaveText('ZB04')
  await expect(back(page)).toHaveCount(0)
})

test('a Selbstaufruf adds no Verlauf entry and goes to the start of the PCR-Ansicht', async ({ page }) => {
  await load(page)
  await page.setViewportSize({ width: 1600, height: 150 })
  await showPcr(page, 'ZB06')
  const first = pcrView(page).getByRole('treeitem').first()
  // The row of the first entry (the entry itself spans its whole subtree).
  const firstRow = first.locator('[data-row]').first()
  const self = ref(page, 'ZB06')
  // Detail column scrolled to its end: the start of the PCR-Ansicht is out of view.
  await details(page).evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
  await expect(firstRow).not.toBeInViewport()

  // Click without scrolling the reference into view first.
  await self.evaluate((el: HTMLElement) => el.click())
  await expect(heading(page)).toHaveText('ZB06')
  await expect(back(page)).toHaveCount(0)
  await expect(firstRow).toBeInViewport()
  await expect(first).toBeFocused()
})

test('Verweise and „Zurück“ work by keyboard with Enter', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB02')
  await ref(page, 'ZB03').focus()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZB03')
  await ref(page, 'ZB04').focus()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZB04')

  // „Zurück“ is a Tab stop before the content and keeps the focus over several steps.
  await details(page).getByRole('button', { name: 'Als Diagramm öffnen' }).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(back(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZB03')
  await expect(back(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZB02')
  await expect(back(page)).toHaveCount(0)
})

test('every PCR shown by a jump or „Zurück“ starts aufgeklappt and „Lesbar“', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB01')
  const first = pcrView(page).getByRole('treeitem', { level: 1 }).first()
  await expect(first).not.toContainText('ZB02')
  await first.getByTitle('Zuklappen').first().click()
  await expect(first).toHaveAttribute('aria-expanded', 'false')

  await ref(page, 'ZB02').click()
  await expect(heading(page)).toHaveText('ZB02')
  await details(page).getByRole('button', { name: 'Rohzeilen' }).click()

  await back(page).click()
  await expect(heading(page)).toHaveText('ZB01')
  await expect(pcrView(page).getByRole('treeitem', { level: 1 }).first()).toHaveAttribute('aria-expanded', 'true')

  await ref(page, 'ZB02').click()
  await expect(heading(page)).toHaveText('ZB02')
  await expect(details(page).getByRole('button', { name: 'Lesbar' })).toHaveAttribute('aria-pressed', 'true')
  await expect(pcrView(page)).toBeVisible()
})

test('jumps change neither the Diagrammwurzel nor the selection in the overview', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB02')
  const selected = overview(page).getByRole('treeitem', { selected: true })
  await expect(selected).toHaveAccessibleName(/ZB02$/)
  const groups = await diagram(page).getByRole('group').allInnerTexts()

  await ref(page, 'ZB03').click()
  await ref(page, 'ZB04').click()
  await expect(heading(page)).toHaveText('ZB04')
  await expect(selected).toHaveAccessibleName(/ZB02$/)
  await expect(overview(page).getByRole('treeitem', { selected: true })).toHaveCount(1)
  expect(await diagram(page).getByRole('group').allInnerTexts()).toEqual(groups)
})

test('a jumped-to PCR does not mark the Aufrufstellen of the previous selection', async ({ page }) => {
  await load(page)
  await diagram(page).getByRole('group', { name: /^002 PIT/ }).getByRole('button', { name: /aufklappen/ }).click()
  await diagram(page).getByRole('group', { name: /^ZB02/ }).click()
  await expect(heading(page)).toHaveText('ZB02')
  const callSites = details(page).getByRole('list', { name: 'Aufgerufen aus', exact: true })
  const markedSites = callSites.getByRole('listitem').filter({ hasText: 'im Diagramm' })
  await expect(markedSites).not.toHaveCount(0)

  await ref(page, 'ZB03').click()
  await expect(heading(page)).toHaveText('ZB03')
  await expect(callSites).toBeVisible()
  await expect(markedSites).toHaveCount(0)
  await back(page).click()
  await expect(heading(page)).toHaveText('ZB02')
  await expect(markedSites).not.toHaveCount(0)
})

async function jumpTwice(page: Page) {
  await ref(page, 'ZB03').click()
  await ref(page, 'ZB04').click()
  await expect(heading(page)).toHaveText('ZB04')
  await expect(back(page)).toBeVisible()
}

test('a selection in the overview clears the Verlauf', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB02')
  await jumpTwice(page)
  await showPcr(page, 'ZB05')
  await expect(back(page)).toHaveCount(0)
  // Also choosing the PCR that was shown before the jumps.
  await showPcr(page, 'ZB02')
  await jumpTwice(page)
  await showPcr(page, 'ZB02')
  await expect(back(page)).toHaveCount(0)
})

test('a click in the diagram clears the Verlauf', async ({ page }) => {
  await load(page)
  const pit = diagram(page).getByRole('group', { name: /^002 PIT/ })
  await pit.click()
  await expect(heading(page)).toHaveText('ZB01')
  await ref(page, 'ZB02').click()
  await jumpTwice(page)
  // The Diagrammwurzel stayed: the schema line is still there.
  await pit.click()
  await expect(heading(page)).toHaveText('ZB01')
  await expect(back(page)).toHaveCount(0)
})

test('„Als Diagramm öffnen“, adding an export and „Neu beginnen“ clear the Verlauf', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB02')
  await jumpTwice(page)
  await details(page).getByRole('button', { name: 'Als Diagramm öffnen' }).click()
  await expect(heading(page)).toHaveText('ZB04')
  await expect(back(page)).toHaveCount(0)
  await expect(overview(page).getByRole('treeitem', { selected: true })).toHaveAccessibleName(/ZB04$/)

  await showPcr(page, 'ZB02')
  await jumpTwice(page)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei hinzufügen', exact: true }).click()
  await (await chooser).setFiles(fixture('realistic.fixed.txt'))
  await expect(back(page)).toHaveCount(0)
  // What was shown stays (PROJ-4: an open Lohnart shows the new Stand).
  await expect(heading(page)).toHaveText('ZB04')

  await showPcr(page, 'ZB02')
  await jumpTwice(page)
  await page.getByRole('button', { name: 'Neu beginnen' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Neu beginnen' }).click()
  await expect(back(page)).toHaveCount(0)
  await load(page)
  await expect(back(page)).toHaveCount(0)
})
