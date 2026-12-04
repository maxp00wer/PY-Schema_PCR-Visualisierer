/** Gegenproben der Überlagerungserkennung (#38, #41): legt einen Text genau auf ein Element. */
import type { Locator } from '@playwright/test'

/** The text that `layTextOver` lays down. */
export const LAID_OVER = 'Darübergelegt'

/**
 * Lays a `<span>` with `LAID_OVER` onto the top left corner of `target`. It goes into `into` (a
 * positioned element, e.g. a node of the canvas or a panel; scaling like the zoom of the canvas is
 * undone), else into the page (`body`).
 */
export async function layTextOver(target: Locator, into?: Locator) {
  const host = into ? await into.elementHandle() : null
  await target.evaluate(
    (el, { host, text }) => {
      const r = el.getBoundingClientRect()
      const over = document.createElement('span')
      over.textContent = text
      over.style.position = 'absolute'
      if (host) {
        const h = host.getBoundingClientRect()
        const scale = h.width / (host as HTMLElement).offsetWidth
        over.style.left = `${(r.left - h.left) / scale}px`
        over.style.top = `${(r.top - h.top) / scale}px`
        host.appendChild(over)
      } else {
        over.style.left = `${r.left + window.scrollX}px`
        over.style.top = `${r.top + window.scrollY}px`
        document.body.appendChild(over)
      }
    },
    { host, text: LAID_OVER },
  )
}
