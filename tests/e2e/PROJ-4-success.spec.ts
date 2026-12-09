/**
 * PROJ-4 as a whole: Erfolgskriterium 2 of the PRD as one test, plus the cross-cutting check over the new views
 * (Verlauf over mixed jumps, meanings as text/symbol/badge, light and dark, narrow window, no console errors).
 */
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { findLayoutProblems } from '../../scripts/accept-real-ui/layout.ts'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

/** Loads the fixture and collects console errors and uncaught exceptions of the page. */
async function load(page: Page, width = 1600) {
  const errors: string[] = []
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  page.on('pageerror', (error) => errors.push(error.message))
  await page.setViewportSize({ width, height: width < 768 ? 812 : 1000 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('xref-search.fixed.txt'))
  await expect(overview(page)).toBeVisible()
  return errors
}

const searchBox = (page: Page) => page.getByRole('banner').getByRole('combobox', { name: 'Suche' })
const results = (page: Page) => page.getByRole('listbox', { name: 'Suchtreffer' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, name: string | RegExp) => diagram(page).getByRole('group', { name })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const pcrView = (page: Page) => details(page).getByRole('tree', { name: 'PCR-Ansicht' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const back = (page: Page) => details(page).getByRole('button', { name: 'Zurück' })
const section = (page: Page, name: string) => details(page).getByRole('list', { name, exact: true })
const sites = (page: Page) => section(page, 'Aufgerufen aus').getByRole('listitem')
const markedFall = (page: Page) => pcrView(page).getByRole('treeitem', { selected: true })
const ref = (page: Page, name: string) => pcrView(page).getByRole('button', { name, exact: true })
const hitRow = (list: Locator, line: number) =>
  list.getByRole('button', { name: new RegExp(`xref-search\\.fixed\\.txt:${line}$`) })

async function pick(page: Page, groupLabel: string, name: string) {
  const group = overview(page).getByRole('treeitem', { name: new RegExp(`^${groupLabel} \\(\\d+\\)$`) })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText(groupLabel, { exact: true }).click()
  await group.getByRole('treeitem', { name: new RegExp(`(^|\\s)${name}(\\s|$)`) }).first().click()
  await expect(heading(page)).toHaveText(name)
}

/** Strg+K, the text, Enter: chooses the first hit. */
async function search(page: Page, text: string) {
  await page.keyboard.press('Control+k')
  await searchBox(page).fill(text)
  await expect(results(page).getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Enter')
}

/** Computed colour (`property`) of `locator` equals the given design-system colour variable. */
async function hasColour(locator: Locator, variable: string, property: 'color' | 'borderColor' = 'color') {
  return locator.evaluate(
    (el, [v, p]) => {
      const probe = document.createElement('span')
      probe.style.color = `var(${v})`
      document.body.append(probe)
      const expected = getComputedStyle(probe).color
      probe.remove()
      return getComputedStyle(el)[p as 'color'] === expected
    },
    [variable, property],
  )
}

test('Erfolgskriterium: from „Wo wird /101 verarbeitet?“ via Fundstelle and „Aufgerufen aus“ to the line in the schema', async ({
  page,
}) => {
  const errors = await load(page)

  // Strg+K → /101 → Enter.
  await page.keyboard.press('Control+k')
  await expect(searchBox(page)).toBeFocused()
  await page.keyboard.type('/101')
  await expect(results(page).getByRole('option', { name: 'LA /101' })).toBeVisible()
  await page.keyboard.press('Enter')

  // Lohnarten-Detail with „Verarbeitet“ and „Erzeugt“.
  await expect(heading(page)).toHaveText('/101')
  await expect(details(page).getByRole('heading', { name: 'Verarbeitet', exact: true })).toBeVisible()
  await expect(details(page).getByRole('heading', { name: 'Erzeugt', exact: true })).toBeVisible()

  // Fundstelle → PCR with the Fall marked.
  await hitRow(section(page, 'Verarbeitet'), 30).click()
  await expect(heading(page)).toHaveText('ZXP3')
  await expect(markedFall(page)).toContainText('PCY ZXP4')
  await expect(markedFall(page)).toBeInViewport()

  // „Aufgerufen aus“ → calling PCR line → calling PCR.
  await sites(page).first().getByRole('button', { name: /ZXP2\*\/106\s+PADDWT \*\s+PCY ZXP3/ }).click()
  await expect(heading(page)).toHaveText('ZXP2')
  await expect(markedFall(page)).toContainText('PCY ZXP3')

  // „Aufgerufen aus“ → Schemazeile → schema as Diagrammwurzel with the line marked.
  await sites(page).first().getByRole('button', { name: /ZX10 003 PIT\s+ZXP2/ }).click()
  await expect(heading(page)).toHaveText('ZX10')
  await expect(node(page, /^ZX10\b/)).toBeVisible()
  await expect(node(page, /^003 PIT\s+ZXP2[\s\S]*markiert/)).toBeVisible()
  await expect(node(page, /markiert/)).toHaveCount(1)
  await expect(details(page).getByRole('list', { name: 'Zeilen' }).locator('[aria-current="true"]')).toContainText(
    /003 PIT\s+ZXP2/,
  )
  // Like „Als Diagramm öffnen“: the overview opens the group and marks the schema.
  await expect(overview(page).getByRole('treeitem', { selected: true })).toHaveAccessibleName(/(^|\s)ZX10(\s|$)/)
  await expect(back(page)).toHaveCount(0)

  expect(errors).toEqual([])
})

test('the Legende explains the mark „markiert“ of a Schemazeile', async ({ page }) => {
  await load(page)
  await diagram(page).getByRole('button', { name: 'Legende' }).click()
  const legend = diagram(page).getByRole('list', { name: 'Legende' })
  await expect(legend.getByRole('listitem').filter({ hasText: 'markiert' })).toBeVisible()
  await expect(legend.getByRole('listitem').filter({ hasText: 'markiert' })).toContainText('Aufgerufen aus')
})

test('„Zurück“ over Lohnart, Operation and PCR mixed; a Schemazeile clears the Verlauf', async ({ page }) => {
  const errors = await load(page)
  await pick(page, 'PCRs', 'ZXP1')

  await ref(page, 'ADDWT').first().click()
  await expect(heading(page)).toHaveText('ADDWT')
  await hitRow(section(page, 'PCR-Zeilen'), 30).click()
  await expect(heading(page)).toHaveText('ZXP3')
  await ref(page, '/101').first().click()
  await expect(heading(page)).toHaveText('/101')
  await section(page, 'Erzeugt').getByRole('button', { name: 'ZXP4', exact: true }).click()
  await expect(heading(page)).toHaveText('ZXP4')

  await back(page).click()
  await expect(heading(page)).toHaveText('/101')
  await back(page).click()
  await expect(heading(page)).toHaveText('ZXP3')
  await back(page).click()
  await expect(heading(page)).toHaveText('ADDWT')

  // Jump again, then a calling Schemazeile from outside: Verlauf empty.
  await hitRow(section(page, 'PCR-Zeilen'), 30).click()
  await expect(back(page)).toBeVisible()
  await sites(page).first().getByRole('button').click()
  await expect(heading(page)).toHaveText('ZXP2')
  await sites(page).first().getByRole('button', { name: /ZX10 003 PIT\s+ZXP2/ }).click()
  await expect(heading(page)).toHaveText('ZX10')
  await expect(back(page)).toHaveCount(0)

  // A Lohnart from the search clears it too.
  await pick(page, 'PCRs', 'ZXP1')
  await ref(page, 'ADDWT').first().click()
  await expect(back(page)).toBeVisible()
  await search(page, '/102')
  await expect(heading(page)).toHaveText('/102')
  await expect(back(page)).toHaveCount(0)

  expect(errors).toEqual([])
})

test('meanings show as text, symbol or badge; LA/OP badges and colours from the design system, light and dark', async ({
  page,
}) => {
  const errors = await load(page)
  await search(page, '/101')
  await expect(heading(page)).toHaveText('/101')

  // Badge LA (text, not only colour) and Zusätze as text.
  const badge = details(page).getByTitle('Lohnart', { exact: true }).first()
  await expect(badge).toHaveText('LA')
  await expect(section(page, 'Verarbeitet')).toContainText('nur über deaktivierte Aufrufe')
  await expect(section(page, 'Verarbeitet')).toContainText('nicht aufgerufen')

  for (const theme of ['light', 'dark'] as const) {
    if (theme === 'dark') await page.evaluate(() => document.documentElement.classList.add('dark'))
    // Badges fade between the themes (transition), so wait for the final colour.
    await expect.poll(() => hasColour(badge, '--el-wagetype')).toBe(true)
    await expect.poll(() => hasColour(badge, '--el-wagetype', 'borderColor')).toBe(true)
  }

  await search(page, 'addwt')
  await expect(heading(page)).toHaveText('ADDWT')
  const op = details(page).getByTitle('Operation', { exact: true }).first()
  await expect(op).toHaveText('OP')
  await expect.poll(() => hasColour(op, '--el-operation')).toBe(true)
  await page.evaluate(() => document.documentElement.classList.remove('dark'))
  await expect.poll(() => hasColour(op, '--el-operation')).toBe(true)

  // Fehlt, deaktiviert, markiert (call sites) as text.
  await page.keyboard.press('Control+k')
  await searchBox(page).fill('zxpf')
  await expect(results(page).getByRole('option', { name: /ZXPF/ })).toContainText('fehlt')
  await page.keyboard.press('Escape')
  await pick(page, 'Schemen', 'ZX30')
  await expect(sites(page).first()).toContainText('deaktiviert')
  await pick(page, 'PCRs', 'ZXP3')
  await node(page, /^ZXP4/).first().click()
  await expect(sites(page).first()).toContainText('im Diagramm')

  expect(errors).toEqual([])
})

test('in a narrow window (375 px) the new views have no overflow or overlap', async ({ page }) => {
  const errors = await load(page, 375)
  await page.getByRole('banner').getByRole('button', { name: 'Suche öffnen' }).click()
  await page.keyboard.type('/1')
  await expect(results(page)).toBeVisible()
  // The hit list lies over the page on purpose; checked on its own.
  expect(await findLayoutProblems(results(page))).toEqual([])
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  for (const query of ['/101', 'addwt']) {
    await page.getByRole('banner').getByRole('button', { name: 'Suche öffnen' }).click()
    await searchBox(page).fill(query)
    await page.keyboard.press('Enter')
    await expect(heading(page)).toHaveText(query.toUpperCase())
    expect(await findLayoutProblems(details(page))).toEqual([])
  }

  await pick(page, 'PCRs', 'ZXP4')
  await expect(sites(page)).toHaveCount(1)
  expect(await findLayoutProblems(details(page))).toEqual([])

  expect(errors).toEqual([])
})
