# Die Dokumentation ist eine Tabelle je Objekt, jedes Objekt einmal, ohne Bild

Die Dokumentation (PROJ-6) enthält ein Startobjekt und alles, was es aufruft, jedes Objekt **einmal** und in einem eigenen Abschnitt. Ein Schema erscheint als eingerückte Tabelle seiner Schemazeilen, in der Klammern an der Einrückung erkennbar sind. Eine PCR erscheint als Baum ihrer Fälle. Aufrufe führen per Sprungmarke zum Abschnitt des Aufgerufenen, jedes Objekt hat „Aufgerufen aus“ (ADR 0004). HTML und Markdown entstehen aus demselben Inhalt. Die Erzeugung liest nur den Stand, nie den Export (ADR 0001), und ist ohne Erzeugungszeitpunkt byte-gleich wiederholbar.

Der Grund ist die Größe. Im echten D000-Export ist das Hauptschema aufgeklappt 19.470 Zeilen lang, ein Schema hat bis zu 183 Zeilen, Klammern sind bis zu 7 Ebenen tief. Die Dokumentation von `D000` hat so rund 276 Seiten, die eines kleinen Unterschemas wie `DAW0` rund 5.

## Considered Options

- **Bild des Ablaufdiagramms:** abgelehnt. Bei bis zu 183 Zeilen ist es auf A4 nicht lesbar, nicht durchsuchbar und nicht kopierbar.
- **Aufgeklapptes Diagramm als Text:** abgelehnt. Dasselbe Objekt stünde bei jedem Aufrufpfad erneut, im echten Export bei `D936` 65.208-mal.
- **Mermaid oder ein anderes Diagramm in der HTML-Datei:** abgelehnt. Es braucht JavaScript, das die Datei laden müsste, und die Klammertiefe 7 ist darin schlecht lesbar. Die Datei soll ohne Netz und ohne Skripte funktionieren.

## Consequences

- Wer den Ablauf sehen will, nutzt dafür das Diagramm der App. Die Dokumentation ist zum Lesen, Suchen und Kopieren da.
- Die Dokumentation eines Vergleichs (PROJ-10) braucht ein eigenes Layout und baut auf dieser Struktur auf.
- Ein Lohnarten- oder Operationen-Verzeichnis gehört nicht dazu (im echten D000 986 Lohnarten, `ADDWT` mit 2.561 Fundstellen). Wer es will, braucht ein eigenes Feature.
