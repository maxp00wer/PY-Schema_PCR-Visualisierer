/// <reference lib="dom" />
// DOM types for the DataTransfer built inside the page (drop test).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(names.map(fixture))
}

async function startComparison(page: Page, base: string, other: string) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', base)
  await choose(page, 'Vergleichen mit …', other)
  await expect(changes(page)).toBeVisible()
}

/** Drops a fixture anywhere on the window. */
async function drop(page: Page, name: string) {
  const content = readFileSync(fixture(name), 'utf8')
  const dataTransfer = await page.evaluateHandle(
    ([text, fileName]) => {
      const dt = new DataTransfer()
      dt.items.add(new File([text], fileName, { type: 'text/plain' }))
      return dt
    },
    [content, name] as const,
  )
  const target = page.getByRole('complementary', { name: 'Details' })
  await target.dispatchEvent('dragenter', { dataTransfer })
  await target.dispatchEvent('dragover', { dataTransfer })
  await target.dispatchEvent('drop', { dataTransfer })
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const standOf = (page: Page, label: 'Ausgangsstand' | 'Vergleichsstand') =>
  changes(page).getByRole('group', { name: label })
const exportsOf = (page: Page, label: 'Ausgangsstand' | 'Vergleichsstand') =>
  standOf(page, label).getByRole('list', { name: 'Exporte' }).getByRole('listitem')
const entry = (page: Page, group: 'Schemen' | 'PCRs', name: string) =>
  changes(page).getByRole('list', { name: group }).getByRole('listitem').filter({ hasText: name })
const assignments = (page: Page) => changes(page).getByRole('list', { name: 'Zuordnungen' }).getByRole('listitem')
const dialog = (page: Page) => page.getByRole('alertdialog', { name: 'Zu welchem Stand?' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const rootNode = (page: Page, name: string) => diagram(page).getByRole('group', { name: new RegExp(`^${name}\\b`) }).first()
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })

async function assign(page: Page, name: string, partner: string) {
  await entry(page, 'Schemen', name).getByRole('button', { name: 'Zuordnen …' }).click()
  await page.keyboard.type(partner)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
}

test('„Tauschen“ swaps the Stände: neu becomes entfernt, Zuordnungen and Detailauswahl keep their objects', async ({
  page,
}) => {
  await startComparison(page, 'compare-copy-base.fixed.txt', 'compare-copy-compare.fixed.txt')
  await assign(page, 'ZDV0', 'ZV00')
  await entry(page, 'Schemen', 'ZDV0').getByRole('button', { name: /ZDV0/ }).click()
  await expect(entry(page, 'Schemen', 'ZDV0')).toContainText('neu')
  await expect(rootNode(page, 'ZDV0')).toBeVisible()

  await changes(page).getByRole('button', { name: 'Tauschen' }).click()

  await expect(exportsOf(page, 'Ausgangsstand')).toHaveText(['compare-copy-compare.fixed.txt'])
  await expect(exportsOf(page, 'Vergleichsstand')).toHaveText(['compare-copy-base.fixed.txt'])
  await expect(entry(page, 'Schemen', 'ZDV0')).toContainText('entfernt')
  await expect(entry(page, 'PCRs', 'ZDP1')).toContainText('entfernt')
  await expect(entry(page, 'Schemen', 'ZV90')).toContainText('nicht vergleichbar')
  await expect(assignments(page)).toHaveText([/ZDV0\s*↔\s*ZV00\s*3 Abweichungen/])
  // ZDV0 is still the Detailauswahl, now from the Ausgangsstand; the diagram shows the new Vergleichsstand.
  await expect(entry(page, 'Schemen', 'ZDV0').getByRole('button', { name: /ZDV0/ })).toHaveAttribute('aria-current', 'true')
  await expect(details(page).getByRole('status', { name: 'Änderungsart im Vergleich' })).toContainText('entfernt')
  await expect(rootNode(page, 'ZV00')).toBeVisible()

  await changes(page).getByRole('button', { name: 'Tauschen' }).click()
  await expect(exportsOf(page, 'Ausgangsstand')).toHaveText(['compare-copy-base.fixed.txt'])
  await expect(entry(page, 'Schemen', 'ZDV0')).toContainText('neu')
  await expect(assignments(page)).toHaveText([/ZV00\s*↔\s*ZDV0\s*3 Abweichungen/])
})

test('drag & drop asks for the target Stand; the Vergleich is computed again, Zuordnung, root and Auswahl stay', async ({
  page,
}) => {
  await startComparison(page, 'compare-copy-base.fixed.txt', 'compare-copy-compare.fixed.txt')
  await assign(page, 'ZDV0', 'ZV00')
  await entry(page, 'Schemen', 'ZDV1').getByRole('button', { name: /ZDV1/ }).click()
  await expect(rootNode(page, 'ZDV1')).toBeVisible()

  // Abbrechen loads nothing.
  await drop(page, 'compare-noise-base.fixed.txt')
  await expect(dialog(page)).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Abbrechen' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(exportsOf(page, 'Vergleichsstand')).toHaveCount(1)
  await expect(exportsOf(page, 'Ausgangsstand')).toHaveCount(1)

  await drop(page, 'compare-noise-base.fixed.txt')
  await dialog(page).getByRole('button', { name: 'Vergleichsstand' }).click()

  await expect(exportsOf(page, 'Vergleichsstand')).toHaveText([
    'compare-copy-compare.fixed.txt',
    'compare-noise-base.fixed.txt',
  ])
  await expect(exportsOf(page, 'Ausgangsstand')).toHaveCount(1)
  await expect(entry(page, 'Schemen', 'ZN00')).toContainText('neu')
  await expect(assignments(page)).toHaveText([/ZV00\s*↔\s*ZDV0/])
  await expect(entry(page, 'Schemen', 'ZDV1').getByRole('button', { name: /ZDV1/ })).toHaveAttribute('aria-current', 'true')
  await expect(rootNode(page, 'ZDV1')).toBeVisible()
})

test('„Datei hinzufügen“ asks for the target Stand; the file goes to the Ausgangsstand with the usual messages', async ({
  page,
}) => {
  await startComparison(page, 'compare-noise-base.fixed.txt', 'compare-noise-compare-1.fixed.txt')
  await expect(entry(page, 'Schemen', 'ZN20')).toBeVisible()

  await choose(page, 'Datei hinzufügen', 'compare-noise-compare-2.fixed.txt')
  await dialog(page).getByRole('button', { name: 'Ausgangsstand' }).click()
  await expect(exportsOf(page, 'Ausgangsstand')).toHaveCount(2)
  await expect(exportsOf(page, 'Vergleichsstand')).toHaveText(['compare-noise-compare-1.fixed.txt'])

  await choose(page, 'Datei hinzufügen', 'compare-noise-compare-2.fixed.txt')
  await dialog(page).getByRole('button', { name: 'Vergleichsstand' }).click()
  await expect(exportsOf(page, 'Vergleichsstand')).toHaveCount(2)
  await expect(changes(page)).toContainText('Keine Unterschiede')

  // A rejected file: the usual message, nothing changes.
  await choose(page, 'Datei hinzufügen', 'foreign-text.txt')
  await dialog(page).getByRole('button', { name: 'Vergleichsstand' }).click()
  await expect(page.getByText('„foreign-text.txt“ wurde nicht geladen')).toBeVisible()
  await expect(exportsOf(page, 'Vergleichsstand')).toHaveCount(2)
})

test('each Stand has a Zugang to its own Diagnosen', async ({ page }) => {
  await startComparison(page, 'realistic.fixed.txt', 'unknown-line.fixed.txt')
  const list = page.getByRole('main').getByRole('region', { name: 'Diagnosenliste' })

  await standOf(page, 'Ausgangsstand').getByRole('button', { name: 'Diagnosen 6' }).click()
  await expect(list.getByRole('heading', { level: 2 })).toHaveText('Diagnosen – Ausgangsstand')
  await expect(list.getByRole('listitem')).toHaveCount(6)

  await standOf(page, 'Vergleichsstand').getByRole('button', { name: 'Diagnosen 1' }).click()
  await expect(list.getByRole('heading', { level: 2 })).toHaveText('Diagnosen – Vergleichsstand')
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('Unbekannte Zeile')
})
