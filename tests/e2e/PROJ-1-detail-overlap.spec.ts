import { expect, test, type Locator, type Page } from '@playwright/test'

// Long file name and long schema/PCR lines: the raw line must not run under the Fundstelle.
const FILE = 'D000_unkonv_gross.txt'
// A file name so long that the Fundstelle alone fills the detail column.
const VERY_LONG_FILE = 'D000_unkonv_gross_mit_sehr_langem_namen_fuer_die_abnahme_x.txt'
const EXPORT = [
  '01.12.2026   Schemen und Rechenregeln drucken                                   1',
  '--------------------------------------------------------------------------------',
  '',
  'ZT60 001 COM                           Schema mit ausfuehrlichem, sehr langem Text',
  'ZT60 002 PIT   ZP60 GEN                Bekannte Funktion mit langem Kommentartext',
  'ZP60*****          ADDWT *   ELIMI *   RESET RA  PCY ZP61',
  'ZP61****1          ADDWT *   ELIMI *   RESET RA  GCY ZP69',
  'ZT60 003 PIT   ZP68 GEN            *   Deaktivierter Aufruf einer fehlenden PCR',
  'ZT60 004 PIT   ZP68 GEN                Aufruf einer fehlenden PCR mit langem Text',
  '',
  '--------------------------------------------------------------------------------',
  '',
].join('\n')

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

async function load(page: Page, fileName: string, viewport = { width: 1600, height: 1000 }) {
  await page.setViewportSize(viewport)
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  const file = { name: fileName, mimeType: 'text/plain', buffer: Buffer.from(EXPORT, 'latin1') }
  await (await chooser).setFiles(file)
  await expect(tree(page)).toBeVisible()
}

const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const groupItem = (page: Page, label: RegExp) => tree(page).getByRole('treeitem', { name: label })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })

async function expandGroup(page: Page, label: string) {
  const group = groupItem(page, new RegExp(`^${label} \\(\\d+\\)$`))
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText(label, { exact: true }).click()
}

/** Right edge of what is painted of the element's text: the text's extent, cut at the element's box if it clips its overflow. */
function visibleRight(el: Element): number {
  const range = document.createRange()
  range.selectNodeContents(el)
  const textRight = range.getBoundingClientRect().right
  const box = el.getBoundingClientRect()
  return getComputedStyle(el).overflowX === 'visible' ? textRight : Math.min(textRight, box.right)
}

/**
 * Every row of the list: raw line and Fundstelle do not overlap, part of the raw line stays visible, and the Fundstelle
 * (with its line number) is complete and inside the list.
 */
async function expectRowLayout(list: Locator, fileName: string) {
  const rows = list.getByRole('listitem')
  await expect(rows.first()).toBeVisible()
  const count = await rows.count()
  expect(count).toBeGreaterThan(0)
  const listBox = (await list.boundingBox())!
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i)
    const raw = row.locator('code')
    const source = row.getByText(new RegExp(`^${escapeRegExp(fileName)}:\\d+$`))
    await expect(source).toBeVisible()
    const rawBox = (await raw.boundingBox())!
    const rawRight = await raw.evaluate(visibleRight)
    const sourceBox = (await source.boundingBox())!
    expect(rawBox.width, `row ${i}: raw line squeezed to nothing`).toBeGreaterThan(50)
    const sideBySide = sourceBox.y < rawBox.y + rawBox.height - 0.5
    if (sideBySide) expect(rawRight, `row ${i}: raw line runs under the Fundstelle`).toBeLessThanOrEqual(sourceBox.x)
    else {
      const rawBottom = rawBox.y + rawBox.height - 0.5
      expect(sourceBox.y, `row ${i}: wrapped Fundstelle overlaps the raw line`).toBeGreaterThanOrEqual(rawBottom)
    }
    expect(rawBox.x + rawBox.width, `row ${i}: raw line outside the list`).toBeLessThanOrEqual(
      listBox.x + listBox.width + 0.5,
    )
    expect(sourceBox.x, `row ${i}: Fundstelle outside the list`).toBeGreaterThanOrEqual(listBox.x - 0.5)
    expect(sourceBox.x + sourceBox.width, `row ${i}: Fundstelle outside the list`).toBeLessThanOrEqual(
      listBox.x + listBox.width + 0.5,
    )
    // Right-aligned: the Fundstelle ends at the row's right edge (up to the highlighted row's padding).
    const rowBox = (await row.boundingBox())!
    const gap = rowBox.x + rowBox.width - (sourceBox.x + sourceBox.width)
    expect(gap, `row ${i}: Fundstelle not right-aligned`).toBeLessThanOrEqual(5)
    const clipped = await source.evaluate((el) => el.scrollWidth > el.clientWidth)
    expect(clipped, `row ${i}: Fundstelle clipped`).toBe(false)
    // Tabs and fixed-width alignment are kept.
    await expect(raw).toHaveCSS('white-space', 'pre')
    // The full raw line stays reachable (tooltip).
    const text = (await raw.textContent()) ?? ''
    await expect(row).toHaveAttribute('title', new RegExp(escapeRegExp(text.trimEnd())))
  }
}

/** Loads the export under `fileName` and checks the row layout of all four lists with raw line + Fundstelle. */
async function checkAllLists(page: Page, fileName: string, viewport?: { width: number; height: number }) {
  await load(page, fileName, viewport)
  // Schema
  await expandGroup(page, 'Hauptschemen')
  await groupItem(page, /ZT60/).first().click()
  await expect(details(page).getByRole('heading', { name: 'ZT60' })).toBeVisible()
  await expectRowLayout(details(page).getByRole('list', { name: 'Zeilen' }), fileName)
  // The deactivated hint survives next to the full line.
  const deactivated = details(page).getByRole('listitem').filter({ hasText: 'Deaktivierter Aufruf' })
  await expect(deactivated).toHaveAttribute('title', /deaktiviert/)
  await expect(deactivated).toHaveAttribute('title', /ZT60 003 PIT {3}ZP68/)
  // A highlighted (selected) line keeps raw line and Fundstelle apart, too.
  await diagram(page).getByRole('group', { name: /^001 COM/ }).first().click()
  await expect(details(page).locator('[aria-current="true"]')).toContainText('ZT60 001 COM')
  await expectRowLayout(details(page).getByRole('list', { name: 'Zeilen' }), fileName)

  // PCR
  await expandGroup(page, 'PCRs')
  await groupItem(page, /ZP60/).first().click()
  await expect(details(page).getByRole('heading', { name: 'ZP60' })).toBeVisible()
  await details(page).getByRole('button', { name: 'Rohzeilen' }).click()
  await expectRowLayout(details(page).getByRole('list', { name: 'Zeilen' }), fileName)

  // „Aufgerufen aus“: PCR node called by the diagram root ZP60.
  await expect(diagram(page)).toBeVisible()
  await diagram(page).getByRole('group', { name: /^ZP61/ }).first().click()
  await expect(details(page).getByRole('heading', { name: 'ZP61' })).toBeVisible()
  await expectRowLayout(details(page).getByRole('list', { name: 'Aufgerufen aus' }), fileName)

  // Missing object: callers from schema lines (one deactivated, with tag) and from a PCR line.
  await expandGroup(page, 'Fehlend')
  for (const name of [/ZP68/, /ZP69/]) {
    await groupItem(page, name).first().click()
    await expect(details(page).getByText('Fehlt im Stand')).toBeVisible()
    await expectRowLayout(details(page).getByRole('list', { name: 'Aufgerufen aus' }), fileName)
  }
}

test('schema, PCR, missing-object and „Aufgerufen aus“ rows keep raw line and Fundstelle apart', async ({ page }) => {
  await checkAllLists(page, FILE)
})

test('a very long file name wraps the Fundstelle below without hiding the raw line', async ({ page }) => {
  await checkAllLists(page, VERY_LONG_FILE)
})

test('a very long file name at 375 px keeps raw line and Fundstelle readable', async ({ page }) => {
  await checkAllLists(page, VERY_LONG_FILE, { width: 375, height: 900 })
})
