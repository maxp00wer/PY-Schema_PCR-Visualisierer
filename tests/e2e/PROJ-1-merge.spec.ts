/// <reference lib="dom" />
// DOM types for the DataTransfer built inside the page (drop test).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type FileChooser, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, files: Parameters<FileChooser['setFiles']>[0]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(files)
}

/** First load via the empty state („Datei auswählen“). */
const pickFiles = (page: Page, ...names: string[]) => choose(page, 'Datei auswählen', names.map(fixture))
/** Later loads via the header („Datei hinzufügen“). */
const addFiles = (page: Page, ...names: string[]) => choose(page, 'Datei hinzufügen', names.map(fixture))

const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const group = (page: Page, label: string, count: number) =>
  tree(page).getByRole('treeitem', { name: `${label} (${count})`, exact: true })

test('reloading via „Datei hinzufügen“ adds the missing schema and updates the counts', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'missing-schema.fixed.txt')
  await expect(group(page, 'Fehlend', 1)).toBeVisible()
  await expect(group(page, 'Diagnosen', 1)).toBeVisible()

  await addFiles(page, 'missing-schema-reload.fixed.txt')

  await expect(page.getByText('2 Exporte, 2 Schemen, 0 PCRs, 0 Diagnosen')).toBeVisible()
  await expect(group(page, 'Exporte', 2)).toBeVisible()
  await expect(group(page, 'Schemen', 2)).toBeVisible()
  await expect(group(page, 'Hauptschemen', 1)).toBeVisible()
  await expect(group(page, 'Fehlend', 0)).toBeVisible()
  await expect(group(page, 'Diagnosen', 0)).toBeVisible()
})

test('a multiple selection with an already loaded file loads the others and shows the error toast', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'merge-base.fixed.txt')
  await expect(group(page, 'Exporte', 1)).toBeVisible()

  await addFiles(page, 'merge-base.fixed.txt', 'merge-identical.fixed.txt')

  await expect(page.getByText('„merge-base.fixed.txt“ wurde nicht geladen')).toBeVisible()
  await expect(page.getByText('Diese Datei ist bereits geladen.')).toBeVisible()
  await expect(group(page, 'Exporte', 2)).toBeVisible()
  await expect(group(page, 'Schemen', 2)).toBeVisible()
  await expect(group(page, 'Diagnosen', 0)).toBeVisible()
})

test('differing content of the same schema and PCR yields two conflict diagnoses', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'merge-base.fixed.txt', 'merge-conflict.fixed.txt')

  await expect(page.getByText('2 Exporte, 1 Schema, 1 PCR, 2 Diagnosen')).toBeVisible()
  await expect(group(page, 'Diagnosen', 2)).toBeVisible()
})

test('a file larger than 20 MB is rejected and the Stand stays unchanged', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'merge-base.fixed.txt')
  await expect(group(page, 'Exporte', 1)).toBeVisible()

  await choose(page, 'Datei hinzufügen', {
    name: 'huge.txt',
    mimeType: 'text/plain',
    buffer: Buffer.alloc(20 * 1024 * 1024 + 1, 0x20),
  })

  await expect(page.getByText('„huge.txt“ wurde nicht geladen')).toBeVisible()
  await expect(page.getByText('Die Datei ist größer als 20 MB.')).toBeVisible()
  await expect(group(page, 'Exporte', 1)).toBeVisible()
})

test('files dropped anywhere on the window are added, also to a loaded Stand', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'missing-schema.fixed.txt')
  await expect(group(page, 'Exporte', 1)).toBeVisible()

  const content = readFileSync(fixture('missing-schema-reload.fixed.txt'), 'utf8')
  const dataTransfer = await page.evaluateHandle((text) => {
    const dt = new DataTransfer()
    dt.items.add(new File([text], 'missing-schema-reload.fixed.txt', { type: 'text/plain' }))
    return dt
  }, content)
  const target = page.getByRole('complementary', { name: 'Details' })
  await target.dispatchEvent('dragenter', { dataTransfer })
  await target.dispatchEvent('dragover', { dataTransfer })
  await target.dispatchEvent('drop', { dataTransfer })

  await expect(group(page, 'Exporte', 2)).toBeVisible()
  await expect(group(page, 'Fehlend', 0)).toBeVisible()
})

test('„Neu beginnen“ asks for confirmation: cancel keeps the Stand, confirm returns to the empty state', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Neu beginnen' })).toHaveCount(0)
  await pickFiles(page, 'merge-base.fixed.txt')
  await expect(group(page, 'Exporte', 1)).toBeVisible()

  await page.getByRole('button', { name: 'Neu beginnen' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(group(page, 'Exporte', 1)).toBeVisible()

  await page.getByRole('button', { name: 'Neu beginnen' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Neu beginnen' }).click()
  await expect(page.getByText('RPDASC00-Export hierher ziehen')).toBeVisible()
  await expect(tree(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Neu beginnen' })).toHaveCount(0)

  // The same file can be loaded again after starting over.
  await pickFiles(page, 'merge-base.fixed.txt')
  await expect(group(page, 'Exporte', 1)).toBeVisible()
})

test('the ESG blocks of a PCR are merged into one PCR whose detail shows the lines of every ESG', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'esg-blocks.fixed.txt')
  // Conflict ZE02 (same ESG, differing line) and unknown operation QQQ12 (reported once).
  await expect(page.getByText('1 Export, 1 Schema, 3 PCRs, 2 Diagnosen')).toBeVisible()

  await addFiles(page, 'esg-blocks-more.fixed.txt')
  // Plus conflict ZE01 (ESG 2 differs) and missing ZE04 (called from the new ESG 4).
  await expect(page.getByText('2 Exporte, 2 Schemen, 3 PCRs, 4 Diagnosen')).toBeVisible()

  await group(page, 'PCRs', 3).getByText('PCRs').click()
  await group(page, 'PCRs', 3).getByRole('treeitem', { name: /ZE01/ }).click()
  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name: 'ZE01' })).toBeVisible()
  await expect(details.getByText('3 Fundstellen')).toBeVisible()
  await details.getByRole('button', { name: 'Rohzeilen' }).click()
  await expect(details.getByRole('list', { name: 'Zeilen' }).getByRole('listitem')).toHaveCount(7)
  await expect(details.getByText('ZE014****          PCY ZE04')).toBeVisible()
})
