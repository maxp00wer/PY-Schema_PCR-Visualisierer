# Das Ablaufdiagramm hat ein eigenes Layout statt dagre

Das Ablaufdiagramm (PROJ-2) ordnet seine Knoten mit einem eigenen, deterministischen Layout an: von oben nach unten in Ablaufreihenfolge, Klammern als eingerückte Rahmen, `IF`-Gabelungen nebeneinander, aufgeklappte Unterschemen an der Stelle des Aufrufs. React Flow bleibt für Darstellung, Verschieben und Zoom zuständig. `@dagrejs/dagre`, das `docs/stack.md` ursprünglich als Auto-Layout vorsah, wird nicht verwendet.

Der Grund ist die Struktur der Schemen. Ein Ablaufdiagramm ist kein beliebiger Graph, sondern eine Folge mit verschachtelten Klammern. Im echten D000-Export sind das bis zu 7 Klammerebenen und bis zu 9 Ebenen aufgeklappter Unterschemen. dagre unterstützt verschachtelte Rahmen nur schwach und ordnet bei jeder Änderung den ganzen Graphen neu an. Beim Aufklappen würden Knoten deshalb springen, obwohl der aufgeklappte Knoten an seiner Bildschirmposition bleiben soll.

## Considered Options

- **dagre (bisheriger Stack):** abgelehnt. Es kann Rahmen schlecht verschachteln, und weil es bei jedem Aufklappen alles neu anordnet, springen die Knoten.
- **ELK (elkjs):** abgelehnt. Es kann hierarchische Layouts, ist aber groß, arbeitet asynchron und bleibt global. Die Struktur ist hier so regelmäßig, dass ein eigenes Layout einfacher und vorhersagbar ist.

## Consequences

- Das Layout ist reines TypeScript ohne React und lässt sich mit Unit-Tests prüfen: gleiche Eingabe, gleiche Positionen.
- Aufklappen verschiebt nur, was unterhalb der aufgeklappten Stelle liegt.
- Andere Diagramme (z. B. später im Diff) können das Layout nutzen oder sich bewusst für ein anderes entscheiden.
