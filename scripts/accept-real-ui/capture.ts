/**
 * Screenshot of one view for `accept:real:ui` (accept-real-ui.spec.ts), also used by the E2E test
 * tests/e2e/PROJ-34-narrow-capture.spec.ts on synthetic fixtures.
 *
 * Below 768 px the columns are stacked in one scroll container of screen height (`h-screen`, then
 * `overflow-auto`). An element screenshot only draws what lies inside that container's box, so a
 * part taller than it came out cut off after about one screen height, blank below (#78). For the
 * picture the window therefore grows until the part fits, then gets its size back.
 */
import type { Locator, Page } from '@playwright/test'

export interface CaptureOptions {
  /** `true`: the viewport as a person sees it; `false`: the part of the page the view is about. */
  readonly viewport: boolean
}

/** Most rounds of growing the window: content in `vh` (e.g. the diagram's `min-h-[60vh]`) grows with it. */
const MAX_ROUNDS = 10

/**
 * Saves the picture of a view as PNG to `path`: the viewport as a person sees it (`viewport`), or
 * the part of the page the view is about (`target`), completely from top to bottom. Afterwards
 * window size and scroll positions are as an element screenshot leaves them in that window:
 * as before, with the part scrolled into view.
 */
export async function captureView(page: Page, target: Locator, path: string, { viewport }: CaptureOptions): Promise<void> {
  const options = { path, animations: 'disabled' } as const
  if (viewport) {
    await page.screenshot(options)
    return
  }
  const size = page.viewportSize()
  if (!size) throw new Error('captureView: no fixed viewport size')
  const restore = await target.evaluateHandle(saveScroll)
  try {
    for (let round = 0, missing = await target.evaluate(missingHeight); missing > 0; round++) {
      if (round === MAX_ROUNDS) throw new Error(`captureView: part still ${missing} px too tall for the window`)
      const now = page.viewportSize() ?? size
      await page.setViewportSize({ width: now.width, height: now.height + missing })
      missing = await target.evaluate(missingHeight)
    }
    await target.screenshot(options)
  } finally {
    await page.setViewportSize(size)
    await restore.evaluate((back) => back())
    await restore.dispose()
    // As the element screenshot in the original window would have left it.
    await target.scrollIntoViewIfNeeded()
  }
}

/**
 * Runs in the browser: how many px the element is taller than the narrowest ancestor that clips or
 * scrolls vertically (0 if it fits everywhere).
 */
function missingHeight(el: Element): number {
  const height = el.getBoundingClientRect().height
  let missing = 0
  for (let a = el.parentElement; a; a = a.parentElement) {
    if (getComputedStyle(a).overflowY === 'visible') continue
    missing = Math.max(missing, height - a.clientHeight)
  }
  missing = Math.max(missing, height - window.innerHeight)
  return Math.ceil(missing)
}

/**
 * Runs in the browser: notes the scroll positions of the element's ancestors and the window, and
 * returns a function (kept in the page) that puts each back on the element it was read from.
 */
function saveScroll(el: Element): () => void {
  const saved: { readonly node: Element; readonly top: number; readonly left: number }[] = []
  for (let a = el.parentElement; a; a = a.parentElement) saved.push({ node: a, top: a.scrollTop, left: a.scrollLeft })
  const { scrollX, scrollY } = window
  return () => {
    for (const { node, top, left } of saved) {
      node.scrollTop = top
      node.scrollLeft = left
    }
    window.scrollTo(scrollX, scrollY)
  }
}
