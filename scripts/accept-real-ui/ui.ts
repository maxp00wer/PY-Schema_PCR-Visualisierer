/** Drives the app like a person does: load a file, choose in the overview or search, expand, switch the theme. */
import { pathToFileURL } from 'node:url'
import { expect, type Page } from '@playwright/test'

export type Theme = 'light' | 'dark'

export const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
export const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
export const main = (page: Page) => page.getByRole('main')
export const diagram = (page: Page) => main(page).getByRole('region', { name: 'Ablaufdiagramm' })
export const diagnosesList = (page: Page) => page.getByRole('region', { name: 'Diagnosenliste' })

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Opens the app in this width and loads the export via „Datei auswählen“. */
export async function loadExport(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: width < 768 ? 812 : 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(path)
  await expect(tree(page)).toBeVisible({ timeout: 60_000 })
}

/**
 * Opens the app in this width, loads the Ausgangsstand via „Datei auswählen“ and the Vergleichsstand via
 * „Vergleichen mit …“ (each one or more exports) and waits for the Änderungsliste.
 */
export async function loadPair(page: Page, base: string[], compare: string[], width: number) {
  await page.setViewportSize({ width, height: width < 768 ? 812 : 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  for (const [button, files] of [
    ['Datei auswählen', base],
    ['Vergleichen mit …', compare],
  ] as const) {
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: button, exact: true }).click()
    await (await chooser).setFiles(files)
  }
  await expect(page.getByRole('region', { name: 'Änderungsliste' })).toBeVisible({ timeout: 60_000 })
}

/** Clicks „Farbmodus wechseln“ until the theme is set (it cycles System → Hell → Dunkel). */
export async function setTheme(page: Page, theme: Theme) {
  const label = theme === 'light' ? '(Hell)' : '(Dunkel)'
  const toggle = page.getByRole('button', { name: /Farbmodus wechseln/ })
  for (let i = 0; i < 3 && !(await toggle.getAttribute('aria-label'))?.includes(label); i++) await toggle.click()
  await expect(toggle).toHaveAttribute('aria-label', new RegExp(escape(label)))
  if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
  // No hover highlight on the toggle in the picture (top left, away from the toasts, which pause on hover).
  await page.mouse.move(0, 0)
}

/** Waits until the import summary toast is gone, as a person would before looking at a view. */
export async function waitForToasts(page: Page) {
  await page.mouse.move(0, 0)
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 15_000 })
}

/** Opens a group of the overview (if closed) and returns it. */
async function openGroup(page: Page, label: string) {
  const group = tree(page).getByRole('treeitem', { name: new RegExp(`^${escape(label)} \\(\\d+\\)$`) })
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.getByText(label, { exact: true }).click()
  await expect(group).toHaveAttribute('aria-expanded', 'true')
  return group
}

/**
 * Chooses an entry in its overview group and returns the Detailspalte. A schema or PCR also
 * becomes Diagrammwurzel.
 */
export async function choose(page: Page, group: 'Exporte' | 'Schemen' | 'PCRs', name: string) {
  const entry = (await openGroup(page, group))
    .getByRole('treeitem')
    .filter({ has: page.getByText(name, { exact: true }) })
    .first()
  await entry.click()
  await expect(entry).toHaveAttribute('aria-selected', 'true')
  await expect(details(page).getByRole('heading', { name })).toBeVisible()
  if (group !== 'Exporte')
    await expect(diagram(page).getByRole('group', { name: new RegExp(`^${escape(name)}`) }).first()).toBeVisible()
  return details(page)
}

/** Gruppe der Suchtrefferliste, as the hit list names it. */
export type SearchGroupLabel = 'Schemen' | 'PCRs' | 'Lohnarten' | 'Operationen'

/**
 * The Gruppe of the hit list a schema or PCR is in, by its `ObjectKind` (spelled out: the e2e
 * tests import this file without the `@/` alias).
 */
export const SEARCH_GROUP_OF: Record<'schema' | 'pcr', SearchGroupLabel> = { schema: 'Schemen', pcr: 'PCRs' }

const searchBox = (page: Page) => page.getByRole('banner').getByRole('combobox', { name: 'Suche' })
const searchResults = (page: Page) => page.getByRole('listbox', { name: 'Suchtreffer' })

/**
 * Accessible name of the hit of exactly this name: the hit list labels a hit „badge name text“.
 * The accessible name has its white space collapsed and trimmed, so the name (raw text for an
 * unknown operation) is matched the same way; regex special characters count literally.
 */
export function hitOptionName(name: string): RegExp {
  const words = name.trim().split(/\s+/).map(escape)
  return new RegExp(`^\\S+ ${words.join(' ')}( |$)`)
}

/**
 * Opens the search as a person does (Strg+K; below 640 px the Lupe „Suche öffnen“), types the
 * text and returns the open hit list.
 */
export async function search(page: Page, text: string) {
  const width = page.viewportSize()?.width ?? 0
  if (width < 640) await page.getByRole('banner').getByRole('button', { name: 'Suche öffnen' }).click()
  else await page.keyboard.press('Control+k')
  await expect(searchBox(page)).toBeFocused()
  // The field keeps the text of the last search; the same text again would not open the list.
  await searchBox(page).fill('')
  await searchBox(page).fill(text)
  await expect(searchResults(page)).toBeVisible()
  return searchResults(page)
}

/** Closes the search as clicking elsewhere does (also the field over the header below 640 px). */
export async function closeSearch(page: Page) {
  await searchBox(page).blur()
  await expect(searchResults(page)).toHaveCount(0)
}

/**
 * Searches the name and chooses its hit in the group (the hit list labels a hit „badge name
 * text“; the exact name ranks first). Returns the Detailspalte, which then shows the object.
 */
export async function chooseHit(page: Page, group: SearchGroupLabel, name: string) {
  const hit = (await search(page, name))
    .getByRole('group', { name: group, exact: true })
    .getByRole('option', { name: hitOptionName(name) })
    .first()
  await hit.click()
  await expect(searchResults(page)).toHaveCount(0)
  await expect(details(page).getByRole('heading', { level: 2 })).toHaveText(name)
  // No hover highlight in the picture where the hit list was.
  await page.mouse.move(0, 0)
  return details(page)
}

/** The Detailspalte shows the PCR in the mode „Lesbar“ (not „Rohzeilen“). */
export async function expectReadable(page: Page) {
  const mode = details(page).getByRole('group', { name: 'Darstellung' })
  await expect(mode.getByRole('button', { name: 'Lesbar' })).toHaveAttribute('aria-pressed', 'true')
}

/** Chooses „Diagnosen“ in the overview: the list replaces the centre. */
export async function showDiagnoses(page: Page) {
  await openGroup(page, 'Diagnosen')
  await expect(diagnosesList(page)).toBeVisible()
}

interface Focused {
  readonly id: string | null
  readonly collapsed: boolean
}

const focused = (page: Page) =>
  page.evaluate((): Focused => {
    const el = document.activeElement
    return {
      id: el?.getAttribute('data-diagram-node') ?? null,
      collapsed: el?.querySelector('button[aria-expanded="false"]') != null,
    }
  })

/** Presses a key in the diagram and returns the node focused afterwards (the same one if focus did not move). */
async function press(page: Page, key: string, from: string | null): Promise<Focused> {
  await page.keyboard.press(key)
  let now = await focused(page)
  for (let i = 0; i < 20 && now.id === from; i++) {
    await page.waitForTimeout(50)
    now = await focused(page)
  }
  return now
}

/**
 * Expands every call of the root's own lines once (one level, nothing below), with the
 * keyboard as a person would: into the diagram, ↓ to the end, then ↑ back and → on every
 * collapsed call. Going upwards, the lines still to come are never shifted by an expansion.
 */
export async function expandFirstLevel(page: Page) {
  await diagram(page).locator('[data-diagram-node][tabindex="0"]').focus()
  const first = await focused(page)
  expect(first.id, 'Fokus im Diagramm').not.toBeNull()

  const order: Focused[] = [first]
  for (let current = first; order.length < 10_000; ) {
    const next = await press(page, 'ArrowDown', current.id)
    if (next.id === current.id || next.id === null) break
    order.push(next)
    current = next
  }

  let expanded = 0
  for (let i = order.length - 1; i >= 0; i--) {
    const node = order[i]
    if (node.collapsed) {
      await page.keyboard.press('ArrowRight')
      expanded++
    }
    if (i > 0) {
      const up = await press(page, 'ArrowUp', node.id)
      expect(up.id, 'Rückweg im Diagramm').toBe(order[i - 1].id)
    }
  }
  // No focus ring on the root node in the picture.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  return expanded
}

export const documentationDialog = (page: Page) => page.getByRole('dialog', { name: 'Dokumentation erstellen' })

/** Chooses the schema in the overview and opens „Dokumentation erstellen“ (closing a dialog still open first). */
export async function openDocumentationDialog(page: Page, schema: string) {
  if (await documentationDialog(page).isVisible()) await page.keyboard.press('Escape')
  await expect(documentationDialog(page)).toHaveCount(0)
  await choose(page, 'Schemen', schema)
  await details(page).getByRole('button', { name: 'Dokumentation erstellen' }).click()
  const dialog = documentationDialog(page)
  await expect(dialog.getByRole('radio', { name: 'HTML' })).toBeChecked()
  await page.mouse.move(0, 0)
  return dialog
}

/**
 * Downloads the Dokumentation of the schema as HTML (the preset), saves it to `dir` and opens it in a new page of the
 * same size, as a person opens the file in the browser. Returns that page; the caller closes it.
 */
export async function openDocumentationHtml(page: Page, schema: string, dir: string) {
  const dialog = await openDocumentationDialog(page, schema)
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Herunterladen' }).click()
  const file = await download
  // With the extension, so the browser shows it as HTML (the download's own path has none).
  const path = `${dir}/${file.suggestedFilename()}`
  await file.saveAs(path)
  const html = await page.context().newPage()
  const size = page.viewportSize()
  if (size) await html.setViewportSize(size)
  await html.goto(pathToFileURL(path).href)
  await expect(html.getByRole('heading', { level: 1 })).toHaveText(`Dokumentation ${schema}`)
  return html
}

/**
 * Scrolls the opened HTML file of the Dokumentation to the section with this Sprungmarke (its top at the top of the
 * window, as far as the page goes) and returns the section. The window then shows the section, not Kopf and
 * Inhaltsverzeichnis.
 */
export async function showDocumentationSection(html: Page, anchor: string) {
  const section = html.locator(`section[id="${anchor}"]`)
  await expect(section).toHaveCount(1)
  await section.evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await expect(section.getByRole('heading', { level: 2 })).toBeInViewport()
  return section
}
