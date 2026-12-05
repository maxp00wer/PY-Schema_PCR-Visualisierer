import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('pcr-tree.fixed.txt'))
  await expect(page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })).toBeVisible()
}

const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const pcrView = (page: Page) => details(page).getByRole('tree', { name: 'PCR-Ansicht' })

async function showPcr(page: Page, name: string) {
  const group = overview(page).getByRole('treeitem', { name: /^PCRs/ })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText('PCRs').click()
  await overview(page).getByRole('treeitem', { name: new RegExp(name) }).click()
  await expect(details(page).getByRole('heading', { name })).toBeVisible()
}

const item = (parent: Locator, name: RegExp) => parent.getByRole('treeitem', { name }).first()

/** The operation blocks of a case: the first list in its entry (its Unterfälle form a group). */
const operations = (caseItem: Locator) => caseItem.getByRole('list').first().getByRole('listitem')

test('◆ marks only the Entscheidungsoperation of cases with Unterfällen', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB05')
  const view = pcrView(page)

  // Cases with Unterfällen in ZB05: VWTCL 71, AMT ?0 (last of five operations), PPPAR E, PPPAR A.
  await expect(view.getByText('◆')).toHaveCount(4)
  const one = item(view, /^= 1 /)
  await expect(operations(one)).toHaveText(['ADDWT *', 'ELIMI *', 'RESET RA', 'AMT *TSSOLL', '◆AMT ?0'])
  await expect(operations(one).nth(4).getByText('◆')).toHaveAttribute('title', 'Entscheidungsoperation')
  await expect(operations(item(view, /^◆VWTCL 71/))).toHaveText(['◆VWTCL 71'])
  // Leaf cases carry no ◆.
  await expect(operations(item(view, /^= A /))).toHaveText(['AMT /TSDIVI', 'ADDWT /266'])
})

/** Computed text colour of `locator` equals the given design-system colour variable. */
async function hasColour(locator: Locator, variable: string) {
  return locator.evaluate((el, v) => {
    const probe = document.createElement('span')
    probe.style.color = `var(${v})`
    document.body.append(probe)
    const expected = getComputedStyle(probe).color
    probe.remove()
    return getComputedStyle(el).color === expected
  }, variable)
}

test('the generated wage type of a writing operation is highlighted, other operands stay normal', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB05')
  const leaf = operations(item(pcrView(page), /^= A /))
  const generated = leaf.nth(1).getByText('/266', { exact: true })
  expect(await hasColour(generated, '--el-wagetype')).toBe(true)
  // Not writing: AMT /TSDIVI keeps the normal operand colour.
  expect(await hasColour(leaf.nth(0).getByText('/TSDIVI', { exact: true }), '--el-wagetype')).toBe(false)
  // `*` is the current wage type, not a generated one.
  const one = operations(item(pcrView(page), /^= 1 /))
  expect(await hasColour(one.nth(0).getByText('*', { exact: true }), '--el-wagetype')).toBe(false)

  // Dark mode: still the wage-type colour of the design system.
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  expect(await hasColour(generated, '--el-wagetype')).toBe(true)
})

test('an unknown operation shows its raw text in the warning colour with „?“ and the tooltip „Unbekannte Operation“', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZB06')
  const blocks = operations(item(pcrView(page), /^= \/108 /))
  await expect(blocks).toHaveText(['?QQQ12', 'GCY ZB06'])
  const unknown = blocks.nth(0).getByTitle('Unbekannte Operation')
  await expect(unknown).toHaveText('?QQQ12')
  expect(await hasColour(unknown, '--warning')).toBe(true)
  // Known operations carry neither „?“ nor the tooltip.
  await expect(operations(item(pcrView(page), /^= \*\*\* /)).getByTitle('Unbekannte Operation')).toHaveCount(0)
})

test('PCY/GCY show the called PCR as its own reference in the PCR colour, a missing PCR with warning colour and symbol', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZB02')
  const blocks = operations(item(pcrView(page), /PCY ZB03/))
  await expect(blocks).toHaveText(['ADDWT *', 'PCY ZB03'])
  const ref = blocks.nth(1).getByRole('button', { name: 'ZB03' })
  await expect(ref).toBeVisible()
  expect(await hasColour(ref, '--el-pcr')).toBe(true)
  // Reachable by keyboard.
  await ref.focus()
  await expect(ref).toBeFocused()

  // GCY: self call, also a reference.
  await showPcr(page, 'ZB06')
  await expect(pcrView(page).getByRole('button', { name: 'ZB06' })).toBeVisible()

  // Missing PCR ZB99: warning colour, warning symbol and a text alternative.
  await showPcr(page, 'ZB04')
  const missing = pcrView(page).getByRole('button', { name: /^ZB99/ })
  await expect(missing).toHaveAccessibleName('ZB99 (fehlt)')
  await expect(missing).toHaveAttribute('title', 'Fehlende PCR')
  await expect(missing.locator('svg')).toHaveCount(1)
  expect(await hasColour(missing, '--warning')).toBe(true)

  await page.evaluate(() => document.documentElement.classList.add('dark'))
  expect(await hasColour(missing, '--warning')).toBe(true)
  await showPcr(page, 'ZB02')
  expect(await hasColour(pcrView(page).getByRole('button', { name: 'ZB03' }), '--el-pcr')).toBe(true)
})
