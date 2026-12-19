/**
 * PROJ-11 Dokumentation aus dem Beispiel (#123): with the Beispiel loaded the Dokumentation is created as for any
 * Stand (PROJ-6) and its Kopf says „Beispieldaten“, in HTML and in Markdown. A Dokumentation from own exports, also
 * after an own file replaced the Beispiel, has no Vermerk. In the Beispielvergleich, as in any Vergleich, there is no
 * Dokumentation.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { expect, test, type Page, type TestInfo } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const button = (page: Page) => details(page).getByRole('button', { name: 'Dokumentation erstellen' })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Dokumentation erstellen' })
const exampleMark = (page: Page) => page.getByRole('note', { name: 'Beispieldaten' })

type Format = 'HTML' | 'Markdown'
const FORMATS: readonly Format[] = ['HTML', 'Markdown']

async function loadExample(page: Page) {
  await page.goto('/')
  await page.getByRole('main').getByRole('button', { name: 'Beispiel laden' }).click()
  await expect(exampleMark(page)).toBeVisible()
}

/** „Datei auswählen“ on the start page, „Datei hinzufügen“ in the header once a Stand is loaded. */
async function chooseFile(page: Page, name: string, button = 'Datei auswählen') {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
  await expect(overview(page)).toBeVisible()
}

async function loadOwn(page: Page) {
  await page.goto('/')
  await chooseFile(page, 'documentation.fixed.txt')
}

/** Opens the overview group (e.g. „Hauptschemen“) and clicks the entry ending in `name`. */
async function pick(page: Page, groupLabel: string, name: string) {
  const group = overview(page).getByRole('treeitem', { name: new RegExp(`^${groupLabel} \\(\\d+\\)$`) })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText(groupLabel, { exact: true }).click()
  await group.getByRole('treeitem', { name: new RegExp(`(^|\\s)${name}(\\s|$)`) }).first().click()
  await expect(heading(page)).toHaveText(name)
}

/** Creates the Dokumentation of the shown object in `format` and returns the saved file's path and content. */
async function download(page: Page, testInfo: TestInfo, format: Format) {
  await button(page).click()
  const radio = dialog(page).getByRole('radiogroup', { name: 'Format' }).getByRole('radio', { name: format })
  await radio.click()
  await expect(radio).toBeChecked()
  const pending = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Herunterladen' }).click()
  const file = await pending
  const path = testInfo.outputPath(file.suggestedFilename())
  await file.saveAs(path)
  await expect(dialog(page)).toHaveCount(0)
  return { name: file.suggestedFilename(), path, content: readFileSync(path, 'utf8') }
}

for (const format of FORMATS) {
  test(`${format}: the Dokumentation from the Beispiel says „Beispieldaten“ in its Kopf`, async ({ page }, testInfo) => {
    await loadExample(page)
    await pick(page, 'Hauptschemen', 'ZABR')
    const file = await download(page, testInfo, format)
    if (format === 'Markdown') {
      expect(file.name).toBe('ZABR-dokumentation.md')
      // Kopf: the Vermerk right below the title, before the Startobjekt.
      expect(file.content).toMatch(/^# Dokumentation ZABR\n\n> \*\*Beispieldaten:\*\* [^\n]+\n\n- Startobjekt: /)
      return
    }
    expect(file.name).toBe('ZABR-dokumentation.html')
    await page.goto(pathToFileURL(file.path).href)
    const note = page.getByRole('note')
    await expect(note).toHaveText('Beispieldaten: Frei erfunden, keine echten Kundendaten.')
    await expect(note).toBeInViewport()
    // In the Kopf: between the title and the Inhaltsverzeichnis.
    const order = await page.evaluate(() =>
      [...document.querySelectorAll('main > *')].slice(0, 3).map((el) => el.tagName + (el.getAttribute('role') ?? '')),
    )
    expect(order).toEqual(['H1', 'Pnote', 'UL'])
  })

  test(`${format}: the Dokumentation from own exports has no Vermerk`, async ({ page }, testInfo) => {
    await loadOwn(page)
    await pick(page, 'Hauptschemen', 'ZDO0')
    const file = await download(page, testInfo, format)
    expect(file.content).toContain('Dokumentation ZDO0')
    expect(file.content).not.toContain('Beispieldaten')
  })
}

test('an own file replacing the Beispiel gives a Dokumentation without Vermerk (PCR as Startobjekt)', async ({ page }, testInfo) => {
  await loadExample(page)
  await pick(page, 'PCRs', 'ZB01')
  const fromExample = await download(page, testInfo, 'Markdown')
  expect(fromExample.content).toContain('Beispieldaten')

  await chooseFile(page, 'documentation.fixed.txt', 'Datei hinzufügen')
  await expect(exampleMark(page)).toHaveCount(0)
  await pick(page, 'PCRs', 'ZDPA')
  for (const format of FORMATS) expect((await download(page, testInfo, format)).content).not.toContain('Beispieldaten')
})

test('the Beispielvergleich offers no Dokumentation, „Vergleich beenden“ offers it again with Vermerk', async ({ page }, testInfo) => {
  await loadExample(page)
  await exampleMark(page).getByRole('button', { name: 'Beispiel vergleichen' }).click()
  await expect(page.getByRole('button', { name: 'Vergleich beenden' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.getByRole('banner').getByRole('combobox', { name: 'Suche' }).fill('ZABR')
  await expect(page.getByRole('listbox', { name: 'Suchtreffer' }).getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZABR')
  await expect(button(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'Vergleich beenden' }).click()
  await expect(exampleMark(page)).toBeVisible()
  await pick(page, 'Hauptschemen', 'ZABR')
  expect((await download(page, testInfo, 'Markdown')).content).toContain('> **Beispieldaten:**')
})
