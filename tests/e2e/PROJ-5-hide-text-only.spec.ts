import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

/** Loads the pair `compare-<pair>-*` as Ausgangsstand and Vergleichsstand (tall window: the whole diagram renders). */
async function startComparison(page: Page, pair: 'schema' | 'below') {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', `compare-${pair}-base.fixed.txt`)
  await choose(page, 'Vergleichen mit …', `compare-${pair}-compare.fixed.txt`)
  await expect(changes(page)).toBeVisible()
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const toggle = (page: Page) => changes(page).getByRole('switch', { name: 'Nur Text ausblenden' })
const entry = (page: Page, name: string) =>
  changes(page).getByRole('list', { name: 'Schemen' }).getByRole('listitem').filter({ hasText: name })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, name: string | RegExp) => diagram(page).getByRole('group', { name })

test('the Schalter starts off and is operated by keyboard; it hides Nur-Text-Einträge and their Zahlen', async ({
  page,
}) => {
  await startComparison(page, 'schema')
  await expect(toggle(page)).not.toBeChecked()
  await expect(entry(page, 'ZS10')).toContainText('nur Text')
  await expect(entry(page, 'ZS00')).toContainText('4 geändert · 2 neu · 4 entfernt')

  await toggle(page).focus()
  await page.keyboard.press('Space')
  await expect(toggle(page)).toBeChecked()
  await expect(entry(page, 'ZS10')).toHaveCount(0)
  await expect(entry(page, 'ZS00')).toContainText('3 geändert · 2 neu · 4 entfernt')

  await page.keyboard.press('Space')
  await expect(toggle(page)).not.toBeChecked()
  await expect(entry(page, 'ZS10')).toContainText('nur Text')
})

test('with the Schalter on, Nur-Text-Zeilen lose their Markierung in the diagram', async ({ page }) => {
  await startComparison(page, 'schema')
  const textOnly = node(page, /^010 /)
  await expect(textOnly.locator('[data-change]')).toHaveCount(1)
  await expect(textOnly).toContainText('nur Text')

  await toggle(page).click()
  await expect(textOnly.locator('[data-change]')).toHaveCount(0)
  await expect(node(page, /^004 /).locator('[data-change]')).toHaveCount(1)

  await toggle(page).click()
  await expect(textOnly.locator('[data-change]')).toHaveCount(1)
})

test('with the Schalter on, a call with only Nur-Text-Änderungen below has no „Änderungen darunter“', async ({
  page,
}) => {
  await startComparison(page, 'below')
  const textOnlyCall = node(page, /^007 PIT\s+ZBP6/)
  await expect(textOnlyCall).toContainText('Änderungen darunter')

  await toggle(page).click()
  await expect(textOnlyCall.locator('[data-changes-below]')).toHaveCount(0)
  await expect(node(page, /^002 COPY\s+ZB10/)).toContainText('Änderungen darunter')

  await toggle(page).click()
  await expect(textOnlyCall).toContainText('Änderungen darunter')
})

test('the Schalter is off again in the next Vergleich after „Vergleich beenden“', async ({ page }) => {
  await startComparison(page, 'schema')
  await toggle(page).click()
  await expect(toggle(page)).toBeChecked()

  await page.getByRole('button', { name: 'Vergleich beenden' }).click()
  await expect(changes(page)).toHaveCount(0)
  await choose(page, 'Vergleichen mit …', 'compare-schema-compare.fixed.txt')
  await expect(changes(page)).toBeVisible()

  await expect(toggle(page)).not.toBeChecked()
  await expect(entry(page, 'ZS10')).toContainText('nur Text')
})
