import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(names.map(fixture))
}

/** First load via the empty state („Datei auswählen“). */
const pickFiles = (page: Page, ...names: string[]) => choose(page, 'Datei auswählen', names)
/** Vergleichsstand via the header („Vergleichen mit …“). */
const compareWith = (page: Page, ...names: string[]) => choose(page, 'Vergleichen mit …', names)

const header = (page: Page) => page.getByRole('banner')
const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const entry = (page: Page, group: string, name: string) =>
  changes(page).getByRole('list', { name: group }).getByRole('listitem').filter({ hasText: name })

test('„Vergleichen mit …“ is offered only with a loaded Stand', async ({ page }) => {
  await page.goto('/')
  await expect(header(page).getByRole('button', { name: 'Vergleichen mit …' })).toHaveCount(0)

  await pickFiles(page, 'compare-objects-base.fixed.txt')

  await expect(header(page).getByRole('button', { name: 'Vergleichen mit …' })).toBeVisible()
})

test('several exports form the Vergleichsstand; equal Stände show „Keine Unterschiede“', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'compare-noise-base.fixed.txt')

  await compareWith(page, 'compare-noise-compare-1.fixed.txt', 'compare-noise-compare-2.fixed.txt')

  await expect(changes(page)).toBeVisible()
  await expect(overview(page)).toHaveCount(0)
  const base = changes(page).getByRole('group', { name: 'Ausgangsstand' })
  const compare = changes(page).getByRole('group', { name: 'Vergleichsstand' })
  await expect(base.getByText('compare-noise-base.fixed.txt')).toBeVisible()
  await expect(base.getByText('3 Schemen · 2 PCRs')).toBeVisible()
  await expect(compare.getByText('compare-noise-compare-1.fixed.txt')).toBeVisible()
  await expect(compare.getByText('compare-noise-compare-2.fixed.txt')).toBeVisible()
  await expect(compare.getByText('3 Schemen · 2 PCRs')).toBeVisible()
  await expect(changes(page).getByText('Keine Unterschiede')).toBeVisible()
  await expect(header(page).getByRole('button', { name: 'Vergleichen mit …' })).toHaveCount(0)
})

test('the Änderungsliste shows Schemen and PCRs with symbol and text; the diagram and the search use the Vergleichsstand', async ({
  page,
}) => {
  await page.goto('/')
  await pickFiles(page, 'compare-objects-base.fixed.txt')
  await compareWith(page, 'compare-objects-compare.fixed.txt')

  const schemas = changes(page).getByRole('list', { name: 'Schemen' }).getByRole('listitem')
  await expect(schemas).toHaveText([/~\s*ZC00\s*geändert/, /\+\s*ZC40\s*neu/, /−\s*ZC20\s*entfernt/, /−\s*ZCX1\s*entfernt/])
  const pcrs = changes(page).getByRole('list', { name: 'PCRs' }).getByRole('listitem')
  await expect(pcrs).toHaveText([/~\s*ZCP1\s*geändert/, /\+\s*ZCP3\s*neu/, /\+\s*ZCX1\s*neu/, /−\s*ZCP2\s*entfernt/])
  await expect(changes(page).getByText('Keine Unterschiede')).toHaveCount(0)

  // Entry: first main schema of the Vergleichsstand is the Diagrammwurzel.
  await expect(node(page, /^ZC00/)).toBeVisible()
  await expect(node(page, /^003 COPY\s+ZC40/)).toBeVisible()

  // A click on an entry opens the object of the Vergleichsstand as Diagrammwurzel and Detailauswahl.
  await entry(page, 'PCRs', 'ZCP3').getByRole('button').first().click()
  await expect(node(page, /^ZCP3/)).toBeVisible()
  await expect(details(page).getByRole('heading', { name: 'ZCP3' })).toBeVisible()

  // The search finds an object that exists only in the Vergleichsstand.
  await header(page).getByRole('combobox', { name: 'Suche' }).fill('ZC40')
  await page.getByRole('listbox', { name: 'Suchtreffer' }).getByRole('option', { name: /ZC40/ }).click()
  await expect(node(page, /^ZC40/)).toBeVisible()
})

test('a rejected export shows the usual messages and the app stays in the gewohnten Stand', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'compare-objects-base.fixed.txt')

  await compareWith(page, 'foreign-text.txt')

  await expect(page.getByText('„foreign-text.txt“ wurde nicht geladen')).toBeVisible()
  await expect(page.getByText('Kein Schema und keine PCR erkannt. Ist das ein RPDASC00-Export?')).toBeVisible()
  await expect(overview(page)).toBeVisible()
  await expect(changes(page)).toHaveCount(0)
  await expect(header(page).getByRole('button', { name: 'Vergleichen mit …' })).toBeVisible()
})

test('„Vergleich beenden“ returns to the Ausgangsstand, „Neu beginnen“ empties both Stände', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'compare-objects-base.fixed.txt')
  await compareWith(page, 'compare-objects-compare.fixed.txt')
  await expect(node(page, /^003 COPY\s+ZC40/)).toBeVisible()

  await header(page).getByRole('button', { name: 'Vergleich beenden' }).click()

  await expect(changes(page)).toHaveCount(0)
  await expect(overview(page)).toBeVisible()
  await expect(node(page, /^003 COPY\s+ZC20/)).toBeVisible()
  await expect(header(page).getByRole('button', { name: 'Vergleich beenden' })).toHaveCount(0)

  await compareWith(page, 'compare-objects-compare.fixed.txt')
  await expect(changes(page)).toBeVisible()
  await header(page).getByRole('button', { name: 'Neu beginnen' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Neu beginnen' }).click()

  await expect(page.getByRole('button', { name: 'Datei auswählen' })).toBeVisible()
  await expect(changes(page)).toHaveCount(0)
  await expect(header(page).getByRole('button', { name: 'Vergleichen mit …' })).toHaveCount(0)
  await expect(header(page).getByRole('button', { name: 'Vergleich beenden' })).toHaveCount(0)
})
