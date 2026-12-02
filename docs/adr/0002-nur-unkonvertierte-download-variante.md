# Nur die Download-Variante „unkonvertiert“ wird eingelesen

Die Schema-Lupe liest RPDASC00-Exporte nur in der Download-Variante „unkonvertiert“ (festbreitig) ein. Erkennt der Import einen Export als „Text mit Tabulatoren“, lehnt er ihn mit dem Hinweis ab, die Liste in der SAP GUI erneut als „unkonvertiert“ zu speichern. Das ersetzt die ursprüngliche Entscheidung aus PROJ-1, beide Varianten zu unterstützen.

Grund ist die Abnahme mit echten Exporten: Die SAP GUI wandelt die Liste beim Speichern als „Text mit Tabulatoren“ verlustbehaftet um. Danach lässt sich der Inhalt nicht mehr verlässlich zurückgewinnen:

- Leere Felder am Zeilenende fallen weg, z. B. `D000⇥038⇥BLOCK⇥END`.
- Spalten, die in der ganzen Datei leer sind, verschwinden ganz. Wie viele Felder eine Zeile hat, hängt deshalb vom Inhalt der Datei ab (beobachtet: 10 bzw. 6).
- Bindestriche in Texten und Kommentaren werden zu Tabulatoren (`--> ZTBAU` wird `⇥⇥⇥⇥> ZTBAU`).
- Das Ausführungskennzeichen landet je nach Datei an einer anderen Stelle. Deaktivierte Schemazeilen sind dann nicht mehr sicher erkennbar.

Die unkonvertierte Variante gibt das Druckbild von RPDASC00 Zeichen für Zeichen wieder und enthält alles, was die Schema-Lupe braucht.

## Considered Options

- **Beide Varianten einlesen (bisherige Entscheidung):** abgelehnt. Die Tab-Variante kann den Inhalt nicht zuverlässig wiedergeben. Ein Import, der dabei still falsche Ergebnisse liefert (fehlende Deaktivierungen, falsche Klammern), ist schlimmer als eine klare Ablehnung.
- **Tab-Variante „nach bestem Bemühen“ mit Warnung einlesen:** abgelehnt. Das bedeutet dauerhaft Aufwand für Heuristiken, und das Ergebnis wäre trotzdem nicht vertrauenswürdig. Ein PY-Berater kann den Export in Sekunden neu speichern.

## Consequences

- Beim Ablehnen nennt der Import den genauen Weg in der SAP GUI (Liste → Exportieren/Sichern → „unkonvertiert“).
- Testdaten und Fixtures gibt es nur noch für die unkonvertierte Variante.
- Weitere Importformate (PROJ-8) sind davon nicht berührt.
