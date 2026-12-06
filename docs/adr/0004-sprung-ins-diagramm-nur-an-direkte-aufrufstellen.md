# Querverweise springen nur an die direkten Aufrufstellen

Querverweise (PROJ-4) führen nicht zur Stelle im aufgeklappten Hauptschema. Sie führen zu den **direkten Aufrufstellen** eines Objekts. Ein Klick auf eine aufrufende Schemazeile macht deren Schema zur Diagrammwurzel und markiert die Zeile. Ein Klick auf eine aufrufende PCR-Zeile zeigt die aufrufende PCR. Weiter nach oben geht es über deren „Aufgerufen aus“, Stufe für Stufe.

Der Grund ist die Zahl der Aufrufpfade. Im echten D000-Export erreicht man eine PCR vom Hauptschema aus über einen Median von 12 Aufrufpfaden, p90 sind 78, und `D936` hat 65.208. Das liegt an mehrfach aufgerufenen Unterschemen (`DGD0` 11-mal, `DLA0` 10-mal) und an PCR-Ketten bis Tiefe 7. Direkte Aufrufstellen hat eine PCR dagegen im Median 1, höchstens 29.

## Considered Options

- **Alle Aufrufpfade auflisten und einen davon im Hauptschema aufklappen:** abgelehnt. Die Liste wäre für viele PCRs unbrauchbar lang.
- **Automatisch entlang des ersten Aufrufpfads aufklappen:** abgelehnt. Welcher Pfad gezeigt wird, wäre willkürlich, und bei bis zu 8 COPY-Ebenen plus 7 PCR-Ebenen verliert man im Diagramm die Orientierung.

## Consequences

- Wer den ganzen Weg von D000 bis zu einer PCR sehen will, klickt sich über „Aufgerufen aus“ hoch oder klappt das Hauptschema selbst auf.
- Weil jedes Wurzelschema seine Zeilen immer zeigt, braucht ein Sprung an eine Schemazeile kein Aufklappen.
