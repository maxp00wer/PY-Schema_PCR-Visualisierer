/**
 * PROJ-6 Dokumentation, Seam 2: button in the detail column (schema and PCR), dialog with the Anzahlen, Abbrechen/Esc,
 * Markdown download, no button in a Vergleich or for a Fehlendes Objekt, operation at 375 px with the keyboard only.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('documentation.fixed.txt'))
  await expect(overview(page)).toBeVisible()
}

const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const button = (page: Page) => details(page).getByRole('button', { name: 'Dokumentation erstellen' })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Dokumentation erstellen' })

/** Opens the overview group (e.g. „Schemen“) and clicks the entry ending in `name`. */
async function pick(page: Page, groupLabel: string, name: string) {
  const group = overview(page).getByRole('treeitem', { name: new RegExp(`^${groupLabel} \\(\\d+\\)$`) })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText(groupLabel, { exact: true }).click()
  await group.getByRole('treeitem', { name: new RegExp(`(^|\\s)${name}(\\s|$)`) }).first().click()
  await expect(heading(page)).toHaveText(name)
}

/** Fails the test on any download. */
function noDownload(page: Page) {
  const downloads: string[] = []
  page.on('download', (download) => downloads.push(download.suggestedFilename()))
  return downloads
}

test('the dialog shows the Anzahlen and downloads `<Startobjekt>-dokumentation.md`', async ({ page }) => {
  await load(page)
  await pick(page, 'Schemen', 'ZDO1')
  await button(page).click()
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page)).toContainText('2 Schemen')
  await expect(dialog(page)).toContainText('3 PCRs')
  await expect(dialog(page)).toContainText('0 fehlende Objekte')

  const download = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Herunterladen' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('ZDO1-dokumentation.md')
  const content = readFileSync((await file.path())!, 'utf8')
  expect(content).toMatch(/^# Dokumentation ZDO1\n/)
  expect(content).toContain('<a id="schema-ZDN1"></a>')
  expect(content).toContain('<a id="pcr-ZDPB"></a>')
  await expect(dialog(page)).toHaveCount(0)
})

test('Abbrechen and Esc download nothing', async ({ page }) => {
  await load(page)
  const downloads = noDownload(page)
  await pick(page, 'Hauptschemen', 'ZDO0')
  await button(page).click()
  await expect(dialog(page)).toContainText('4 Schemen')
  await expect(dialog(page)).toContainText('1 fehlendes Objekt')
  await dialog(page).getByRole('button', { name: 'Abbrechen' }).click()
  await expect(dialog(page)).toHaveCount(0)

  await button(page).click()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(button(page)).toBeFocused()
  expect(downloads).toEqual([])
})

test('the shown schema is the Startobjekt, also after a jump in the detail column', async ({ page }) => {
  await load(page)
  await pick(page, 'Schemen', 'ZDN1')
  // „Aufgerufen aus“ leads to the calling schema ZDO1.
  await details(page).getByRole('list', { name: 'Aufgerufen aus', exact: true }).getByRole('button').first().click()
  await expect(heading(page)).toHaveText('ZDO1')
  await button(page).click()
  await expect(dialog(page)).toContainText('ZDO1')
  const download = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Herunterladen' }).click()
  expect((await download).suggestedFilename()).toBe('ZDO1-dokumentation.md')
})

test('no button for a Fehlendes Objekt or in a Vergleich', async ({ page }) => {
  await load(page)
  await pick(page, 'Fehlend', 'ZDO9')
  await expect(button(page)).toHaveCount(0)

  await pick(page, 'Hauptschemen', 'ZDO0')
  await expect(button(page)).toBeVisible()

  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Vergleichen mit …', exact: true }).click()
  await (await chooser).setFiles(fixture('documentation.fixed.txt'))
  await expect(page.getByRole('button', { name: 'Vergleich beenden' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.getByRole('banner').getByRole('combobox', { name: 'Suche' }).fill('ZDO0')
  await expect(page.getByRole('listbox', { name: 'Suchtreffer' }).getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZDO0')
  await expect(details(page).getByRole('button', { name: 'Als Diagramm öffnen' })).toBeVisible()
  await expect(button(page)).toHaveCount(0)
})

test('button and dialog work at 375 px with the keyboard only', async ({ page }) => {
  await load(page, 375)
  await pick(page, 'Hauptschemen', 'ZDO0')
  await button(page).focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  const box = (await dialog(page).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  const download = page.waitForEvent('download')
  const target = dialog(page).getByRole('button', { name: 'Herunterladen' })
  for (let i = 0; i < 5 && !(await target.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
  await page.keyboard.press('Enter')
  expect((await download).suggestedFilename()).toBe('ZDO0-dokumentation.md')
})

test('a PCR is a Startobjekt too: dialog without „ohne PCRs“, download `<PCR>-dokumentation.md`', async ({ page }) => {
  await load(page)
  await pick(page, 'PCRs', 'ZDN1')
  await button(page).click()
  await expect(dialog(page)).toContainText('ZDN1')
  await expect(dialog(page)).toContainText('0 Schemen')
  await expect(dialog(page)).toContainText('2 PCRs')
  await expect(dialog(page).getByRole('switch')).toHaveCount(0)
  await expect(dialog(page)).not.toContainText('ohne PCRs')

  const download = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Herunterladen' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('ZDN1-dokumentation.md')
  const content = readFileSync((await file.path())!, 'utf8')
  expect(content).toContain('- Startobjekt: [PCR ZDN1](#pcr-ZDN1)')
  expect(content).toContain('- PCY [ZDPB](#pcr-ZDPB)')
  expect(content).not.toContain('<a id="schema-')
})
