/**
 * Überlagerungserkennung von `accept:real:ui` (#112) bei umbrochenem Text, auf einer synthetischen
 * Seite: Verglichen wird Zeilenrechteck gegen Zeilenrechteck. Umbrochener Inline-Text, dessen Zeilen
 * sich nicht berühren, ist keine Überlagerung (bisher über 1.200 Fehlalarme in der HTML-Dokumentation
 * bei 375 px); ein Text über einer einzelnen Zeile eines umbrochenen Elements ist eine.
 */
import { expect, test, type Page } from '@playwright/test'
import { findLayoutProblems, type LayoutProblem } from '../../scripts/accept-real-ui/layout.ts'

const FIRST = 'Erster Satz, der so lang ist, dass er über mehrere Zeilen umbricht und mitten in der Zeile endet'
const SECOND = 'kurz'
const THIRD = 'Dritter Satz, der in derselben Zeile beginnt und wieder über mehrere Zeilen umbricht'
const LAID_OVER = 'Darübergelegt'

/**
 * A paragraph of a short inline text between two wrapped ones: it sits on the last line of the first,
 * inside its enclosing box, but touches none of the lines around it.
 */
async function wrappedPage(page: Page) {
  await page.setViewportSize({ width: 375, height: 600 })
  await page.setContent(`
    <body style="margin: 0; font: 16px/20px sans-serif">
      <p id="text" style="width: 200px; margin: 20px"><span id="first">${FIRST}</span> <b id="second">${SECOND}</b> <span id="third">${THIRD}</span></p>
    </body>`)
}

/** Lays a copy of `text` (absolutely positioned) onto line `line` of `#first`, or onto all of it. */
const layOver = (page: Page, text: string, line: number | 'all') =>
  page.evaluate(
    ({ text, line }) => {
      const first = document.getElementById('first')!
      const rects = [...first.getClientRects()]
      const over = document.createElement('span')
      over.textContent = text
      over.style.position = 'absolute'
      if (line === 'all') {
        // Exactly the same text in the same box: every line lies on a line of `#first`.
        over.style.width = '200px'
        over.style.left = '20px'
        over.style.top = `${rects[0].top}px`
      } else {
        over.style.left = `${rects[line].left}px`
        over.style.top = `${rects[line].top}px`
      }
      document.body.appendChild(over)
      return rects.length
    },
    { text, line },
  )

const overlapsBetween = (problems: LayoutProblem[], a: string, b: string) =>
  problems.filter(
    (p) =>
      p.kind === 'overlap' &&
      ((p.element.text.startsWith(a) && p.other.text.startsWith(b)) || (p.element.text.startsWith(b) && p.other.text.startsWith(a))),
  )

test('umbrochener Inline-Text neben einem anderen ist keine Überlagerung, ein Text über einer seiner Zeilen schon', async ({ page }) => {
  await wrappedPage(page)
  // Precondition: the outer texts wrap and the enclosing box of the first covers the short one (else the test checks nothing).
  const layout = await page.evaluate(() => {
    const el = (id: string) => document.getElementById(id)!
    const inside = (outer: DOMRect, inner: DOMRect) =>
      inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom
    const short = el('second').getBoundingClientRect()
    return {
      lines: ['first', 'second', 'third'].map((id) => el(id).getClientRects().length),
      covered: inside(el('first').getBoundingClientRect(), short),
    }
  })
  expect(layout.lines[0]).toBeGreaterThanOrEqual(3)
  expect(layout.lines[1]).toBe(1)
  expect(layout.lines[2]).toBeGreaterThanOrEqual(2)
  expect(layout.covered).toBe(true)

  expect(await findLayoutProblems(page.locator('body'))).toEqual([])

  // Gegenprobe: a text laid over the middle line of the wrapped element only.
  await layOver(page, LAID_OVER, 1)
  const laidOver = overlapsBetween(await findLayoutProblems(page.locator('body')), FIRST.slice(0, 20), LAID_OVER)
  expect(laidOver).toHaveLength(1)
})

test('je Elementpaar höchstens eine Meldung, mit der größten Überschneidungsbreite', async ({ page }) => {
  await wrappedPage(page)
  // The same text on top of `#first`: every line overlaps, the widest one by (almost) 200 px.
  await layOver(page, FIRST, 'all')
  const problems = await findLayoutProblems(page.locator('body'))
  const pair = problems.filter((p) => p.kind === 'overlap' && FIRST.startsWith(p.element.text) && FIRST.startsWith(p.other.text))
  expect(pair).toHaveLength(1)
  const widest = await page.evaluate(() => Math.max(...[...document.getElementById('first')!.getClientRects()].map((r) => r.width)))
  expect(pair[0].kind === 'overlap' && pair[0].overlapPx).toBe(Math.round(widest))
})
