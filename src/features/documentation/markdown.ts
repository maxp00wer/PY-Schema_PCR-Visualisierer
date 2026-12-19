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
 * Markdown-Ausgabe of the formatneutrale Struktur. Sprungmarken are set explicitly (`<a id>` before each heading),
 * never derived from the heading text. Every text from the export is masked so it shows literally.
 */
export function renderMarkdown(doc: DocumentStructure): string {
  const t = de.documentation.doc
  const note = doc.example ? [`> **${escape(t.exampleNote.label)}:** ${escape(t.exampleNote.text)}`, ''] : []
  const out: string[] = [`# ${escape(doc.title)}`, '', ...note, ...facts(doc.head), '', `## ${escape(t.toc)}`, '']
  for (const entry of doc.toc) out.push(`- [${escape(entry.text)}](#${entry.anchor})`)
  for (const section of doc.sections) out.push('', ...renderSection(section))
  out.push('', ...renderNotes(doc.notes))
  return `${out.join('\n')}\n`
}

/** „Hinweise zum Stand“: one sub-heading per group with entries, „keine“ without any. */
function renderNotes(notes: StandNotes): string[] {
  const out = [`<a id="${notes.anchor}"></a>`, '', `## ${escape(notes.title)}`]
  if (notes.groups.length === 0) out.push('', escape(de.documentation.doc.none))
  for (const group of notes.groups) {
    out.push('', `### ${escape(group.title)}`, '')
    for (const entry of group.entries) out.push(`- ${inlines(entry)}`)
  }
  return out
}

/** One indentation step per Klammer, as non-breaking spaces so it survives in table cells. */
const INDENT = ' '.repeat(4)

function renderSection(section: DocSection): string[] {
  const t = de.documentation.doc
  const out = [`<a id="${section.anchor}"></a>`, '', `## ${escape(section.title)}`, '', ...facts(section.facts)]
  out.push(`- ${escape(t.calledFrom)}:${section.calledFrom.length === 0 ? ` ${escape(t.calledFromNone)}` : ''}`)
  for (const entry of section.calledFrom) out.push(`  - ${inlines(entry)}`)
  for (const block of section.body) out.push('', ...renderBlock(block))
  return out
}

function renderBlock(block: DocBlock): string[] {
  if (block.kind === 'case-tree') return caseTree(block)
  const c = de.documentation.doc.columns
  const header = [c.lineNo, c.function, c.par1, c.par2, c.par3, c.par4, c.text, c.notes]
  return [row(header.map(escape)), row(header.map(() => '---')), ...block.rows.map(schemaRow)]
}

function schemaRow(line: SchemaRow): string {
  return row([
    escape(line.lineNo),
    INDENT.repeat(line.depth) + escape(line.function),
    ...line.params.map((param) => inlines([param])),
    escape(line.text),
    escape(rowNotes(line).join(', ')),
  ])
}

/** Fall-Baum as nested lists, two spaces per level; hidden levels named in a line above it. */
function caseTree(tree: CaseTree): string[] {
  const out = tree.hints.length > 0 ? [escape(tree.hints.join(', ')), ''] : []
  const walk = (nodes: readonly CaseTreeNode[], depth: number) => {
    for (const node of nodes) {
      out.push(`${'  '.repeat(depth)}- ${caseTreeLine(node)}`)
      walk(node.children, depth + 1)
    }
  }
  walk(tree.nodes, 0)
  return out
}

/**
 * `ESG 1 (für alle Lohnarten)`, `Lohnart **** (alle übrigen)`; a Fall as `= 1: ADDWT * · ELIMI * *Kommentar*`
 * („keine Operation“ if it has nothing to show).
 */
function caseTreeLine(node: CaseTreeNode): string {
  if (node.kind === 'group') return escape(node.note ? `${node.label} (${node.note})` : node.label)
  const content = [
    node.operations.map(inlines).join(' · '),
    // Emphasis only around the trimmed text: blanks inside the stars break it, and `**` would be no comment at all.
    ...node.comments
      .map((comment) => comment.trim())
      .filter((comment) => comment !== '')
      .map((comment) => `*${escape(comment)}*`),
  ].filter((part) => part !== '')
  if (node.empty || (content.length === 0 && node.label === '')) content.push(escape(de.pcrView.noOperation))
  const label = escape(node.label)
  if (content.length === 0) return label
  return label === '' ? content.join(' ') : `${label}: ${content.join(' ')}`
}

const row = (cells: readonly string[]) => `| ${cells.join(' | ')} |`

function facts(list: readonly Fact[]): string[] {
  return list.flatMap((fact) =>
    fact.values.length === 1
      ? [`- ${escape(fact.label)}: ${inlines(fact.values[0])}`]
      : [`- ${escape(fact.label)}:`, ...fact.values.map((value) => `  - ${inlines(value)}`)],
  )
}

function inlines(list: readonly Inline[]): string {
  return list.map((part) => (typeof part === 'string' ? escape(part) : `[${escape(part.text)}](#${part.anchor})`)).join('')
}

/**
 * Masks text for Markdown: `&`, `<`, `>` as entities (no HTML), Markdown syntax characters with a backslash, so
 * `|` cannot break a table and `*`, `_`, backticks and brackets show literally.
 */
export function escape(text: string): string {
  return text.replace(/[&<>\\`*_[\]|~#]/g, (char) => ENTITIES[char] ?? `\\${char}`)
}

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' }
