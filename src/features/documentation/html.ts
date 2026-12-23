import { de } from '@/i18n/de'
import {
  rowNotes,
  type CaseTree,
  type CaseTreeNode,
  type DocBlock,
  type DocSection,
  type DocumentStructure,
  type Fact,
  type Inline,
  type SchemaRow,
  type StandNotes,
} from './structure'

/**
 * HTML-Ausgabe of the formatneutrale Struktur: one file that works on its own. Styles are in the file, the fonts of
 * the app are embedded as data (handed in, this module has no DOM), there is no JavaScript and no reference out of
 * the file; links are only Sprungmarken. Every text from the export is masked so it shows literally.
 */

/** A font of the app, embedded into the HTML file. */
export interface EmbeddedFont {
  readonly family: string
  readonly weight: number
  /** `data:` URL with the base64 font file (e.g. woff2); anything else is left out. */
  readonly dataUrl: string
}

export function renderHtml(doc: DocumentStructure, fonts: readonly EmbeddedFont[] = []): string {
  const t = de.documentation.doc
  const toc = doc.toc.map((entry) => `<li><a href="#${attr(entry.anchor)}">${escapeHtml(entry.text)}</a></li>`)
  return [
    '<!DOCTYPE html>',
    '<html lang="de">',
    '<head>',
    '<meta charset="utf-8">',
    // Belt and braces: even a masking error could neither run a script nor load anything.
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(doc.title)}</title>`,
    `<style>\n${fontFaces(fonts)}${STYLES}</style>`,
    '</head>',
    '<body>',
    '<main>',
    `<h1>${escapeHtml(doc.title)}</h1>`,
    // Styled like the strip of the Beispiel in the app (Warnung, gedämpfter Text), never with a tint of the Vergleich.
    ...(doc.example
      ? [
          `<p class="example-note" role="note"><strong>${escapeHtml(t.exampleNote.label)}:</strong> ` +
            `${escapeHtml(t.exampleNote.text)}</p>`,
        ]
      : []),
    facts(doc.head),
    `<nav aria-labelledby="toc"><h2 id="toc">${escapeHtml(t.toc)}</h2>`,
    `<ul class="toc">${toc.join('')}</ul></nav>`,
    ...doc.sections.map(renderSection),
    renderNotes(doc.notes),
    '</main>',
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

/** Only `data:` URLs of base64 data, so a font can never be a reference out of the file. */
const DATA_URL = /^data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]+=*$/

function fontFaces(fonts: readonly EmbeddedFont[]): string {
  return fonts
    .filter((font) => DATA_URL.test(font.dataUrl) && /^[\w ]+$/.test(font.family))
    .map(
      (font) =>
        `@font-face { font-family: '${font.family}'; font-style: normal; font-weight: ${Math.round(font.weight)}; ` +
        `font-display: swap; src: url(${font.dataUrl}) format('woff2'); }\n`,
    )
    .join('')
}

/** One indentation step per Klammer, as non-breaking spaces as in Markdown (they survive copying). */
const INDENT = '\u00a0'.repeat(4)

function renderSection(section: DocSection): string {
  const t = de.documentation.doc
  const calledFrom =
    section.calledFrom.length === 0
      ? `<li><span class="label">${escapeHtml(t.calledFrom)}:</span> ${escapeHtml(t.calledFromNone)}</li>`
      : `<li><span class="label">${escapeHtml(t.calledFrom)}:</span><ul>${section.calledFrom
          .map((entry) => `<li>${inlines(entry)}</li>`)
          .join('')}</ul></li>`
  return [
    `<section id="${attr(section.anchor)}">`,
    `<h2>${escapeHtml(section.title)}</h2>`,
    facts(section.facts, calledFrom),
    ...section.body.map(renderBlock),
    '</section>',
  ].join('\n')
}

/** „Hinweise zum Stand“ as in Markdown: one sub-heading per group with entries, „keine“ without any. */
function renderNotes(notes: StandNotes): string {
  const groups =
    notes.groups.length === 0
      ? [`<p>${escapeHtml(de.documentation.doc.none)}</p>`]
      : notes.groups.map(
          (group) =>
            `<h3>${escapeHtml(group.title)}</h3>\n<ul class="notes">${group.entries
              .map((entry) => `<li>${inlines(entry)}</li>`)
              .join('')}</ul>`,
        )
  return [`<section id="${attr(notes.anchor)}">`, `<h2>${escapeHtml(notes.title)}</h2>`, ...groups, '</section>'].join('\n')
}

function renderBlock(block: DocBlock): string {
  if (block.kind === 'case-tree') return caseTree(block)
  const c = de.documentation.doc.columns
  const header = [c.lineNo, c.function, c.par1, c.par2, c.par3, c.par4, c.text, c.notes]
  return [
    '<div class="table">',
    '<table>',
    `<thead><tr>${header.map((cell) => `<th scope="col">${escapeHtml(cell)}</th>`).join('')}</tr></thead>`,
    '<tbody>',
    ...block.rows.map(schemaRow),
    '</tbody>',
    '</table>',
    '</div>',
  ].join('\n')
}

/** Names of Par1–Par4, shown before a value in a narrow window where the table head is hidden. */
const PARAM_LABELS = (({ par1, par2, par3, par4 }) => [par1, par2, par3, par4])(de.documentation.doc.columns)

function schemaRow(line: SchemaRow): string {
  const cells = [
    `<td class="code">${escapeHtml(line.lineNo)}</td>`,
    `<td class="code fn">${INDENT.repeat(line.depth)}${escapeHtml(line.function)}</td>`,
    ...line.params.map(
      (param, index) => `<td class="code param" data-label="${attr(PARAM_LABELS[index])}">${inlines([param])}</td>`,
    ),
    `<td class="text">${escapeHtml(line.text)}</td>`,
    `<td class="note">${escapeHtml(rowNotes(line).join(', '))}</td>`,
  ]
  return `<tr${line.deactivated ? ' class="deactivated"' : ''}>${cells.join('')}</tr>`
}

/** Fall-Baum as nested lists; hidden levels named in a line above it, as in Markdown. */
function caseTree(tree: CaseTree): string {
  const hints = tree.hints.length > 0 ? `<p class="hint">${escapeHtml(tree.hints.join(', '))}</p>\n` : ''
  return `${hints}${nodes(tree.nodes, 'tree')}`
}

function nodes(list: readonly CaseTreeNode[], className?: string): string {
  if (list.length === 0) return ''
  const items = list.map((node) => `<li>${caseTreeLine(node)}${nodes(node.children)}</li>`)
  return `<ul${className ? ` class="${className}"` : ''}>${items.join('')}</ul>`
}

function caseTreeLine(node: CaseTreeNode): string {
  if (node.kind === 'group') {
    const note = node.note ? ` <span class="muted">(${escapeHtml(node.note)})</span>` : ''
    return `<span class="group">${escapeHtml(node.label)}</span>${note}`
  }
  const content = [
    node.operations.length > 0
      ? `<span class="code">${node.operations.map(inlines).join(' · ')}</span>`
      : '',
    ...node.comments.map((comment) => `<em>${escapeHtml(comment)}</em>`),
  ].filter((part) => part !== '')
  if (node.empty || (content.length === 0 && node.label === '')) {
    content.push(`<span class="muted">${escapeHtml(de.pcrView.noOperation)}</span>`)
  }
  const label = node.label === '' ? '' : `<span class="code result">${escapeHtml(node.label)}</span>`
  if (content.length === 0) return label
  return label === '' ? content.join(' ') : `${label}: ${content.join(' ')}`
}

/** A Kopf as a list of `Label: Wert`, several values as a sub-list (as in Markdown); `extra` are further items. */
function facts(list: readonly Fact[], ...extra: string[]): string {
  const items = list.map((fact) => {
    const label = `<span class="label">${escapeHtml(fact.label)}:</span>`
    return fact.values.length === 1
      ? `<li>${label} ${inlines(fact.values[0])}</li>`
      : `<li>${label}<ul>${fact.values.map((value) => `<li>${inlines(value)}</li>`).join('')}</ul></li>`
  })
  return `<ul class="facts">${[...items, ...extra].join('')}</ul>`
}

function inlines(list: readonly Inline[]): string {
  return list
    .map((part) =>
      typeof part === 'string' ? escapeHtml(part) : `<a href="#${attr(part.anchor)}">${escapeHtml(part.text)}</a>`,
    )
    .join('')
}

/** Masks text for HTML content and attribute values. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ENTITIES[char])
}

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

const attr = escapeHtml

/**
 * Light, printable layout in the colours of the app (design system, light theme). Wide tables scroll inside their
 * box on screen and wrap in print, with the table head repeated on every page. In a narrow window each Schemazeile
 * is stacked (Zeile, Funktion, Parameter, then its Hinweise, then the text), so nothing needs sideways scrolling.
 */
const STYLES = `:root { color-scheme: light; }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: #ffffff; color: #0f172a; font: 14px/1.5 'Inter', ui-sans-serif, system-ui, sans-serif; }
main { max-width: 1200px; margin: 0 auto; padding: 24px 32px 48px; }
h1 { font-size: 24px; font-weight: 600; margin: 0 0 12px; overflow-wrap: anywhere; }
h2 { font-size: 16px; font-weight: 600; margin: 0 0 8px; overflow-wrap: anywhere; }
h3 { font-size: 14px; font-weight: 600; margin: 16px 0 4px; }
section { margin-top: 32px; padding-top: 16px; border-top: 1px solid #e2e8f0; }
nav { margin-top: 24px; }
a { color: #0f766e; text-decoration: underline; text-underline-offset: 2px; }
ul { margin: 0; padding-left: 20px; }
.facts { list-style: none; padding: 0; margin: 0 0 12px; overflow-wrap: anywhere; }
.facts ul { list-style: disc; }
.label { color: #64748b; }
.muted { color: #64748b; }
.toc { columns: 16em; column-gap: 24px; overflow-wrap: anywhere; }
.code { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 13px; }
.table { overflow-x: auto; margin-top: 8px; border: 1px solid #e2e8f0; border-radius: 6px; }
table { border-collapse: collapse; min-width: 100%; }
th, td { text-align: left; vertical-align: top; padding: 3px 8px; border-bottom: 1px solid #e2e8f0; }
th { background: #f8fafc; font-weight: 600; white-space: nowrap; }
tbody tr:last-child td { border-bottom: 0; }
td.code { white-space: pre; }
td.text { min-width: 16em; }
td.note { color: #a16207; min-width: 8em; }
tr.deactivated td { color: #64748b; }
tr.deactivated td.note { color: #a16207; }
.hint { color: #64748b; margin: 8px 0 4px; }
.example-note { margin: 0 0 12px; padding: 0 0 6px; border-bottom: 1px solid #a16207; color: #64748b; }
.example-note strong { color: #a16207; }
.tree { margin-top: 8px; font-size: 14px; }
.tree ul { border-left: 1px solid #e2e8f0; margin-left: 4px; padding-left: 16px; }
.tree li { margin: 2px 0; overflow-wrap: anywhere; }
.group { font-weight: 600; }
.notes li { margin: 2px 0; overflow-wrap: anywhere; }
.result { color: #7c3aed; }
em { color: #64748b; }
@media (max-width: 640px) {
  main { padding: 16px 12px 32px; }
  h1 { font-size: 20px; }
}
/* Screen only (the rules above apply to print too): a narrow window stacks the Schemazeilen, a printed page keeps
   the table with its repeated head. Empty cells are left out, so every Par value names its column. */
@media screen and (max-width: 640px) {
  .table { overflow-x: visible; }
  .table table, .table tbody, .table tr, .table td { display: block; }
  .table table { min-width: 0; }
  .table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .table tr { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 8px; padding: 4px 8px; border-bottom: 1px solid #e2e8f0; }
  .table tbody tr:last-child { border-bottom: 0; }
  .table td { padding: 0; border: 0; min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
  .table td:empty { display: none; }
  .table td.code { white-space: pre-wrap; }
  .table td.param::before { content: attr(data-label) ": "; color: #64748b; font-family: 'Inter', ui-sans-serif, system-ui, sans-serif; }
  .table td.note { order: 1; flex-basis: 100%; font-weight: 600; }
  .table td.text { order: 2; flex-basis: 100%; }
}
@media print {
  @page { margin: 15mm 12mm; }
  body { font-size: 10pt; }
  main { max-width: none; padding: 0; }
  a { color: inherit; }
  nav, section { break-before: auto; }
  h2, h3 { break-after: avoid; }
  .table { overflow: visible; border: 0; border-radius: 0; }
  table { width: 100%; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  td.code { white-space: pre-wrap; }
  td.text { min-width: 0; overflow-wrap: anywhere; }
  .code { font-size: 9pt; }
}
`
