import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GitCompareArrows, Plus, X } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { ChangeList, ChangeMark } from '@/features/compare/change-list'
import { changeOf, compareStands } from '@/features/compare/compare'
import {
  addAssignment,
  effectivePartner,
  removeAssignment,
  swapAssignments,
  type Assignment,
} from '@/features/compare/assignments'
import { TargetDialog } from '@/features/compare/target-dialog'
import { diagramMarksOf } from '@/features/compare/diagram-marks'
import { Toaster } from '@/components/ui/sonner'
import { DetailPanel } from '@/features/import/detail-panel'
import { DiagnosesList } from '@/features/import/diagnoses-list'
import { asksForExample, withoutExample } from '@/features/example/direct-link'
import { EXAMPLE_START } from '@/features/example/example'
import { ExampleMark } from '@/features/example/example-mark'
import { EmptyState } from '@/features/import/empty-state'
import { FilePickerButton } from '@/features/import/file-picker-button'
import { OverviewTree } from '@/features/import/overview-tree'
import { ResetButton } from '@/features/import/reset-button'
import { swapSides, type Selection } from '@/features/import/selection'
import { useDetailHistory } from '@/features/import/use-detail-history'
import { useImport, type LoadTarget } from '@/features/import/use-import'
import { useWindowDrop } from '@/features/import/use-window-drop'
import type { DiagramRoot, ExpansionState } from '@/features/schema-graph'
import { DiagramView } from '@/features/schema-graph/diagram-view'
import { useExpansionStates } from '@/features/schema-graph/use-expansion'
import type { SchemaLineRef } from '@/features/xref/call-sites'
import { SearchBox } from '@/features/xref/search-box'
import { de } from '@/i18n/de'
import { cn } from '@/lib/utils'
import { isEmptyStand } from '@/model'

/** Removes `?beispiel` from the address without reloading. */
const dropExampleFromAddress = () => window.history.replaceState(window.history.state, '', withoutExample(window.location.href))

export default function App() {
  const {
    stand: loaded,
    compare,
    example,
    addFiles: importFiles,
    compareWith,
    loadExample,
    compareExample,
    swap,
    endComparison,
    reset,
  } = useImport()
  /** Vergleich: the Ausgangsstand (`loaded`) against the Vergleichsstand. */
  const comparison = useMemo(() => compare && compareStands(loaded, compare), [loaded, compare])
  /** „Nur Text ausblenden“: a parameter of the queries of the Vergleich, not a new Vergleich (starts off). */
  const [hideTextOnly, setHideTextOnly] = useState(false)
  /** Manuelle Zuordnungen: only while the Vergleich runs (in the order they were made). */
  const [assignments, setAssignments] = useState<readonly Assignment[]>([])
  /** Vergleichsangaben for the diagram of the Vergleichsstand (every schema and PCR against its wirksamen Partner). */
  const marks = useMemo(
    () => comparison && diagramMarksOf(comparison, effectivePartner(comparison, assignments), { hideTextOnly }),
    [comparison, assignments, hideTextOnly],
  )
  /** The Stand that diagram, search and details show: the Vergleichsstand during a Vergleich. */
  const stand = compare ?? loaded
  /** Diagrammwurzel (centre) and Detailauswahl (right column) are separate. */
  const [root, setRoot] = useState<DiagramRoot>()
  const [selection, setSelection] = useState<Selection>()
  /** Entry the overview opens its group for (set by „Als Diagramm öffnen“). */
  const [reveal, setReveal] = useState<Selection>()
  /**
   * Markierte Schemazeile of the Diagrammwurzel (set by a click on a calling Schemazeile); a new object on every
   * click, so the diagram centres it again. Every other change of the Detailauswahl from outside drops it.
   */
  const [markedLine, setMarkedLine] = useState<SchemaLineRef>()
  /** Changes with „Neu beginnen“: a new (empty) Suchfeld. */
  const [searchKey, setSearchKey] = useState(0)
  /** Jumps to called PCRs and „Zurück“: only the detail column; every change of the Detailauswahl clears the Verlauf. */
  const detail = useDetailHistory(selection)
  const clearHistory = detail.clear
  const restartHistory = detail.restart
  /** Files waiting for the Zielabfrage (during a Vergleich). */
  const [pending, setPending] = useState<readonly File[]>()
  // An import keeps the Detailauswahl, Diagrammwurzel and manual Zuordnungen and what the detail column shows, but
  // starts a new Verlauf; the Vergleich is computed again from both Stände.
  const load = useCallback(
    (files: readonly File[], target: LoadTarget) => {
      restartHistory()
      importFiles(files, target)
    },
    [restartHistory, importFiles],
  )
  // During a Vergleich the Zielabfrage asks which Stand the files go to; not in the Beispielvergleich, where own
  // files replace both Stände.
  const addFiles = useCallback(
    (files: readonly File[]) => (compare && !example ? setPending(files) : load(files, 'base')),
    [compare, example, load],
  )
  /** Every change of the Detailauswahl from outside (overview, diagram, export, reset) goes here and clears the Verlauf. */
  const selectDetail = useCallback(
    (next: Selection | undefined) => {
      clearHistory()
      setSelection(next)
      setMarkedLine(undefined)
    },
    [clearHistory],
  )
  /** Klappzustand per Diagrammwurzel for the session. */
  const { expansionOf, updateExpansion, clear: clearExpansion } = useExpansionStates()
  const changeExpansion = useCallback(
    (update: (state: ExpansionState) => ExpansionState) => root && updateExpansion(root, update),
    [root, updateExpansion],
  )
  // „Beispiel laden“: the Beispiel opens with the diagram of its Hauptschema and one Unterschema expanded.
  const openExample = () => {
    updateExpansion(EXAMPLE_START.root, () => EXAMPLE_START.expanded)
    loadExample()
  }
  // Direktlink `?beispiel`: opens the Beispiel on startup like „Beispiel laden“. Only once, also when StrictMode runs
  // the effect twice.
  const askedForExample = useRef(false)
  useEffect(() => {
    if (askedForExample.current || !asksForExample(window.location.search)) return
    askedForExample.current = true
    openExample()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- startup only
  }, [])
  const empty = isEmptyStand(stand)
  const comparing = comparison !== undefined

  // Starting and ending a Vergleich starts a new view: the first main schema of the shown Stand becomes the
  // Diagrammwurzel (Vergleichsstand on entry, Ausgangsstand after „Vergleich beenden“).
  const [wasComparing, setWasComparing] = useState(false)
  if (comparing !== wasComparing) {
    setWasComparing(comparing)
    // „Vergleich beenden“ and „Neu beginnen“ discard the manual Zuordnungen; „Nur Text ausblenden“ starts off again.
    setAssignments([])
    setHideTextOnly(false)
    setPending(undefined)
    setRoot(undefined)
    selectDetail(undefined)
    setReveal(undefined)
    setSearchKey((key) => key + 1)
    clearExpansion()
  }
  // A new view as on the empty start page: no Diagrammwurzel (the first main schema becomes it), no Detailauswahl,
  // a new Suchfeld and no Klappzustand.
  const clearView = () => {
    setRoot(undefined)
    selectDetail(undefined)
    setReveal(undefined)
    setSearchKey((key) => key + 1)
    clearExpansion()
  }
  // Own files replaced the Beispiel (or „Neu beginnen“ dropped it): the view starts afresh, as if the files were
  // loaded on the empty start page.
  const [wasExample, setWasExample] = useState(false)
  if (example !== wasExample) {
    setWasExample(example)
    if (!example) clearView()
  }
  // `?beispiel` leaves the address once the Beispiel is gone (without reloading), so a reload does not bring it back.
  const hadExample = useRef(false)
  useEffect(() => {
    if (hadExample.current && !example) dropExampleFromAddress()
    hadExample.current = example
  }, [example])
  const dragging = useWindowDrop(addFiles)
  const showDiagnoses = !empty && selection?.kind === 'diagnoses'
  const showDiagram = !empty && !showDiagnoses && root !== undefined

  // After an import without a chosen root, the first main schema becomes root and Detailauswahl.
  const firstMain = stand.mainSchemas.at(0)
  if (root === undefined && firstMain !== undefined) {
    setRoot({ kind: 'schema', name: firstMain })
    setSelection({ kind: 'schema', name: firstMain })
  }

  // „Tauschen“: the Zuordnungen and the Detailauswahl keep their objects with swapped sides; the diagram shows the
  // new Vergleichsstand (the Ausgangsstand so far), with the same root if it has the object.
  const swapStands = () => {
    if (!comparison) return
    swap()
    setAssignments(swapAssignments)
    if (selection) selectDetail(swapSides(selection))
    const next = comparison.base
    if (root && !(root.kind === 'schema' ? next.schemas : next.pcrs).has(root.name)) {
      const main = next.mainSchemas.at(0)
      setRoot(main === undefined ? undefined : { kind: 'schema', name: main })
    }
  }

  // The overview sets both for a schema or PCR; export and diagnoses only change the Detailauswahl. An object of
  // the Ausgangsstand (Änderungsliste: entfernt, nicht vergleichbar) leaves the Diagrammwurzel unchanged.
  // A Gegenüberstellung makes the object of the Vergleichsstand the root.
  const select = (next: Selection) => {
    if ((next.kind === 'schema' || next.kind === 'pcr') && next.side !== 'base') setRoot({ kind: next.kind, name: next.name })
    if (next.kind === 'comparison') setRoot({ kind: next.objectKind, name: next.compareName })
    selectDetail(next)
  }

  // „Als Diagramm öffnen“: the object becomes the root and stays the Detailauswahl, so the overview marks it.
  const openAsDiagram = (next: DiagramRoot) => {
    const opened: Selection = { kind: next.kind, name: next.name }
    setRoot(next)
    selectDetail(opened)
    setReveal(opened)
  }

  // A calling Schemazeile (from outside, ADR 0004): its schema becomes the root like „Als Diagramm öffnen“, the
  // Detailauswahl is the Schemazeile and the diagram marks its node.
  const openSchemaLine = (line: SchemaLineRef) => {
    openAsDiagram({ kind: 'schema', name: line.schema })
    setSelection({ kind: 'schema-line', schema: line.schema, lineNo: line.lineNo })
    setMarkedLine({ ...line })
  }

  // Suche (from outside): a schema or PCR is opened like „Als Diagramm öffnen“; Lohnart, Operation and
  // Fehlendes Objekt only change the Detailauswahl, the Diagrammwurzel stays.
  const selectFound = (found: Selection) => {
    if (found.kind === 'schema' || found.kind === 'pcr') {
      openAsDiagram({ kind: found.kind, name: found.name })
      return
    }
    selectDetail(found)
    // A Fehlendes Objekt is an overview entry too: its group opens and the entry is marked.
    if (found.kind === 'missing') setReveal(found)
  }

  // Vergleich: the detail column shows an object of the Ausgangsstand from that Stand, without „Als Diagramm öffnen“
  // (the diagram shows the Vergleichsstand); jumps from there stay in the Ausgangsstand.
  const shown = detail.shown
  const inBase = comparison !== undefined && shown?.side === 'base'
  const detailStand = inBase ? comparison.base : stand
  const jump = (target: Selection) => detail.jump(inBase ? { ...target, side: 'base' } : target)
  const shownObject =
    shown?.kind === 'schema' || shown?.kind === 'pcr'
      ? { kind: shown.kind, name: shown.name }
      : shown?.kind === 'schema-line'
        ? { kind: 'schema' as const, name: shown.schema }
        : undefined
  const shownSide = inBase ? 'base' : 'compare'
  const shownChange = comparison && shownObject && changeOf(comparison, shownSide, shownObject.kind, shownObject.name)
  const mark =
    shownChange === 'added' || shownChange === 'removed' || shownChange === 'noncomparable' ? (
      <ChangeMark change={shownChange} side={shownSide} />
    ) : undefined

  // The overview marks the schema of a calling Schemazeile, as after „Als Diagramm öffnen“.
  const overviewSelection: Selection | undefined =
    markedLine && selection?.kind === 'schema-line' ? { kind: 'schema', name: selection.schema } : selection

  return (
    <div className="flex h-screen flex-col">
      <header className="relative flex h-12 shrink-0 items-center gap-3 border-b px-3 sm:px-4">
        <h1 className="shrink-0 text-base font-semibold text-primary">{de.app.name}</h1>
        <span className="hidden shrink-0 text-xs text-muted-foreground xl:inline">{de.app.tagline}</span>
        <div className="flex min-w-0 flex-1 justify-end sm:justify-center">
          <SearchBox key={searchKey} stand={stand} disabled={empty} onSelect={selectFound} />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!empty && !comparing && (
            <FilePickerButton variant="outline" size="sm" onFiles={compareWith}>
              <GitCompareArrows aria-hidden />
              <span className="sr-only lg:not-sr-only">{de.header.compareWith}</span>
            </FilePickerButton>
          )}
          {comparing && (
            <Button variant="outline" size="sm" onClick={endComparison}>
              <X aria-hidden />
              <span className="sr-only lg:not-sr-only">{de.header.endComparison}</span>
            </Button>
          )}
          <FilePickerButton variant="outline" size="sm" onFiles={addFiles}>
            <Plus aria-hidden />
            <span className="sr-only sm:not-sr-only">{de.header.addFiles}</span>
          </FilePickerButton>
          {!empty && (
            <ResetButton
              onConfirm={() => {
                clearView()
                reset()
                // `?beispiel` leaves the address (also with an own Stand), so a reload shows the empty start page.
                dropExampleFromAddress()
              }}
            />
          )}
          <ThemeToggle />
        </div>
      </header>
      {example && <ExampleMark onCompare={comparing ? undefined : compareExample} />}

      <div className="flex min-h-0 flex-1 flex-col overflow-auto md:flex-row md:overflow-visible">
        <aside aria-label={de.shell.navigation} className="shrink-0 border-b bg-card p-3 md:w-[280px] md:overflow-auto md:border-r md:border-b-0">
          {empty ? (
            <p className="text-xs text-muted-foreground">{de.shell.emptyNavigation}</p>
          ) : comparison ? (
            <ChangeList
              comparison={comparison}
              assignments={assignments}
              selection={overviewSelection}
              onSelect={select}
              hideTextOnly={hideTextOnly}
              onHideTextOnlyChange={setHideTextOnly}
              onAssign={(pair) => setAssignments((current) => addAssignment(current, pair))}
              onRelease={(pair) => setAssignments((current) => removeAssignment(current, pair))}
              onSwap={swapStands}
            />
          ) : (
            <OverviewTree stand={stand} selection={overviewSelection} onSelect={select} reveal={reveal} />
          )}
        </aside>

        <main
          aria-label={de.shell.diagram}
          className={cn(
            'flex min-w-0 flex-1',
            showDiagram ? 'md:min-h-0' : 'p-4 md:overflow-auto md:p-6',
            showDiagnoses ? 'items-start justify-center' : 'items-center justify-center',
          )}
        >
          {empty ? (
            <EmptyState onFiles={addFiles} onLoadExample={openExample} />
          ) : showDiagnoses ? (
            <DiagnosesList
              stand={comparison && selection.side === 'base' ? comparison.base : stand}
              current={selection.index}
              title={
                comparison &&
                de.diagnoses.titleOf(selection.side === 'base' ? de.compare.base : de.compare.compare)
              }
            />
          ) : showDiagram ? (
            <DiagramView
              stand={stand}
              root={root}
              expanded={expansionOf(root)}
              onExpansionChange={changeExpansion}
              onSelect={selectDetail}
              marked={root.kind === 'schema' && markedLine?.schema === root.name ? markedLine : undefined}
              marks={marks}
            />
          ) : (
            <p className="max-w-md text-center text-sm text-muted-foreground">{de.diagramPlaceholder}</p>
          )}
        </main>

        <aside
          aria-label={de.shell.details}
          className={cn(
            'shrink-0 border-t bg-card p-3 md:w-[400px] md:overflow-auto md:border-t-0 md:border-l',
            // Im Vergleich wider from xl: the Gegenüberstellung shows two columns.
            comparing && 'xl:w-[720px]',
          )}
        >
          <DetailPanel
            stand={detailStand}
            comparison={comparison}
            selection={shown}
            navigationCount={detail.navigationCount}
            onOpenAsDiagram={inBase ? undefined : openAsDiagram}
            onJump={jump}
            onOpenSchemaLine={
              inBase ? (line) => jump({ kind: 'schema-line', schema: line.schema, lineNo: line.lineNo }) : openSchemaLine
            }
            // A line of the Vergleichsstand in the Gegenüberstellung: marked in the diagram if its schema is the root.
            onMarkLine={(line) => setMarkedLine({ ...line })}
            onBack={detail.canGoBack ? detail.back : undefined}
            mark={mark}
            documentation={!comparing}
            example={example}
          />
        </aside>
      </div>
      {dragging && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-2 border-dashed border-primary bg-background/80"
        >
          <p className="text-base font-medium text-primary">{de.dropOverlay}</p>
        </div>
      )}
      <TargetDialog
        files={pending}
        onChoose={(target) => pending && load(pending, target)}
        onCancel={() => setPending(undefined)}
      />
      <Toaster position="bottom-right" />
    </div>
  )
}
