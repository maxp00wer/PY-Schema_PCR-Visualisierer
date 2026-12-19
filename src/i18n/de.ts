/**
 * All UI texts (German). No hard-coded strings in JSX.
 * Keep keys stable so an English file can be added later.
 */

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

/** Kennzeichnung of the Beispiel: in the app (strip under the header) and in the Kopf of its Dokumentation. */
const exampleNote = { label: 'Beispieldaten', text: 'Frei erfunden, keine echten Kundendaten.' } as const

export const de = {
  app: {
    name: 'Schema-Lupe',
    tagline: 'Abrechnungsschemen und PCRs lesbar machen, für SAP HCM',
  },
  shell: {
    navigation: 'Navigation',
    diagram: 'Diagramm',
    details: 'Details',
    emptyNavigation: 'Noch keine Datei geladen.',
    emptyDetails: 'Element in der Übersicht oder im Diagramm auswählen, um Details zu sehen.',
  },
  emptyState: {
    title: 'RPDASC00-Export hierher ziehen',
    hint: 'Die Datei wird nur in deinem Browser gelesen. Nichts wird hochgeladen.',
    noStorage: 'Nichts wird gespeichert, auch nicht im Browser. Nach dem Neuladen der Seite ist der Stand weg.',
    pickFiles: 'Datei auswählen',
    /** Loads the Beispiel (mitgelieferte, frei erfundene Exporte). */
    loadExample: 'Beispiel laden',
    exampleHint: 'Kein Export zur Hand? Das Beispiel ist eine frei erfundene kleine Abrechnung.',
  },
  /** Zugeklappter Abschnitt on the start page: how to create a RPDASC00 export (no selection-screen field names). */
  exportGuide: {
    title: 'Wie erzeuge ich den Export?',
    runReport: 'Im SAP-System den Report RPDASC00 für das gewünschte Abrechnungsschema ausführen.',
    includeSubobjects: 'Dabei die Unterschemen und Rechenregeln mit ausgeben lassen.',
    /** Step with the menu path; the path itself is shown highlighted between before and after. */
    saveBefore: 'Die Liste über ',
    savePath: 'Liste → Exportieren → Lokale Datei → unkonvertiert',
    saveAfter: ' als Textdatei speichern.',
    loadFile: 'Die gespeicherte Datei hier ablegen oder über „Datei auswählen“ laden.',
  },
  /** Feedback-Satz on the start page; the address is a mailto link. */
  feedback: {
    address: 'schema-lupe@gmx.de',
    before: 'Rückmeldungen gern an ',
    after: '. Bitte keine Kundenexporte schicken.',
  },
  /** Kennzeichnung while the Beispiel is the loaded Stand. */
  example: {
    mark: exampleNote.label,
    note: exampleNote.text,
    /** Starts the Vergleich of the Beispiel with its mitgelieferten, geänderten Fassung (only with the Beispiel loaded). */
    compare: 'Beispiel vergleichen',
  },
  header: {
    addFiles: 'Datei hinzufügen',
    reset: 'Neu beginnen',
    /** Starts a Vergleich: the chosen exports form the Vergleichsstand (only with a loaded Stand). */
    compareWith: 'Vergleichen mit …',
    endComparison: 'Vergleich beenden',
  },
  resetDialog: {
    title: 'Neu beginnen?',
    description:
      'Der Stand wird geleert, alle geladenen Exporte verschwinden. Es ist nichts gespeichert: Um weiterzuarbeiten, musst du die Dateien erneut laden.',
    cancel: 'Abbrechen',
    confirm: 'Neu beginnen',
  },
  /** Zielabfrage: during a Vergleich, added and dropped files ask for the Stand they go to. */
  targetDialog: {
    title: 'Zu welchem Stand?',
    description: (n: number) =>
      `${n === 1 ? 'Die Datei kommt' : `Die ${n} Dateien kommen`} zum gewählten Stand, der Vergleich wird danach neu berechnet.`,
    base: 'Ausgangsstand',
    compare: 'Vergleichsstand',
    cancel: 'Abbrechen',
  },
  dropOverlay: 'Dateien loslassen, um sie zum Stand hinzuzufügen',
  diagramPlaceholder: 'Wähle links ein Schema oder eine PCR aus, um das Ablaufdiagramm zu sehen.',
  diagramView: {
    label: 'Ablaufdiagramm',
    zoomIn: 'Zoom +',
    zoomOut: 'Zoom −',
    fit: 'Einpassen',
    /** Labels of the paths of a Gabelung. */
    yes: 'ja',
    no: 'nein',
    /** Title of a Rahmen around `LPBEG`/`LPEND`. */
    loop: 'Schleife',
    /** Tooltip and marker of a Klammer without end. */
    unclosed: 'Klammer nicht geschlossen',
    /** Aufklapp-Pfeil of a calling line (target: name of the called schema or PCR). */
    expand: (target: string) => `${target} aufklappen`,
    collapse: (target: string) => `${target} zuklappen`,
    /** Actions of an expanded node: open the direct calls below it, collapse everything below it. */
    expandLevel: 'Eine Ebene tiefer aufklappen',
    collapseBelow: 'Alles darunter zuklappen',
    /** Marker of a call of a Fehlendes Objekt. */
    missing: 'Fehlend',
    /** Marker of a Rekursiver Aufruf. */
    recursive: 'Rekursion',
    /** Tooltip addition of a deactivated line and of everything below a deactivated call. */
    deactivated: 'deaktiviert',
    underDeactivated: 'unter deaktiviertem Aufruf',
    /** PCR node: number of ESG branches (shown only if more than one). */
    branches: (n: number) => `${n} Zweige`,
    /** PCR node: number of lines of the calling PCR that call it (shown only if more than one). */
    calls: (n: number) => `${n} Aufrufe`,
    /** Marker of the Schemazeile a jump from „Aufgerufen aus“ led to (text next to the highlight, not only colour). */
    marked: 'markiert',
    /** Vergleich: marker of a Lücke with entfernten Zeilen (opens the Gegenüberstellung there). */
    removed: (n: number) => `${plural(n, 'Zeile', 'Zeilen')} entfernt`,
    removedHint: 'Gegenüberstellung an dieser Stelle öffnen',
    /** Vergleich: hint at a zugeklappten Aufruf, something in the Aufrufbaum below it differs. */
    changesBelow: 'Änderungen darunter',
  },
  /** Legende of the diagram (top right, starts collapsed). */
  legend: {
    toggle: 'Legende',
    /** Badges: what the short code stands for. */
    mainSchema: 'Hauptschema',
    subSchema: 'Unterschema',
    pcr: 'Personalrechenregel',
    function: 'Funktion',
    /** Explanations next to the examples of the states. */
    deactivated: 'Zeile in Spalte D mit * abgeschaltet',
    underDeactivated: 'läuft nicht, weil der Aufruf deaktiviert ist',
    missing: 'Objekt fehlt im Stand, nicht aufklappbar',
    unclosed: 'Klammer ohne Ende, reicht bis zum Schemaende',
    recursive: 'steht schon im Aufrufpfad, nicht aufklappbar',
    marked: 'Schemazeile, zu der ein Klick unter „Aufgerufen aus“ gesprungen ist',
    /** Examples and explanations of the structures. */
    frame: 'Rahmen',
    frameHint: 'BLOCK BEG … END',
    loopHint: 'LPBEG … LPEND, mit Rücksprungpfeil',
    decision: 'Gabelung',
    decisionHint: 'IF … ELSE … ENDIF, Pfade „ja“ und „nein“',
    /** Section of the Vergleichsmarkierungen (only during a Vergleich). */
    compare: 'Vergleich',
    changes: {
      changed: 'Zeile bzw. PCR weicht vom Ausgangsstand ab',
      added: 'Zeile bzw. PCR nur im Vergleichsstand',
      textOnly: 'nur der Text bzw. Kommentar weicht ab',
      activated: 'Zeile im Vergleichsstand wieder eingeschaltet',
      deactivated: 'Zeile im Vergleichsstand mit * abgeschaltet',
      removed: 'Zeilen des Ausgangsstands fehlen hier, öffnet die Gegenüberstellung',
      below: 'zugeklappter Aufruf: im Aufrufbaum darunter weicht etwas ab, der Aufruf selbst nicht',
    },
  },
  import: {
    summary: (c: { exports: number; schemas: number; pcrs: number; diagnoses: number }) =>
      [
        plural(c.exports, 'Export', 'Exporte'),
        plural(c.schemas, 'Schema', 'Schemen'),
        plural(c.pcrs, 'PCR', 'PCRs'),
        plural(c.diagnoses, 'Diagnose', 'Diagnosen'),
      ].join(', '),
    rejected: (fileName: string) => `„${fileName}“ wurde nicht geladen`,
    reasons: {
      'tab-variant':
        'Dieser Export wurde als ‚Text mit Tabulatoren‘ gespeichert. Bitte in der SAP GUI erneut als ‚unkonvertiert‘ speichern (Liste → Exportieren/Sichern → ‚unkonvertiert‘).',
      'not-recognized': 'Kein Schema und keine PCR erkannt. Ist das ein RPDASC00-Export?',
      'too-large': 'Die Datei ist größer als 20 MB.',
      'already-loaded': 'Diese Datei ist bereits geladen.',
    },
    readError: 'Die Datei konnte nicht gelesen werden.',
  },
  overview: {
    label: 'Übersicht',
    /** Accessible name of a group row: label plus number of entries. */
    groupLabel: (label: string, count: number) => `${label} (${count})`,
    groups: {
      exports: 'Exporte',
      mainSchemas: 'Hauptschemen',
      schemas: 'Schemen',
      pcrs: 'PCRs',
      missing: 'Fehlend',
      diagnoses: 'Diagnosen',
    },
    /** Text of an export entry whose list header has no date. */
    noDate: 'ohne Datum',
  },
  /** Vergleich zweier Stände (PROJ-5). */
  compare: {
    /** Änderungsliste: replaces the Übersicht during a Vergleich. */
    label: 'Änderungsliste',
    base: 'Ausgangsstand',
    compare: 'Vergleichsstand',
    exports: 'Exporte',
    /** „Tauschen“: swaps Ausgangsstand and Vergleichsstand. */
    swap: 'Tauschen',
    /** Zugang to the Diagnosen of one Stand (with their number). */
    diagnoses: (n: number) => `Diagnosen ${n}`,
    counts: (schemas: number, pcrs: number) =>
      `${plural(schemas, 'Schema', 'Schemen')} · ${plural(pcrs, 'PCR', 'PCRs')}`,
    groups: {
      schemas: 'Schemen',
      pcrs: 'PCRs',
      assignments: 'Zuordnungen',
    },
    /** Manuelle Zuordnung: „Zuordnen …“ at neuen and entfernten entries, the group „Zuordnungen“ with „Lösen“. */
    assignment: {
      assign: 'Zuordnen …',
      /** Accessible name of the Auswahl: the object and the Stand its partners come from. */
      picker: (name: string, from: 'base' | 'compare') =>
        `Partner für ${name} aus dem ${from === 'base' ? 'Ausgangsstand' : 'Vergleichsstand'}`,
      placeholder: 'Name eingeben …',
      options: 'Mögliche Partner',
      none: 'Kein passendes Objekt',
      more: (n: number) => `${n} weitere – tippen zum Eingrenzen`,
      pair: (base: string, compare: string) => `${base} ↔ ${compare}`,
      release: 'Lösen',
      releaseTitle: (pair: string) => `Zuordnung ${pair} lösen`,
    },
    /** Änderungsart: symbol and text (never colour alone). */
    changes: {
      changed: { symbol: '~', text: 'geändert' },
      added: { symbol: '+', text: 'neu' },
      removed: { symbol: '−', text: 'entfernt' },
      noncomparable: { symbol: '?', text: 'nicht vergleichbar' },
    },
    identical: 'Keine Unterschiede',
    /** Schalter: takes Nur-Text-Änderungen out of the Änderungsliste, the Markierungen and „Änderungen darunter“. */
    hideTextOnly: 'Nur Text ausblenden',
    /** Kennzeichen above the view of a neuen, entfernten or nicht vergleichbaren object. */
    mark: 'Änderungsart im Vergleich',
    /** Grund of „nicht vergleichbar“: the Stand the object is missing from. */
    noncomparableReason: (other: 'base' | 'compare') =>
      `Fehlt im Export des ${other === 'base' ? 'Ausgangsstands' : 'Vergleichsstands'}.`,
    /** Zahlen of a geändertes Schema: geänderte, neue, entfernte Zeilen (zeros left out). */
    lineCounts: (changed: number, added: number, removed: number) =>
      [
        changed > 0 && `${changed} geändert`,
        added > 0 && `${added} neu`,
        removed > 0 && `${removed} entfernt`,
      ]
        .filter(Boolean)
        .join(' · '),
    textOnly: 'nur Text',
    activated: 'aktiviert',
    deactivated: 'deaktiviert',
    /** Gegenüberstellung of a schema in the detail column. */
    juxtaposition: {
      label: 'Gegenüberstellung',
      title: (base: string, compare: string) => (base === compare ? base : `${base} ↔ ${compare}`),
      base: (name: string) => `Ausgangsstand: ${name}`,
      compare: (name: string) => `Vergleichsstand: ${name}`,
      differences: (n: number) => plural(n, 'Abweichung', 'Abweichungen'),
      lines: 'Schemazeilen',
      change: 'Änderungsart',
      lineNo: 'Nr.',
      function: 'Fkt.',
      params: 'Parameter',
      flag: 'Kz.',
      text: 'Text',
      before: 'vorher',
      after: 'nachher',
      /** Summarized run of unveränderte Zeilen with the Zeilennummern of the Vergleichsstand. */
      unchanged: (n: number, from: string, to: string) =>
        `${plural(n, 'unveränderte Zeile', 'unveränderte Zeilen')} (${from}–${to})`,
      fields: {
        function: 'Funktion',
        par1: 'Par1',
        par2: 'Par2',
        par3: 'Par3',
        par4: 'Par4',
        flag: 'Kennzeichen',
        text: 'Text',
      },
      changedFields: (fields: string) => `abweichend: ${fields}`,
      /** Button on the Zeilennummer of a line of the Vergleichsstand. */
      markLine: (lineNo: string) => `Zeile ${lineNo} im Diagramm markieren`,
      /** An empty abweichendes Feld. */
      empty: '(leer)',
      emptySymbol: '–',
    },
    /** Zusatz of a PCR in the Änderungsliste whose Entscheidungsoperation of a Fall differs. */
    decisionChangedSuffix: '(Entscheidung geändert)',
    /** Gegenüberstellung of a PCR in the detail column. */
    pcr: {
      tree: 'Vereinigter Baum',
      /** Text alternative of an abweichende Operation (it is also bold and underlined). */
      changedOperation: 'abweichend:',
      decisionChanged: 'Entscheidung geändert',
      lineTypeChanged: 'Zeilentyp geändert',
      /** An ESG-Zweig or Lohnart that exists on one side only. */
      whole: (change: 'neu' | 'entfernt') => `als Ganzes ${change}`,
      /** Rohzeilen of one Stand. */
      rawLines: (stand: string) => `Rohzeilen ${stand}`,
    },
  },
  badges: {
    schema: { short: 'SCH', long: 'Schema' },
    subSchema: { short: 'USC', long: 'Unterschema' },
    pcr: { short: 'PCR', long: 'PCR' },
    function: { short: 'FKT', long: 'Funktion' },
    wageType: { short: 'LA', long: 'Lohnart' },
    operation: { short: 'OP', long: 'Operation' },
  },
  diagnosisKinds: {
    'unknown-line': 'Unbekannte Zeile',
    'unknown-operation': 'Unbekannte Operation',
    conflict: 'Konflikt',
    'missing-object': 'Fehlendes Objekt',
    'unclosed-bracket': 'Nicht geschlossene Klammer',
    'case-without-parent': 'Fall ohne Elternfall',
  },
  diagnosisSeverity: {
    info: 'Hinweis',
    warning: 'Warnung',
  },
  diagnoses: {
    label: 'Diagnosenliste',
    title: 'Diagnosen',
    group: (kind: string, n: number) => `${kind} (${n})`,
    /** Title during a Vergleich: the Stand the diagnoses come from. */
    titleOf: (stand: string) => `Diagnosen – ${stand}`,
    none: 'Keine Diagnosen. Jede Zeile wurde erkannt.',
  },
  detail: {
    occurrences: (n: number) => plural(n, 'Fundstelle', 'Fundstellen'),
    lines: 'Zeilen',
    sourceRef: (fileName: string, line: number) => `${fileName}:${line}`,
    deactivated: 'deaktiviert',
    /** Makes the shown schema or PCR the new Diagrammwurzel. */
    openAsDiagram: 'Als Diagramm öffnen',
    /** Takes back the last jump to a called PCR (only shown while there is a Verlauf). */
    back: 'Zurück',
    /** Abschnitt „Aufgerufen aus“ of a schema, a PCR or a Fehlendes Objekt: its Aufrufstellen. */
    callSites: {
      title: 'Aufgerufen aus',
      none: 'Keine Aufrufstelle im Stand',
      main: 'Hauptschema, wird nicht aufgerufen',
      /** Zusatz of an Aufrufstelle from the current Diagrammzusammenhang (lines of the calling PCR at a PCR-Knoten). */
      marked: 'im Diagramm',
      /** Tooltip of a calling PCR line. */
      openPcrLine: 'Aufrufende PCR mit dem Fall dieser Zeile zeigen',
      /** Tooltip of a calling Schemazeile. */
      openSchemaLine: 'Schema als Diagramm öffnen, diese Zeile markiert',
    },
    missing: {
      status: 'Fehlt im Stand',
      callerCount: (n: number) => plural(n, 'Aufrufer', 'Aufrufer'),
    },
    export: {
      date: 'Datum',
      title: 'Titel',
      objects: 'Gefundene Objekte',
      objectCount: (schemas: number, pcrs: number) =>
        `${plural(schemas, 'Schema', 'Schemen')}, ${plural(pcrs, 'PCR', 'PCRs')}`,
      none: '–',
    },
  },
  /** PCR-Ansicht: the PCR as a readable Entscheidungsbaum in the detail column. */
  pcrView: {
    tree: 'PCR-Ansicht',
    /** Umschalter between the PCR-Ansicht and the raw lines. */
    mode: 'Darstellung',
    readable: 'Lesbar',
    raw: 'Rohzeilen',
    esg: (esg: string) => `ESG ${esg}`,
    /** Kopfhinweis when the ESG level is hidden (only ESG `*`). */
    allEsg: 'gilt für alle ESG',
    /** Kopfhinweis when the wage-type level is hidden (only `****`). */
    allWageTypes: 'für alle Lohnarten',
    /** Wage type `****` next to concrete wage types. */
    otherWageTypes: 'alle übrigen',
    /** Ergebnis `*`. */
    otherwise: 'sonst',
    noOperation: 'keine Operation',
    /** Tooltip of ◆ at the Entscheidungsoperation of a Fall with Unterfällen. */
    decision: 'Entscheidungsoperation',
    /** Tooltip of an unknown operation (raw text with „?“). */
    unknownOperation: 'Unbekannte Operation',
    /** Tooltip of a Verweis on a PCR that is not in the Stand. */
    missingPcr: 'Fehlende PCR',
    /** Text alternative of the warning symbol at a Verweis on a missing PCR. */
    missingMarker: '(fehlt)',
    /** Tooltip of the arrow (▾/▸) of an entry with children. */
    collapse: 'Zuklappen',
    expand: 'Aufklappen',
    /** Tooltip of a Lohnart that is a Verweis on its Fundstellen. */
    openWageType: 'Fundstellen der Lohnart zeigen',
    /** Tooltip of an Operationsname that is a Verweis on its PCR lines. */
    openOperation: 'PCR-Zeilen mit dieser Operation zeigen',
    /** Tag of the Fall marked by a jump from a Fundstelle (text next to the highlight, not only colour). */
    marked: 'Fundstelle',
    /** Tooltip of a Fall: the Fundstellen of all its lines, one per line. */
    sources: (refs: readonly string[]) => ['Fundstellen:', ...refs].join('\n'),
  },
  /** Querverweise in the detail column: Lohnarten- and Operations-Detailansicht (Fundstellenliste). */
  xref: {
    /** Kopfzahlen of a Lohnart. */
    wageTypeCounts: (processed: number, generated: number) =>
      `verarbeitet in ${plural(processed, 'PCR', 'PCRs')} · erzeugt in ${plural(generated, 'PCR', 'PCRs')}`,
    /** Kopfzahlen of an Operation. */
    operationCounts: (pcrs: number, lines: number) => `in ${plural(pcrs, 'PCR', 'PCRs')}, ${plural(lines, 'Zeile', 'Zeilen')}`,
    /** Zusatz of an Operation the Schema-Lupe does not know. */
    unknownOperation: 'unbekannte Operation',
    /** Abschnitt of the Operations-Detailansicht. */
    operationLines: 'PCR-Zeilen',
    /** Fixed hint: what the Fundstellen of a Lohnart leave out. */
    wageTypeHint: 'PCRs, die nur nach **** verzweigen, und ADDWT * sind nicht aufgeführt.',
    /** Abschnitte per Rolle. */
    processed: 'Verarbeitet',
    generated: 'Erzeugt',
    /** Abschnitt without Fundstellen. */
    none: 'keine',
    /** Group row: PCR name and number of lines. */
    group: (pcr: string, n: number) => `PCR ${pcr} (${n})`,
    /** Visible parts of the group row around the PCR name (Verweis). */
    groupPrefix: 'PCR',
    groupCount: (n: number) => `(${n})`,
    /** Tooltip of the PCR name of a group. */
    openPcr: 'PCR zeigen',
    /** Tooltip of a Fundstelle row. */
    openHit: 'PCR mit dem Fall dieser Zeile zeigen',
    /** Zusatz of a muted group. */
    states: {
      onlyViaDeactivated: 'nur über deaktivierte Aufrufe',
      notCalled: 'nicht aufgerufen',
    },
  },
  /** Suche in der Kopfzeile: Schemen, PCRs, Lohnarten and Operationen by name (schemas also by Kurztext). */
  search: {
    label: 'Suche',
    placeholder: 'Suchen … ( / oder Strg+K )',
    /** Lupen-Schaltfläche in a narrow window. */
    open: 'Suche öffnen',
    results: 'Suchtreffer',
    groups: {
      schemas: 'Schemen',
      pcrs: 'PCRs',
      wageTypes: 'Lohnarten',
      operations: 'Operationen',
    },
    /** Kennzeichen of a Fehlendes Objekt. */
    missing: 'fehlt',
    /** Shows the whole group. */
    more: (n: number) => `+ ${n} weitere`,
    none: 'Keine Treffer',
  },
  theme: {
    toggle: 'Farbmodus wechseln',
    light: 'Hell',
    dark: 'Dunkel',
    system: 'System',
  },
  /** Dokumentation (PROJ-6): button and dialog in the detail column, and all texts of the generated file. */
  documentation: {
    /** Button in the detail column (schema or PCR of the Stand, not in a Vergleich). */
    create: 'Dokumentation erstellen',
    dialog: {
      title: 'Dokumentation erstellen',
      description: (name: string) => `Startobjekt ${name} mit allem, was es aufruft, jedes Objekt einmal.`,
      counts: 'Enthalten',
      schemas: (n: number) => plural(n, 'Schema', 'Schemen'),
      pcrs: (n: number) => plural(n, 'PCR', 'PCRs'),
      missing: (n: number) => plural(n, 'fehlendes Objekt', 'fehlende Objekte'),
      format: 'Format',
      formats: { html: 'HTML', markdown: 'Markdown' },
      /** Switch for a Schema as Startobjekt: the document holds only the schemas. */
      withoutPcrs: 'ohne PCRs',
      cancel: 'Abbrechen',
      download: 'Herunterladen',
    },
    /** File name: `<Startobjekt>-dokumentation.<ext>`. */
    fileName: (name: string, extension: string) => `${name}-dokumentation.${extension}`,
    /** Texts inside the generated file. */
    doc: {
      title: (name: string) => `Dokumentation ${name}`,
      /** Vermerk in the Kopf of a Dokumentation from the Beispiel (PROJ-11), never from own exports. */
      exampleNote,
      startObject: 'Startobjekt',
      exports: 'Exporte',
      exportEntry: (fileName: string, date: string) => (date ? `${fileName}, Druckdatum ${date}` : `${fileName}, ohne Druckdatum`),
      counts: 'Enthalten',
      countList: (schemas: number, pcrs: number) => `${plural(schemas, 'Schema', 'Schemen')}, ${plural(pcrs, 'PCR', 'PCRs')}`,
      /** „Hinweise zum Stand“: heading at the end, and in the Kopf with the number of findings. */
      notes: 'Hinweise zum Stand',
      notesSummary: (missing: number, diagnoses: number) =>
        `${plural(missing, 'fehlendes Objekt', 'fehlende Objekte')}, ${plural(diagnoses, 'Diagnose', 'Diagnosen')}`,
      none: 'keine',
      missingObjects: 'Fehlende Objekte',
      diagnoses: 'Diagnosen',
      /** Objects of the Stand outside the Aufrufhülle of a Hauptschema (not „nicht aufgerufen“ from the Querverweise). */
      notContained: 'Im Stand, aber nicht enthalten',
      /** Between a Fehlendes Objekt and its Aufrufstellen. */
      calledFromPrefix: ', aufgerufen aus ',
      toc: 'Inhalt',
      kinds: { schema: 'Schema', pcr: 'PCR' },
      section: (kind: string, name: string) => `${kind} ${name}`,
      kind: 'Art',
      main: 'Hauptschema',
      /** Kennzeichen of an object reachable from the Hauptschemen only via deactivated calls (as in the Querverweise). */
      onlyViaDeactivated: 'nur über deaktivierte Aufrufe',
      /** After a call to a Fehlendes Objekt (no Sprungmarke). */
      missingSuffix: ' (fehlt im Stand)',
      /** After a call to a PCR left out by „ohne PCRs“ (no Sprungmarke). */
      omittedSuffix: ' (nicht enthalten)',
      /** Kopf with „ohne PCRs“. */
      pcrsLabel: 'PCRs',
      pcrsOmitted: 'ausgelassen („ohne PCRs“)',
      shortText: 'Kurztext',
      source: 'Fundstelle',
      sourceRef: (fileName: string, line: number) => `${fileName}, Zeile ${line}`,
      calledFrom: 'Aufgerufen aus',
      calledFromNone: 'keine Aufrufstelle',
      schemaLine: (schema: string, lineNo: string) => `${schema}, Zeile ${lineNo}`,
      /** After a deactivated Aufrufstelle. */
      deactivatedSuffix: ' (deaktiviert)',
      columns: {
        lineNo: 'Zeile',
        function: 'Funktion',
        par1: 'Par1',
        par2: 'Par2',
        par3: 'Par3',
        par4: 'Par4',
        text: 'Text',
        notes: 'Hinweis',
      },
      deactivated: 'deaktiviert',
      unclosed: 'Klammer nicht geschlossen',
      /** Lohnart level of a PCR-Fallbaum. */
      wageType: (wageType: string) => `Lohnart ${wageType}`,
    },
  },
} as const
