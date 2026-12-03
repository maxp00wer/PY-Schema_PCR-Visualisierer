import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page, height = 1400) {
  await page.setViewportSize({ width: 1600, height })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('diagram.fixed.txt'))
  await expect(diagram(page)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const viewportTransform = (page: Page) => diagram(page).locator('.react-flow__viewport').getAttribute('style')

/** Presses `key` `times` times. */
async function press(page: Page, key: string, times = 1) {
  for (let i = 0; i < times; i++) await page.keyboard.press(key)
}

/** Tabs from the overview into the diagram: the first node gets the focus. */
async function tabIntoDiagram(page: Page) {
  await tree(page).locator('[tabindex="0"]').focus()
  await expect
    .poll(async () => {
      await page.keyboard.press('Tab')
      return node(page, /^ZD00/).evaluate((el) => el === document.activeElement)
    })
    .toBe(true)
}

test('Tab leads into the diagram; the focused node shows a focus ring in the primary colour', async ({ page }) => {
  await load(page)
  await tabIntoDiagram(page)

  const root = node(page, /^ZD00/)
  await expect(root).toBeFocused()
  const ring = await root.evaluate((el) => getComputedStyle(el).boxShadow)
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

test('↑/↓ walk the visible nodes in flow order, into both paths of a Gabelung and into expanded groups', async ({ page }) => {
  await load(page)
  await tabIntoDiagram(page)

  await press(page, 'ArrowDown')
  await expect(node(page, /^001 COM/)).toBeFocused()
  await press(page, 'ArrowDown', 3)
  await expect(node(page, /^011 IF/)).toBeFocused()
  await press(page, 'ArrowDown')
  await expect(node(page, /^012 PIT/)).toBeFocused()
  await press(page, 'ArrowDown')
  await expect(node(page, /^014 COPY/)).toBeFocused()
  await press(page, 'ArrowUp', 2)
  await expect(node(page, /^011 IF/)).toBeFocused()

  // Into an expanded group and out again.
  await press(page, 'ArrowUp', 2)
  await expect(node(page, /^005 COPY/)).toBeFocused()
  await press(page, 'ArrowRight')
  await press(page, 'ArrowDown', 3)
  await expect(node(page, /^003 PIT\s+ZDP5/)).toBeFocused()
  await press(page, 'ArrowDown')
  await expect(node(page, /^007 PRINT/)).toBeFocused()
})

test('→ expands a collapsed call and then moves to its first child; ← moves back and collapses', async ({ page }) => {
  await load(page)
  await tabIntoDiagram(page)
  await press(page, 'ArrowDown', 2)
  const call = node(page, /^005 COPY/)
  await expect(call).toBeFocused()

  await press(page, 'ArrowRight')
  await expect(call.getByRole('button', { name: 'ZD10 zuklappen' })).toHaveAttribute('aria-expanded', 'true')
  await expect(call).toBeFocused()

  await press(page, 'ArrowRight')
  await expect(node(page, /^001 COM\s+Mehrfach/)).toBeFocused()

  await press(page, 'ArrowLeft')
  await expect(call).toBeFocused()
  await press(page, 'ArrowLeft')
  await expect(call.getByRole('button', { name: 'ZD10 aufklappen' })).toHaveAttribute('aria-expanded', 'false')
  await expect(node(page, /^001 COM\s+Mehrfach/)).toHaveCount(0)
  await expect(call).toBeFocused()
})

test('Enter selects the focused node like a click', async ({ page }) => {
  await load(page)
  await tabIntoDiagram(page)
  await press(page, 'ArrowDown', 2)
  await press(page, 'Enter')
  await expect(details(page).getByRole('heading', { name: 'ZD10' })).toBeVisible()

  await press(page, 'ArrowDown')
  await press(page, 'Enter')
  await expect(details(page).locator('[aria-current="true"]')).toContainText('ZD00 007 PRINT')
})

test('the focused node is scrolled into view', async ({ page }) => {
  // A low window: most of the schema lies below the visible part of the diagram.
  await load(page, 500)
  await tabIntoDiagram(page)
  await press(page, 'ArrowDown', 20)

  const focused = diagram(page).locator(':focus')
  await expect(focused).toHaveCount(1)
  const area = (await diagram(page).boundingBox())!
  const box = (await focused.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(area.y)
  expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height)

  // And back up again.
  await press(page, 'ArrowUp', 20)
  await expect(node(page, /^ZD00/)).toBeFocused()
  await expect(node(page, /^ZD00/)).toBeInViewport({ ratio: 1 })
})

test('„eine Ebene tiefer aufklappen“ and „alles darunter zuklappen“ are buttons reachable by keyboard', async ({ page }) => {
  await load(page)
  const call = node(page, /^020 ZKUN/)
  await call.getByRole('button', { name: 'ZDPA, ZDPB aufklappen' }).focus()
  await press(page, 'Enter')
  await expect(node(page, /^ZDPB/)).toBeVisible()
  await expect(node(page, /^ZDP7/)).toHaveCount(0)

  await press(page, 'Tab')
  const level = call.getByRole('button', { name: 'Eine Ebene tiefer aufklappen' })
  await expect(level).toBeFocused()
  await press(page, 'Enter')
  // ZDPB is open now, ZDP7 below it stays collapsed.
  await expect(node(page, /^ZDP7/).getByRole('button', { name: 'ZDP7 aufklappen' })).toBeVisible()

  await node(page, /^ZDP7/).getByRole('button', { name: 'ZDP7 aufklappen' }).click()
  await expect(node(page, /^ZDP8/)).toBeVisible()

  await level.focus()
  await press(page, 'Tab')
  await expect(call.getByRole('button', { name: 'Alles darunter zuklappen' })).toBeFocused()
  await press(page, 'Enter')
  // The line stays open, everything below it is collapsed.
  await expect(node(page, /^ZDPB/).getByRole('button', { name: 'ZDPB aufklappen' })).toBeVisible()
  await expect(node(page, /^ZDP7/)).toHaveCount(0)
  await expect(node(page, /^ZDP8/)).toHaveCount(0)
})

test('zoom buttons and the Legende work by keyboard', async ({ page }) => {
  await load(page)
  const before = await viewportTransform(page)
  await diagram(page).getByRole('button', { name: 'Zoom +' }).focus()
  await press(page, 'Enter')
  await expect.poll(() => viewportTransform(page)).not.toBe(before)

  await press(page, 'Tab')
  await expect(diagram(page).getByRole('button', { name: 'Zoom −' })).toBeFocused()

  const legend = diagram(page).getByRole('button', { name: 'Legende' })
  await legend.focus()
  await press(page, 'Enter')
  await expect(legend).toHaveAttribute('aria-expanded', 'true')
})
