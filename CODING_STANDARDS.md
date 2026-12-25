# Coding Standards

Regeln für das Review (`/code-review`). Jede Regel braucht ein Urteil; was sich mechanisch prüfen lässt, gehört in `npm run lint` oder einen Test. Begriffe nach `GLOSSARY.md`, Druckbild nach `docs/rpdasc00-format.md`.

## Import (`src/parser/`)

**Ableitungen einmal je Objekt, nicht je Druck.** RPDASC00 druckt ein Unterschema oder eine PCR bei jedem Aufruf neu: Im echten D000 stehen 122.574 gedruckte PCR-Zeilen für 7.677 eindeutige. Alles, was aus einem Objekt abgeleitet wird (Entscheidungsbaum, Klammern, Querverweis-Index, Aufrufe), entsteht einmal auf dem zusammengeführten Objekt bzw. Stand. Prüfen: Läuft die neue Ableitung in einer Funktion, die je gedrucktem Block aufgerufen wird, und wird das Ergebnis beim Zusammenführen wieder verworfen?

**Leistung an echten Mengen messen.** Ein neuer oder geänderter Importschritt nennt im PR die Zeit von `npm run accept:real` für D000 vorher und nachher. Der synthetische Leistungstest bildet die Nachdrucke nicht vollständig ab.

## Abnahme mit echten Daten (`scripts/accept-real-ui/`)

**Neue Ansicht, neuer Eintrag im Plan.** Eine Ansicht kommt neu hinzu oder zeigt künftig andere Inhalte, zum Beispiel eine neue Detailansicht, ein neuer Abschnitt der Detailspalte oder eine neue Darstellung im Diagramm. Dann ergänzt derselbe PR `planViews` in `scripts/accept-real-ui/plan.ts` um diese Ansicht. Gezeigt wird das Objekt, das sie im Export am stärksten belastet, etwa das mit den meisten Zeilen oder Fundstellen. Der Screenshot zeigt den belasteten Teil der Ansicht, nicht den Seitenanfang: Ist die Ansicht länger als ein Bildschirm (etwa die HTML-Dokumentation), wird an die Stelle dieses Objekts gescrollt. Sonst prüft `npm run accept:real:ui` die neue Ansicht nicht mit echten Exporten. Prüfen: Rendert der Diff eine neue Ansicht, und fehlt ihr ein Eintrag in `planViews`? Zeigt der Screenshot einer langen Ansicht nur ihren Anfang statt der belasteten Stelle? Ausgenommen sind Ansichten, deren Inhalt nicht von einem echten Export abhängt (zum Beispiel Startseite und Beispiel): Dort belastet kein Export etwas.

## Bedienung

**Fokus nach der eigenen Aktion.** Verschwindet ein Bedienelement durch seine eigene Aktion (Knopf, Dialog, Abschnitt), bekommt das nächste sinnvolle Element den Fokus, nicht `body`. Sonst muss die Tastatur zurück an den Anfang. Prüfen: Wird bei einer Aktion ein Element entfernt oder ausgetauscht, das gerade den Fokus hat, und setzt der Code den Fokus neu?
