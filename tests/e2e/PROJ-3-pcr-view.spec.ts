import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('pcr-tree.fixed.txt'))
  await expect(diagram(page)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const pcrView = (page: Page) => details(page).getByRole('tree', { name: 'PCR-Ansicht' })
const readable = (page: Page) => details(page).getByRole('button', { name: 'Lesbar' })
const rawLines = (page: Page) => details(page).getByRole('button', { name: 'Rohzeilen' })
const rawList = (page: Page) => details(page).getByRole('list', { name: 'Zeilen' })

async function showPcr(page: Page, name: string) {
  const group = overview(page).getByRole('treeitem', { name: /^PCRs/ })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText('PCRs').click()
  await overview(page).getByRole('treeitem', { name: new RegExp(name) }).click()
  await expect(details(page).getByRole('heading', { name })).toBeVisible()
}

/** Names of the items of one level below `parent`, in order. */
const names = async (parent: Locator, level: number) =>
  (await parent.getByRole('treeitem', { level }).evaluateAll((items) =>
    items.map((item) => {
      const id = item.getAttribute('aria-labelledby')
      const label = id ? document.getElementById(id) : null
      return (label?.textContent ?? '').replace(/\s+/g, ' ').trim()
    }),
  )) as string[]

const item = (parent: Locator, name: RegExp, level?: number) =>
  parent.getByRole('treeitem', { name, ...(level === undefined ? {} : { level }) }).first()

/** The operation blocks of a case: the first list in its entry (its Unterfälle form a group). */
const operations = (caseItem: Locator) => caseItem.getByRole('list').first().getByRole('listitem')

test('the PCR-Ansicht appears for a PCR chosen in the overview, via a calling schema line and in the PCR-Aufrufbaum', async ({
  page,
}) => {
  await load(page)

  // Calling schema line in the Ablaufdiagramm.
  await node(page, /^002 PIT/).click()
  await expect(details(page).getByRole('heading', { name: 'ZB01' })).toBeVisible()
  await expect(pcrView(page)).toBeVisible()
  await expect(readable(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(rawList(page)).toHaveCount(0)
  await expect(details(page).getByRole('button', { name: 'Als Diagramm öffnen' })).toBeVisible()

  // Overview.
  await showPcr(page, 'ZB05')
  await expect(pcrView(page)).toBeVisible()

  // PCR-Aufrufbaum: ZB02 calls ZB03; „Aufgerufen aus“ stays in both modes.
  await showPcr(page, 'ZB02')
  await node(page, /^ZB03/).click()
  await expect(details(page).getByRole('heading', { name: 'ZB03' })).toBeVisible()
  const callers = details(page).getByRole('list', { name: 'Aufgerufen aus', exact: true })
  await expect(callers.getByRole('listitem').filter({ hasText: 'im Diagramm' }).first()).toContainText('ZB02')
  await expect(pcrView(page)).toBeVisible()
  await rawLines(page).click()
  await expect(callers).toBeVisible()
  await expect(rawList(page)).toBeVisible()
})

test('„Lesbar | Rohzeilen“ works by keyboard, shows the unchanged raw lines and every new PCR starts readable', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZB06')

  await rawLines(page).focus()
  await page.keyboard.press('Enter')
  await expect(rawLines(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(pcrView(page)).toHaveCount(0)
  const rows = rawList(page).getByRole('listitem')
  await expect(rows).toHaveCount(7)
  await expect(rows.first()).toContainText('ZB06*****         DVWTCL 05')
  await expect(rows.first()).toContainText('pcr-tree.fixed.txt:29')

  await readable(page).focus()
  await page.keyboard.press('Enter')
  await expect(pcrView(page)).toBeVisible()

  await rawLines(page).click()
  await showPcr(page, 'ZB05')
  await expect(readable(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(pcrView(page)).toBeVisible()
})

test('trivial ESG and wage-type levels are hidden with a hint; several ESG and wage types get headers, „****“ last', async ({
  page,
}) => {
  await load(page)

  // ZB05: only ESG * and wage type ****.
  await showPcr(page, 'ZB05')
  await expect(details(page).getByText('gilt für alle ESG')).toBeVisible()
  await expect(details(page).getByText('für alle Lohnarten')).toBeVisible()
  expect(await names(pcrView(page), 1)).toEqual(['◆VWTCL 71'])

  // ZB01: three ESG branches in model order.
  await showPcr(page, 'ZB01')
  await expect(details(page).getByText('gilt für alle ESG')).toHaveCount(0)
  expect(await names(pcrView(page), 1)).toEqual(['ESG * für alle Lohnarten', 'ESG 1', 'ESG 2 für alle Lohnarten'])
  const esg1 = item(pcrView(page), /^ESG 1/, 1)
  expect(await names(esg1, 2)).toEqual(['LA /101', 'LA 1000', 'LA **** alle übrigen'])
  // The wage-type headers carry the LA badge and the wage type in mono.
  await expect(item(esg1, /^LA \/101/, 2).getByText('LA', { exact: true })).toBeVisible()
  // Wage-type level hidden in ESG 2: its case sits right below the ESG header.
  expect(await names(item(pcrView(page), /^ESG 2/, 1), 2)).toEqual(['PCY ZB02'])
})

test('cases show their Ergebnis, „sonst“ comes last, other cases keep print order, down to depth 4', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB05')
  const view = pcrView(page)

  const root = item(view, /^◆VWTCL 71/, 1)
  expect(await names(root, 2)).toEqual(['= 1 ADDWT * ELIMI * RESET RA AMT *TSSOLL ◆AMT ?0', '= 2 keine Operation'])
  const one = item(view, /^= 1 /, 2)
  expect(await names(one, 3)).toEqual(['= = DIVISION DURCH NULL', '* sonst ◆PPPAR E'])
  const otherwise = item(one, /^\* sonst ◆PPPAR E/, 3)
  expect(await names(otherwise, 4)).toEqual(['= E AMT /TSDIVI ADDWT /267', '* sonst ◆PPPAR A'])
  const deepest = item(otherwise, /^\* sonst ◆PPPAR A/, 4)
  expect(await names(deepest, 5)).toEqual(['= A AMT /TSDIVI ADDWT /266', '* sonst ADDWT /265'])

  // Multi-character results.
  await showPcr(page, 'ZB06')
  expect(await names(item(pcrView(page), /^◆VWTCL 05/, 1), 2)).toEqual([
    '= *** ADDWT *',
    '= /108 ?QQQ12 GCY ZB06',
    expect.stringMatching(/^= X\* /),
  ])

  // Fall ohne Elternfall: below its nearest ancestor with its full variable key.
  await showPcr(page, 'ZB07')
  const zb07 = pcrView(page)
  expect(await names(zb07, 1)).toEqual(['LA /401', 'LA **** alle übrigen'])
  expect(await names(item(zb07, /^LA \/401/, 1), 2)).toEqual(['= 1 ADDWT /402'])
  const one7 = item(zb07, /^= 1 ◆AMT \?0/)
  await expect(one7.getByRole('treeitem', { name: /^= 1 = < ADDWT \/301/ })).toBeVisible()
})

test('operations are blocks with name and operand, Folgezeilen form one sequence, comments and „keine Operation“', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZB05')
  const one = item(pcrView(page), /^= 1 /, 2)
  await expect(operations(one)).toHaveText(['ADDWT *', 'ELIMI *', 'RESET RA', 'AMT *TSSOLL', '◆AMT ?0'])
  // Name and operand are separate elements.
  await expect(operations(one).nth(3).getByText('AMT', { exact: true })).toBeVisible()
  await expect(operations(one).nth(3).getByText('*TSSOLL', { exact: true })).toBeVisible()
  // Only a comment: shown, no „keine Operation“.
  const comment = item(pcrView(page), /^= = /, 3)
  await expect(comment.getByText('DIVISION DURCH NULL')).toBeVisible()
  await expect(comment.getByText('keine Operation')).toHaveCount(0)
  await expect(item(pcrView(page), /^= 2/, 2).getByText('keine Operation')).toBeVisible()
  // Raw-only details (line type D) do not appear in the readable view.
  await expect(pcrView(page).getByText('DVWTCL')).toHaveCount(0)

  await showPcr(page, 'ZB06')
  const followUps = item(pcrView(page), /^= X\* /, 2)
  await expect(operations(followUps)).toHaveText([
    'ADDWT *',
    'ELIMI *',
    'RESET RA',
    'ADDWT /101',
    'ADDWT /102',
    'ADDWT /103',
  ])
  await expect(followUps.getByText('Erste Zeile')).toBeVisible()
  await expect(followUps.getByText('Zweite Folgezeile')).toBeVisible()
})

test('the tooltip of a case names export and line number of all its lines', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB06')
  const row = details(page).locator('[title*="pcr-tree.fixed.txt:32"]')
  await expect(row).toHaveCount(1)
  await expect(row).toHaveAttribute('title', /pcr-tree\.fixed\.txt:32\npcr-tree\.fixed\.txt:33\npcr-tree\.fixed\.txt:34\npcr-tree\.fixed\.txt:35/)
  await expect(row).toContainText('= X*')
})

test('the deepest PCR needs no horizontal scrolling in the detail column of about 400 px', async ({ page }) => {
  await load(page)
  for (const name of ['ZB05', 'ZB06', 'ZB01']) {
    await showPcr(page, name)
    const width = await details(page).evaluate((el) => el.getBoundingClientRect().width)
    expect(width).toBeLessThanOrEqual(401)
    const overflow = await details(page).evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow, `${name} scrolls horizontally`).toBeLessThanOrEqual(0)
  }
})
