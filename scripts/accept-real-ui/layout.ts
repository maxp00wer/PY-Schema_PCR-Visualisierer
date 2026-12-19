/**
 * Überlauf- und Überlagerungserkennung (#38): vergleicht im Browser die Maße der Elemente.
 *
 * - Überlauf: ein Element, das selbst Text setzt und dessen Inhalt breiter ist als das Element,
 *   ohne dass es scrollt oder abschneidet (overflow `visible`). Gemeldet wird nur das innerste
 *   solche Element, nicht seine Vorfahren, deren Inhalt dadurch ebenfalls breiter wird. Boxen
 *   ohne eigenen Text (z. B. die Leinwand des Ablaufdiagramms mit positionierten Knoten) zählen nicht.
 * - Überlagerung: zwei Textelemente derselben Zeile, deren sichtbarer Text sich überschneidet.
 *   Gemessen wird der Text selbst (nicht der Rahmen des Elements, über den er hinausläuft),
 *   beschnitten auf alle Vorfahren, die abschneiden oder scrollen. Verglichen wird Zeilenrechteck
 *   gegen Zeilenrechteck (#112): Jede Zeile des sichtbaren Texts eines Elements wird einzeln gegen
 *   die Zeilen der anderen Elemente gelegt, nicht ein umschließendes Rechteck je Element. So ist
 *   umbrochener Inline-Text, dessen Zeilen sich nicht berühren, keine Überlagerung; ein Text über
 *   einer einzelnen Zeile eines umbrochenen Elements schon. Ein Elementpaar wird höchstens einmal
 *   gemeldet, mit der größten Überschneidungsbreite seiner Zeilen.
 *
 * Kein Rauschen durch Absicht: Elemente mit overflow hidden/clip/auto/scroll (dazu `truncate`
 * mit „…“ und `sr-only`) laufen nicht über, ihr verdeckter Text überlagert nichts. Unsichtbares
 * (visibility hidden, keine Fläche) zählt nicht. Überlagerungen werden nur innerhalb derselben
 * Ebene gesucht: Was in einem `position: fixed`-Element liegt (Toasts, Dialoge), liegt absichtlich
 * über der Seite. Ausgenommen sind außerdem nur Überschneidungen zwischen Leinwand-Inhalt und den
 * Bedienelementen des Ablaufdiagramms (#41): Was React Flow als Panel (`.react-flow__panel`: Hinweis
 * „React Flow“, Zoom-Knöpfe, Legende) über die Leinwand legt, verdeckt beim Verschieben absichtlich
 * den Inhalt desselben Diagramms. Zwei Panels untereinander, ein Panel und ein Text außerhalb des
 * Diagramms sowie zwei Texte innerhalb der Leinwand (z. B. zwei Zeilen eines Knotens) werden weiter
 * verglichen.
 *
 * Genutzt von `accept:real:ui` (accept-real-ui.spec.ts) und von den E2E-Tests tests/e2e/PROJ-34-layout-check.spec.ts,
 * tests/e2e/PROJ-41-layout-panels.spec.ts und tests/e2e/PROJ-112-wrapped-overlap.spec.ts.
 */
import type { Locator } from '@playwright/test'

/** An element as a person finds it again: tag, first classes, aria-label, start of its text. */
export interface ElementInfo {
  readonly tag: string
  readonly classes: string
  readonly label: string | null
  /** Text of the element, whitespace collapsed (start only). */
  readonly text: string
}

export type LayoutProblem =
  | {
      readonly kind: 'overflow'
      readonly element: ElementInfo
      /** Width of the content and of the element, in px. */
      readonly contentPx: number
      readonly boxPx: number
    }
  | {
      readonly kind: 'overlap'
      readonly element: ElementInfo
      /** The element whose text overlaps. */
      readonly other: ElementInfo
      /** Width of the overlap in px. */
      readonly overlapPx: number
    }

/** Runs in the browser; must not use anything from outside (Playwright serialises it). */
function detect(root: Element): LayoutProblem[] {
  const TOLERANCE = 1
  const MAX_TEXT_LENGTH = 80

  interface Box {
    left: number
    top: number
    right: number
    bottom: number
  }
  const intersect = (a: Box, b: Box): Box => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  })
  const width = (b: Box) => b.right - b.left
  const height = (b: Box) => b.bottom - b.top
  const empty = (b: Box) => width(b) <= TOLERANCE || height(b) <= TOLERANCE

  const clips = (style: CSSStyleDeclaration) => style.overflowX !== 'visible' || style.overflowY !== 'visible'
  const ownText = (el: Element) =>
    [...el.childNodes].filter((n): n is Text => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '')
  /** Text laid out by the element itself: its own text or text in inline children (not in nested boxes). */
  const hasLineText = (el: Element) =>
    ownText(el).length > 0 ||
    [...el.children].some((c) => getComputedStyle(c).display === 'inline' && (c.textContent ?? '').trim() !== '')

  const info = (el: Element): ElementInfo => ({
    tag: el.tagName.toLowerCase(),
    classes: [...el.classList].slice(0, 4).join(' '),
    label: el.getAttribute('aria-label'),
    text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH),
  })

  const visible = (el: Element) => {
    const style = getComputedStyle(el)
    if (style.visibility === 'hidden' || style.display === 'none') return false
    const r = el.getBoundingClientRect()
    return r.width > TOLERANCE && r.height > TOLERANCE
  }

  const elements = [root, ...root.querySelectorAll('*')].filter((el) => el instanceof HTMLElement && visible(el))
  const problems: LayoutProblem[] = []

  // Überlauf: innermost elements with text whose content is wider than they are, without scrolling or clipping.
  const overflowing = elements.filter((el) => {
    const style = getComputedStyle(el)
    if (style.display === 'inline' || style.display === 'contents' || clips(style)) return false
    // Only text running out of its box; boxes pushed out by positioned children (the diagram canvas) are layout.
    if (!hasLineText(el)) return false
    return el.clientWidth > 0 && el.scrollWidth > el.clientWidth + TOLERANCE
  })
  for (const el of overflowing) {
    if (overflowing.some((other) => other !== el && el.contains(other))) continue
    problems.push({ kind: 'overflow', element: info(el), contentPx: el.scrollWidth, boxPx: el.clientWidth })
  }

  // Überlagerung: the visible text of two elements of the same row overlaps.
  const clipBox = (el: Element): Box | null => {
    let box: Box = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity }
    for (let a: Element | null = el; a; a = a.parentElement) {
      const style = getComputedStyle(a)
      if (clips(style)) box = intersect(box, a.getBoundingClientRect())
      if (style.position === 'fixed') break
    }
    return empty(box) ? null : box
  }
  /** The layer an element lies in: its nearest `position: fixed` ancestor, else the page. */
  const layer = (el: Element) => {
    for (let a: Element | null = el; a; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') return a
    return null
  }
  /** Canvas content running under a panel of the same diagram (#41): not an Überlagerung. */
  const underPanel = (a: Piece, b: Piece) => {
    const [panel, other] = a.panel ? [a, b] : [b, a]
    return panel.panel !== null && other.panel === null && other.flow !== null && other.flow === panel.flow
  }

  interface Piece {
    el: Element
    box: Box
    layer: Element | null
    /** The React Flow panel and diagram (`.react-flow`) the element lies in, if any. */
    panel: Element | null
    flow: Element | null
  }
  /** One piece per visible line rectangle of an element's own text (#112), not one box per element. */
  const pieces: Piece[] = []
  for (const el of elements) {
    const texts = ownText(el)
    if (texts.length === 0) continue
    const clip = clipBox(el)
    if (!clip) continue
    const placement = { layer: layer(el), panel: el.closest('.react-flow__panel'), flow: el.closest('.react-flow') }
    for (const t of texts) {
      const range = document.createRange()
      range.selectNodeContents(t)
      for (const r of range.getClientRects()) {
        if (r.width <= 0 || r.height <= 0) continue
        const seen = intersect({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }, clip)
        if (!empty(seen)) pieces.push({ el, box: seen, ...placement })
      }
    }
  }

  // At most one Überlagerung per pair of elements: the widest overlap of their lines, in the order the pairs are found.
  interface Overlap {
    element: Element
    other: Element
    px: number
  }
  const overlaps: Overlap[] = []
  /** The overlap of a pair, under both of its elements. */
  const overlapOf = new Map<Element, Map<Element, Overlap>>()
  const remember = (x: Element, y: Element, overlap: Overlap) => {
    const byOther = overlapOf.get(x) ?? new Map<Element, Overlap>()
    byOther.set(y, overlap)
    overlapOf.set(x, byOther)
  }
  pieces.sort((a, b) => a.box.top - b.box.top)
  for (let i = 0; i < pieces.length; i++) {
    const a = pieces[i]
    for (let j = i + 1; j < pieces.length && pieces[j].box.top < a.box.bottom; j++) {
      const b = pieces[j]
      if (a.layer !== b.layer || a.el.contains(b.el) || b.el.contains(a.el) || underPanel(a, b)) continue
      const both = intersect(a.box, b.box)
      // Same row: they share at least half the height of the lower one.
      const sameRow = height(both) >= Math.min(height(a.box), height(b.box)) / 2
      if (!sameRow || width(both) <= TOLERANCE) continue
      const known = overlapOf.get(a.el)?.get(b.el)
      if (known) known.px = Math.max(known.px, width(both))
      else {
        const overlap = { element: a.el, other: b.el, px: width(both) }
        overlaps.push(overlap)
        remember(a.el, b.el, overlap)
        remember(b.el, a.el, overlap)
      }
    }
  }
  for (const { element, other, px } of overlaps)
    problems.push({ kind: 'overlap', element: info(element), other: info(other), overlapPx: Math.round(px) })
  return problems
}

/** The Überläufe and Überlagerungen within `scope` (the element and everything in it). */
export function findLayoutProblems(scope: Locator): Promise<LayoutProblem[]> {
  return scope.evaluate(detect)
}

/** The element without its text: what rows of the same kind have in common. */
const signature = (e: ElementInfo) =>
  `<${e.tag}${e.classes ? ` class="${e.classes}"` : ''}${e.label ? ` aria-label="${e.label}"` : ''}>`

/**
 * The output of `accept:real:ui`: one header per kind of problem and element (pair) with the
 * count, then every hit indented below it. Rows of the same kind stay together that way.
 */
export function summarizeLayoutProblems(problems: readonly LayoutProblem[]): string[] {
  const groups = new Map<string, { kind: string; elements: string; hits: LayoutProblem[] }>()
  for (const p of problems) {
    const kind = p.kind === 'overflow' ? 'Überlauf' : 'Überlagerung'
    const elements = p.kind === 'overflow' ? signature(p.element) : `${signature(p.element)} ↔ ${signature(p.other)}`
    const key = `${kind} ${elements}`
    const group = groups.get(key) ?? { kind, elements, hits: [] }
    group.hits.push(p)
    groups.set(key, group)
  }
  return [...groups.values()].flatMap(({ kind, elements, hits }) => [
    `${kind} ${hits.length}×: ${elements}`,
    ...hits.map((p) =>
      p.kind === 'overflow'
        ? `  „${p.element.text}“ (Inhalt ${p.contentPx} px, Platz ${p.boxPx} px)`
        : `  „${p.element.text}“ ↔ „${p.other.text}“ (${p.overlapPx} px)`,
    ),
  ])
}
