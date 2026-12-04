import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page, height = 1400) {
  await page.setViewportSize({ width: 1600, height })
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

const item = (parent: Locator, name: RegExp, level?: number) =>
  parent.getByRole('treeitem', { name, ...(level === undefined ? {} : { level }) }).first()

/** The arrow of an entry (the first one inside it: its own row comes before its children). */
const collapseArrow = (entry: Locator) => entry.getByTitle('Zuklappen').first()
const expandArrow = (entry: Locator) => entry.getByTitle('Aufklappen').first()

async function press(page: Page, key: string, times = 1) {
  for (let i = 0; i < times; i++) await page.keyboard.press(key)
}

/** Tabs from the Umschalter into the PCR-Ansicht: the tab stop of the tree gets the focus. */
async function tabIntoView(page: Page) {
  await details(page).getByRole('button', { name: 'Rohzeilen' }).focus()
  await page.keyboard.press('Tab')
}

test('cases with Unterfälle collapse and expand by mouse; a collapsed case keeps its Ergebnis and operations', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZB05')
  const view = pcrView(page)
  await expect(view.getByRole('treeitem')).toHaveCount(9)
  // Only entries with something below them can be expanded.
  await expect(item(view, /^◆VWTCL 71/, 1)).toHaveAttribute('aria-expanded', 'true')
  await expect(item(view, /^= 2/, 2)).not.toHaveAttribute('aria-expanded')
  await expect(item(view, /^= 2/, 2).getByTitle(/klappen/)).toHaveCount(0)

  const one = item(view, /^= 1 /, 2)
  await collapseArrow(one).click()
  await expect(one).toHaveAttribute('aria-expanded', 'false')
  await expect(view.getByRole('treeitem', { level: 3 })).toHaveCount(0)
  await expect(one.getByRole('listitem')).toHaveText(['ADDWT *', 'ELIMI *', 'RESET RA', 'AMT *TSSOLL', '◆AMT ?0'])
  await expect(item(view, /^= 2/, 2)).toBeVisible()

  await expandArrow(one).click()
  await expect(one).toHaveAttribute('aria-expanded', 'true')
  await expect(view.getByRole('treeitem')).toHaveCount(9)

  await collapseArrow(item(view, /^◆VWTCL 71/, 1)).click()
  await expect(view.getByRole('treeitem')).toHaveCount(1)
  await expect(item(view, /^◆VWTCL 71/, 1)).toContainText('VWTCL')
})

test('ESG and wage-type headers collapse by mouse; every newly shown PCR starts fully expanded', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB01')
  const view = pcrView(page)
  const total = await view.getByRole('treeitem').count()

  const esg1 = item(view, /^ESG 1/, 1)
  const la1000 = item(esg1, /^LA 1000/, 2)
  await collapseArrow(la1000).click()
  await expect(la1000).toHaveAttribute('aria-expanded', 'false')
  await expect(la1000.getByRole('treeitem')).toHaveCount(0)
  await expect(item(esg1, /^LA \/101/, 2).getByRole('treeitem')).toHaveCount(1)

  await collapseArrow(esg1).click()
  await expect(esg1).toHaveAttribute('aria-expanded', 'false')
  await expect(esg1.getByRole('treeitem')).toHaveCount(0)
  await expect(item(view, /^ESG 2/, 1).getByRole('treeitem')).toHaveCount(1)

  // Another PCR and back: nothing is kept.
  await showPcr(page, 'ZB05')
  await collapseArrow(item(pcrView(page), /^◆VWTCL 71/, 1)).click()
  await showPcr(page, 'ZB01')
  await expect(pcrView(page).getByRole('treeitem')).toHaveCount(total)
  await showPcr(page, 'ZB05')
  await expect(pcrView(page).getByRole('treeitem')).toHaveCount(9)
})

test('Tab leads into the PCR-Ansicht; the focused entry shows a focus ring in the primary colour', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB05')
  await tabIntoView(page)
  const first = item(pcrView(page), /^◆VWTCL 71/, 1)
  await expect(first).toBeFocused()
  // One tab stop for the whole tree.
  await expect(pcrView(page).locator('[role="treeitem"][tabindex="0"]')).toHaveCount(1)

  const ring = await first.evaluate((el) => {
    const row = document.getElementById(el.getAttribute('aria-labelledby') ?? '')
    return row ? getComputedStyle(row).boxShadow : ''
  })
  const primary = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.color = 'var(--primary)'
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  })
  expect(ring).toContain(primary)
})

test('↑/↓ walk the visible entries; → expands or enters, ← collapses or returns to the parent', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB05')
  const view = pcrView(page)
  await tabIntoView(page)

  await press(page, 'ArrowDown')
  const one = item(view, /^= 1 /, 2)
  await expect(one).toBeFocused()
  await press(page, 'ArrowDown')
  await expect(item(view, /^= = /, 3)).toBeFocused()
  await press(page, 'ArrowUp')
  await expect(one).toBeFocused()

  // ← collapses, ↓ then skips the hidden Unterfälle.
  await press(page, 'ArrowLeft')
  await expect(one).toHaveAttribute('aria-expanded', 'false')
  await expect(one).toBeFocused()
  await press(page, 'ArrowDown')
  await expect(item(view, /^= 2/, 2)).toBeFocused()
  await press(page, 'ArrowUp')

  // → expands, then moves to the first child.
  await press(page, 'ArrowRight')
  await expect(one).toHaveAttribute('aria-expanded', 'true')
  await expect(one).toBeFocused()
  await press(page, 'ArrowRight')
  await expect(item(view, /^= = /, 3)).toBeFocused()

  // → on a leaf does nothing; ← on a leaf returns to the parent.
  await press(page, 'ArrowRight')
  await expect(item(view, /^= = /, 3)).toBeFocused()
  await press(page, 'ArrowLeft')
  await expect(one).toBeFocused()
  await press(page, 'ArrowLeft', 2)
  const root = item(view, /^◆VWTCL 71/, 1)
  await expect(root).toBeFocused()
  await press(page, 'ArrowLeft')
  await expect(root).toHaveAttribute('aria-expanded', 'false')
  await expect(view.getByRole('treeitem')).toHaveCount(1)
  // At the end ↓ stays.
  await press(page, 'ArrowDown')
  await expect(root).toBeFocused()
})

test('collapsing an ancestor by mouse keeps the tab stop on a visible entry', async ({ page }) => {
  await load(page)
  await showPcr(page, 'ZB05')
  const view = pcrView(page)
  await tabIntoView(page)
  await press(page, 'ArrowDown', 3)
  await collapseArrow(item(view, /^◆VWTCL 71/, 1)).click()
  await expect(view.locator('[role="treeitem"][tabindex="0"]')).toHaveCount(1)
  await tabIntoView(page)
  await expect(item(view, /^◆VWTCL 71/, 1)).toBeFocused()
})

test('the focused entry is scrolled into view', async ({ page }) => {
  await load(page, 500)
  await showPcr(page, 'ZB01')
  const view = pcrView(page)
  await tabIntoView(page)
  const count = await view.getByRole('treeitem').count()
  await press(page, 'ArrowDown', count - 1)
  const last = view.getByRole('treeitem').last()
  await expect(last).toBeFocused()
  await expect(last.locator(':scope > [id]')).toBeInViewport()
})

test('controls inside an entry keep their own keys: arrows do not move away from them, Enter triggers them', async ({
  page,
}) => {
  await load(page)
  await showPcr(page, 'ZB05')
  const one = item(pcrView(page), /^= 1 /, 2)
  // Stand-in for a PCR-Verweis inside the row of a Fall.
  await one.evaluate((el) => {
    const button = document.createElement('button')
    button.textContent = 'Verweis'
    button.addEventListener('click', () => button.setAttribute('data-clicked', 'true'))
    el.querySelector(':scope > [data-row]')?.append(button)
  })
  const button = one.getByRole('button', { name: 'Verweis' })
  await button.focus()
  await press(page, 'ArrowDown')
  await press(page, 'ArrowLeft')
  await expect(button).toBeFocused()
  await expect(one).toHaveAttribute('aria-expanded', 'true')
  await press(page, 'Enter')
  await expect(button).toHaveAttribute('data-clicked', 'true')
})
