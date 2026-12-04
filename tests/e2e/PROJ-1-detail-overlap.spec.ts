import { expect, test, type Locator, type Page } from '@playwright/test'

// Long file name and long schema/PCR lines: the raw line must not run under the Fundstelle.
const FILE = 'D000_unkonv_gross.txt'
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

async function load(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  const file = { name: FILE, mimeType: 'text/plain', buffer: Buffer.from(EXPORT, 'latin1') }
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

/** Every row of the list: raw line and Fundstelle do not overlap, the Fundstelle is complete and inside the list. */
async function expectNoOverlap(list: Locator) {
  const rows = list.getByRole('listitem')
  await expect(rows.first()).toBeVisible()
  const count = await rows.count()
  expect(count).toBeGreaterThan(0)
  const listBox = (await list.boundingBox())!
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i)
    const raw = row.locator('code')
    const source = row.getByText(new RegExp(`^${escapeRegExp(FILE)}:\\d+$`))
    await expect(source).toBeVisible()
    const rawRight = await raw.evaluate(visibleRight)
    const sourceBox = (await source.boundingBox())!
    expect(rawRight, `row ${i}: raw line runs under the Fundstelle`).toBeLessThanOrEqual(sourceBox.x)
    expect(sourceBox.x + sourceBox.width, `row ${i}: Fundstelle outside the list`).toBeLessThanOrEqual(
      listBox.x + listBox.width + 0.5,
    )
    const clipped = await source.evaluate((el) => el.scrollWidth > el.clientWidth)
    expect(clipped, `row ${i}: Fundstelle clipped`).toBe(false)
    // Tabs and fixed-width alignment are kept.
    await expect(raw).toHaveCSS('white-space', 'pre')
    // The full raw line stays reachable (tooltip).
    const text = (await raw.textContent()) ?? ''
    await expect(row).toHaveAttribute('title', new RegExp(escapeRegExp(text.trimEnd())))
  }
}

test('schema, PCR, missing-object and „Aufgerufen aus“ rows keep raw line and Fundstelle apart', async ({ page }) => {
  await load(page)

  // Schema
  await expandGroup(page, 'Hauptschemen')
  await groupItem(page, /ZT60/).first().click()
  await expect(details(page).getByRole('heading', { name: 'ZT60' })).toBeVisible()
  await expectNoOverlap(details(page).getByRole('list', { name: 'Zeilen' }))
  // The deactivated hint survives next to the full line.
  const deactivated = details(page).getByRole('listitem').filter({ hasText: 'Deaktivierter Aufruf' })
  await expect(deactivated).toHaveAttribute('title', /deaktiviert/)
  await expect(deactivated).toHaveAttribute('title', /ZT60 003 PIT {3}ZP68/)
  // A highlighted (selected) line keeps raw line and Fundstelle apart, too.
  await diagram(page).getByRole('group', { name: /^001 COM/ }).first().click()
  await expect(details(page).locator('[aria-current="true"]')).toContainText('ZT60 001 COM')
  await expectNoOverlap(details(page).getByRole('list', { name: 'Zeilen' }))

  // PCR
  await expandGroup(page, 'PCRs')
  await groupItem(page, /ZP60/).first().click()
  await expect(details(page).getByRole('heading', { name: 'ZP60' })).toBeVisible()
  await expectNoOverlap(details(page).getByRole('list', { name: 'Zeilen' }))

  // „Aufgerufen aus“: PCR node called by the diagram root ZP60.
  await expect(diagram(page)).toBeVisible()
  await diagram(page).getByRole('group', { name: /^ZP61/ }).first().click()
  await expect(details(page).getByRole('heading', { name: 'ZP61' })).toBeVisible()
  await expectNoOverlap(details(page).getByRole('list', { name: 'Aufgerufen aus ZP60' }))

  // Missing object: callers from schema lines (one deactivated, with tag) and from a PCR line.
  await expandGroup(page, 'Fehlend')
  for (const name of [/ZP68/, /ZP69/]) {
    await groupItem(page, name).first().click()
    await expect(details(page).getByText('Fehlt im Stand')).toBeVisible()
    await expectNoOverlap(details(page).getByRole('list', { name: 'Aufrufer' }))
  }
})
