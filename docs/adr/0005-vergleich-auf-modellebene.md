# Der Vergleich arbeitet auf dem Modell, nicht auf dem Export-Text

Der Vergleich zweier Stände (PROJ-5) vergleicht das Modell aus dem Import (ADR 0001), nicht die Exporte als Text. Schemazeilen eines Schemas werden **nach Inhalt ausgerichtet** (Funktion, Parameter, Ausführungskennzeichen, Text), wie bei einem Text-Diff. Die gedruckte Zeilennummer wird angezeigt, ist aber kein Schlüssel. PCRs werden **je Fall** verglichen, Schlüssel ist ESG + Lohnart + Variablenargument. Objekte werden über Namen und Art **zugeordnet**. Eine manuelle Zuordnung (z. B. `D000` ↔ `ZD00`) kommt zusätzlich dazu und ersetzt die Namenszuordnung nicht.

Ein Text-Diff der Exporte würde Rauschen als Änderung melden: Kopfzeilen mit Datum, die Druckreihenfolge, Wiederholungen mehrfach aufgerufener Objekte und die Aufteilung auf mehrere Exporte. Außerdem zeigt er eine PCR nur als Zeilen, nicht als Fälle.

## Considered Options

- **Text-Diff der Exporte:** abgelehnt, wegen des Rauschens oben. Zudem würde eine Änderung der Aufteilung auf Folgezeilen als Änderung erscheinen.
- **Schemazeilen über die Zeilennummer zuordnen:** abgelehnt. Nummeriert SAP beim Einfügen die folgenden Zeilen neu, gelten sonst alle folgenden Zeilen als geändert. Die Ausrichtung nach Inhalt funktioniert in beiden Fällen.
- **Automatische Zuordnung nach Namensmuster** (`Z` statt `D`/`X`): abgelehnt. Jeder Kunde benennt seine Kopien anders, eine solche Regel wäre geraten.
- **Manuelle Zuordnung ersetzt die Namenszuordnung:** abgelehnt. Enthält der Vergleichsstand sowohl `D000` als auch `ZD00`, stünde `D000` sonst ohne Partner da und erschiene fälschlich als „neu“.

## Consequences

- Eine Schemazeile mit anderer Funktion an derselben Stelle gilt als entfernt plus neu, nicht als geändert.
- In der Änderungsliste gilt nur die Namenszuordnung. Diagramm und Gegenüberstellung vergleichen ein Objekt gegen seinen Partner über den Namen und, wenn es keinen gibt, gegen seinen manuellen Partner.
- Fehlt dem Modell etwas für den Vergleich, wird es im Import ergänzt (ADR 0001).
- **Offen:** Ob SAP Schemazeilen beim Einfügen neu nummeriert, ist an echten Exporten noch nicht geprüft. Sobald ein echtes Paar vorliegt, kommt das Ergebnis nach `docs/rpdasc00-format.md`.
