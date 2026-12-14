import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

const BASE = 'compare-copy-base.fixed.txt'
const COPY = 'compare-copy-compare.fixed.txt'

/** Paar „Kopie neben dem Original“: ZDV0 is a copy of ZV00 under a new name. */
async function startComparison(page: Page, base = BASE, other = COPY) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', base)
  await choose(page, 'Vergleichen mit …', other)
  await expect(changes(page)).toBeVisible()
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const entry = (page: Page, group: 'Schemen' | 'PCRs', name: string) =>
  changes(page).getByRole('list', { name: group }).getByRole('listitem').filter({ hasText: name })
const assignButton = (page: Page, group: 'Schemen' | 'PCRs', name: string) =>
  entry(page, group, name).getByRole('button', { name: 'Zuordnen …' })
const picker = (page: Page) => changes(page).getByRole('combobox')
const options = (page: Page) => changes(page).getByRole('listbox').getByRole('option')
const assignments = (page: Page) => changes(page).getByRole('list', { name: 'Zuordnungen' }).getByRole('listitem')
const assignment = (page: Page, pair: string) => assignments(page).filter({ hasText: pair })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, name: string | RegExp) => diagram(page).getByRole('group', { name })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })

test('„Zuordnen …“ stands only at neuen and entfernten entries and offers the objects of the same Art', async ({ page }) => {
  await startComparison(page)

  // Schemen: +ZDV0, +ZDV1; PCRs: +ZDP1. The unveränderte ZV00 is not listed.
  await expect(changes(page).getByRole('button', { name: 'Zuordnen …' })).toHaveCount(3)
  await expect(assignButton(page, 'Schemen', 'ZV00')).toHaveCount(0)

  await assignButton(page, 'Schemen', 'ZDV0').click()
  await expect(picker(page)).toBeFocused()
  await expect(picker(page)).toHaveAccessibleName('Partner für ZDV0 aus dem Ausgangsstand')
  await expect(options(page)).toHaveText([/ZV00/, /ZV10/, /ZV90/, /ZV95/])
  await page.keyboard.press('Escape')
  await expect(picker(page)).toHaveCount(0)
  await expect(assignButton(page, 'Schemen', 'ZDV0')).toBeFocused()

  await assignButton(page, 'PCRs', 'ZDP1').click()
  await expect(options(page)).toHaveText([/ZVP1/])
})

test('a manual Zuordnung: typing filters, the Änderungsliste stays, the diagram of ZDV0 is marked against ZV00', async ({
  page,
}) => {
  await startComparison(page)
  await assignButton(page, 'Schemen', 'ZDV0').click()
  await page.keyboard.type('v1')
  await expect(options(page)).toHaveText([/ZV10/])
  await page.keyboard.press('Backspace')
  await page.keyboard.type('00')
  await expect(options(page)).toHaveText([/ZV00/])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')

  await expect(picker(page)).toHaveCount(0)
  await expect(assignments(page)).toHaveText([/ZV00\s*↔\s*ZDV0\s*3 Abweichungen/])
  // The Änderungsliste only uses the Namenszuordnung: ZDV0 stays neu, ZV00 is not listed.
  await expect(entry(page, 'Schemen', 'ZDV0')).toContainText('neu')
  await expect(entry(page, 'Schemen', 'ZV00')).toHaveCount(0)

  await assignment(page, 'ZDV0').getByRole('button', { name: /ZV00 ↔ ZDV0/ }).click()
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText('ZV00 ↔ ZDV0')
  await expect(details(page)).toContainText('3 Abweichungen')
  // The root ZDV0 is marked against ZV00, not neu as a whole.
  await expect(node(page, /^002 COPY/).locator('[data-change]')).toHaveCount(0)
  await expect(node(page, /^003 COPY/)).toContainText('~geändert')
  await expect(node(page, /^004 COPY/)).toContainText('+neu')
})

test('one object with two partners, „Lösen“ and no Zuordnungen after „Vergleich beenden“', async ({ page }) => {
  await startComparison(page)
  await assignButton(page, 'Schemen', 'ZDV0').click()
  await options(page).filter({ hasText: 'ZV00' }).click()
  await assignButton(page, 'Schemen', 'ZDV1').click()
  await options(page).filter({ hasText: 'ZV00' }).click()

  await expect(assignments(page)).toHaveText([/ZV00\s*↔\s*ZDV0\s*3 Abweichungen/, /ZV00\s*↔\s*ZDV1\s*4 Abweichungen/])

  await assignment(page, 'ZDV0').getByRole('button', { name: 'Lösen' }).click()
  await expect(assignments(page)).toHaveText([/ZV00\s*↔\s*ZDV1/])

  await page.getByRole('button', { name: 'Vergleich beenden' }).click()
  await choose(page, 'Vergleichen mit …', COPY)
  await expect(changes(page)).toBeVisible()
  await expect(changes(page).getByRole('list', { name: 'Zuordnungen' })).toHaveCount(0)
})

test('an entferntes object is assigned to an object of the Vergleichsstand', async ({ page }) => {
  await startComparison(page, COPY, BASE)
  await assignButton(page, 'PCRs', 'ZDP1').click()
  await expect(picker(page)).toHaveAccessibleName('Partner für ZDP1 aus dem Vergleichsstand')
  await expect(options(page)).toHaveText([/ZVP1/])
  await page.keyboard.press('Enter')

  await expect(assignments(page)).toHaveText([/ZDP1\s*↔\s*ZVP1\s*1 Abweichung/])
  await expect(entry(page, 'PCRs', 'ZDP1')).toContainText('entfernt')
  await assignment(page, 'ZVP1').getByRole('button', { name: /ZDP1 ↔ ZVP1/ }).click()
  await expect(details(page).getByRole('heading', { level: 2 })).toContainText('ZDP1 ↔ ZVP1')
})
