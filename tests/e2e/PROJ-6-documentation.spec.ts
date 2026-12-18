/**
 * PROJ-6 Dokumentation, Seam 2: button in the detail column (schema and PCR), dialog with the Anzahlen, Abbrechen/Esc,
 * format choice with HTML and Markdown download, the opened HTML file, no button in a Vergleich or for a Fehlendes Objekt, operation at 375 px with the keyboard only.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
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

/** Chooses the format in the open dialog. */
async function chooseFormat(page: Page, format: 'HTML' | 'Markdown') {
  const radio = dialog(page).getByRole('radiogroup', { name: 'Format' }).getByRole('radio', { name: format })
  await radio.click()
  await expect(radio).toBeChecked()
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
  await expect(dialog(page)).toContainText('1 fehlendes Objekt')
  await chooseFormat(page, 'Markdown')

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
  expect((await download).suggestedFilename()).toBe('ZDO1-dokumentation.html')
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
  expect((await download).suggestedFilename()).toBe('ZDO0-dokumentation.html')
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
  await chooseFormat(page, 'Markdown')

  const download = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Herunterladen' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('ZDN1-dokumentation.md')
  const content = readFileSync((await file.path())!, 'utf8')
  expect(content).toContain('- Startobjekt: [PCR ZDN1](#pcr-ZDN1)')
  expect(content).toContain('- PCY [ZDPB](#pcr-ZDPB)')
  expect(content).not.toContain('<a id="schema-')
})

test('HTML is the preset format; the downloaded file works on its own and a Sprungmarke jumps', async ({ page }, testInfo) => {
  await load(page)
  await pick(page, 'Hauptschemen', 'ZDO0')
  await button(page).click()
  const formats = dialog(page).getByRole('radiogroup', { name: 'Format' })
  await expect(formats.getByRole('radio')).toHaveCount(2)
  await expect(formats.getByRole('radio', { name: 'HTML' })).toBeChecked()

  const download = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Herunterladen' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('ZDO0-dokumentation.html')
  // Saved under its own name, so the browser opens it as HTML.
  const path = testInfo.outputPath(file.suggestedFilename())
  await file.saveAs(path)
  const content = readFileSync(path, 'utf8')
  expect(content).toContain("src: url(data:font/woff2;base64,")
  expect(content).not.toMatch(/<script/i)

  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  const errors: string[] = []
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto(pathToFileURL(path).href)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dokumentation ZDO0')
  expect(await page.evaluate(() => document.fonts.check('14px Inter'))).toBe(true)
  await page.getByRole('navigation').getByRole('link', { name: 'PCR ZDPB' }).click()
  await expect(page).toHaveURL(/#pcr-ZDPB$/)
  await expect(page.locator('#pcr-ZDPB').getByRole('heading', { level: 2 })).toBeInViewport()
  expect(requests.filter((url) => !url.startsWith('file:') && !url.startsWith('data:'))).toEqual([])
  expect(errors).toEqual([])

  // Narrow window: wide tables scroll inside their box, the page itself does not get wider.
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  // The Hinweise of a Schemazeile are visible when the file is opened, without moving the table sideways.
  await page.reload()
  const schema = page.locator('#schema-ZDO0')
  for (const note of ['deaktiviert', 'Klammer nicht geschlossen', 'ZDO9 (fehlt im Stand)']) {
    const cell = schema.getByRole('cell').filter({ hasText: new RegExp(`^${note.replace(/[()]/g, '\\$&')}$`) })
    await expect(cell).toBeVisible()
    // Measured without scrolling: the box of the table does not hide anything to the right.
    const box = await cell.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return { left: rect.left, right: rect.right, hidden: el.scrollWidth - el.clientWidth }
    })
    expect(box.left, note).toBeGreaterThanOrEqual(0)
    expect(box.right, note).toBeLessThanOrEqual(375)
    expect(box.hidden, note).toBeLessThanOrEqual(0)
  }
  expect(await schema.locator('.table').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  // Without the visible table head every parameter still names its column.
  const print = schema.getByRole('row').filter({ hasText: '012' })
  const labels = await print.getByRole('cell').evaluateAll((cells) =>
    cells.filter((cell) => cell.textContent !== '').map((cell) => getComputedStyle(cell, '::before').content),
  )
  expect(labels).toEqual(['none', 'none', '"Par1: "', '"Par2: "'])
})

test('„ohne PCRs“ changes the Anzahl at once, works with the keyboard at 375 px and leaves out the PCR sections', async ({ page }) => {
  await load(page, 375)
  await pick(page, 'Hauptschemen', 'ZDO0')
  await button(page).click()
  const toggle = dialog(page).getByRole('switch', { name: 'ohne PCRs' })
  await expect(toggle).not.toBeChecked()
  await expect(dialog(page)).toContainText('4 PCRs')

  await toggle.focus()
  await page.keyboard.press('Space')
  await expect(toggle).toBeChecked()
  await expect(dialog(page)).toContainText('4 Schemen')
  await expect(dialog(page)).toContainText('0 PCRs')
  const box = (await dialog(page).boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  await chooseFormat(page, 'Markdown')
  await expect(toggle).toBeChecked()
  const download = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Herunterladen' }).click()
  const content = readFileSync((await (await download).path())!, 'utf8')
  expect(content).toContain('<a id="schema-ZDO1"></a>')
  expect(content).not.toContain('<a id="pcr-')
  expect(content).toContain('ZDPC (nicht enthalten)')
  expect(content).toContain('- PCRs: ausgelassen („ohne PCRs“)')

  await button(page).click()
  await expect(dialog(page).getByRole('switch', { name: 'ohne PCRs' })).not.toBeChecked()
})
