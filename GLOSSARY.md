# Schema-Lupe

Begriffe rund um SAP-HCM-Abrechnungsschemen und Personalrechenregeln, wie sie die Schema-Lupe einliest, darstellt und vergleicht.

## Einlesen

**Export**:
Eine einzelne Textdatei mit der Ausgabe von Report RPDASC00, in der Download-Variante „unkonvertiert“.
_Avoid_: Datei (als Fachbegriff), Upload, Dump

**Beispiel**:
Mitgelieferte, frei erfundene Exporte, mit denen man die Schema-Lupe ohne eigenen Export ausprobiert, auf Wunsch samt Vergleich. Ein Beispiel wird nie mit eigenen Exporten zu einem Stand zusammengeführt: Eine eigene Datei ersetzt es.
_Avoid_: Demo, Testdaten, Muster

**Download-Variante**:
Die Form, in der die SAP GUI die RPDASC00-Liste gespeichert hat: „unkonvertiert“ (festbreitig) oder „Text mit Tabulatoren“. Nur „unkonvertiert“ wird eingelesen, „Text mit Tabulatoren“ wird abgelehnt (ADR 0002).
_Avoid_: Format, Dateityp

**Stand**:
Die Gesamtheit der Schemen und PCRs, die aus einem oder mehreren Exporten zusammengeführt wurde. Er ist die Einheit, die angezeigt und später verglichen wird.
_Avoid_: Projekt, Arbeitsbereich, Snapshot, Version

**Diagnose**:
Ein Befund beim Einlesen, der auf eine Stelle im Export zeigt: unbekannte Zeile, Konflikt, fehlendes Objekt oder Fall ohne Elternfall.
_Avoid_: Fehler (als Oberbegriff), Warnung, Log

**Konflikt**:
Ein Objekt kommt im Stand mehrfach mit abweichendem Inhalt vor. Das zuerst gelesene Vorkommen gilt. Bei einer PCR wird je ESG verglichen: Nur dieselbe ESG mit abweichenden Zeilen ist ein Konflikt, eine neue ESG ergänzt die PCR um einen Zweig.
_Avoid_: Duplikat (identische Wiederholungen sind normal und kein Konflikt; ebenso wenig die ESG-Blöcke einer PCR)

**Fehlendes Objekt**:
Ein Schema oder eine PCR, das bzw. die im Stand aufgerufen wird, deren Inhalt aber in keinem Export steht.
_Avoid_: unbekanntes Objekt, toter Link

**Fundstelle**:
Die Position einer Zeile in ihrem Export: Export plus Zeilennummer in der Datei. In einem Querverweis ist jeder Eintrag eine Fundstelle, bei Lohnarten zusammen mit ihrer Rolle.
_Avoid_: Quelle, Position, Ort, Verarbeitungsstelle

## Schemen

**Schema**:
Eine benannte, geordnete Folge von Schemazeilen (4-stelliger Name, z. B. `D000`), die den Ablauf der Abrechnung steuert.
_Avoid_: Abrechnungsschema (nur als Langform), Programm

**Hauptschema**:
Ein Schema, das von keiner Schemazeile im Stand aufgerufen wird. Es ist ein Einstiegspunkt der Abrechnung. Ein Stand kann mehrere haben.
_Avoid_: Root-Schema, Top-Schema, Wurzel

**Unterschema**:
Ein Schema in der Rolle des Aufgerufenen, also eines, das aus einer Schemazeile eines anderen Schemas heraus aufgerufen wird (z. B. per `COPY`). Es ist kein eigener Objekttyp.
_Avoid_: Subschema, Teilschema

**Schemazeile**:
Eine Zeile eines Schemas mit Zeilennummer, Funktion, Parametern 1–4, Ausführungskennzeichen und Text.
_Avoid_: Schritt, Befehl, Anweisung

**Funktion**:
Der Befehl einer Schemazeile (z. B. `COPY`, `PIT`, `BLOCK`, `COM`), der festlegt, was die Zeile tut.
_Avoid_: Operation (das ist ein PCR-Begriff), Befehl

**Parameter**:
Eines der vier Argumentfelder (Par1–Par4) einer Schemazeile, z. B. der Name einer aufgerufenen PCR.
_Avoid_: Argument

**Klammer**:
Ein Paar zusammengehöriger Schemazeilen, das andere Schemazeilen umschließt: `BLOCK BEG`/`END`, `IF`/`ELSE`/`ENDIF`, `LPBEG`/`LPEND`.
_Avoid_: Scope, Ebene, Abschnitt

**Deaktivierte Schemazeile**:
Eine Schemazeile mit `*` im Ausführungskennzeichen (Spalte D). Ihre Funktion wird bei der Abrechnung nicht ausgeführt.
_Avoid_: auskommentiert, inaktiv, gelöscht

## Personalrechenregeln

**PCR**:
Eine Personalrechenregel, identifiziert durch ihren bis zu 4-stelligen Namen (z. B. `X013`, `XW3`). Sie ist ein Entscheidungsbaum aus ESG, Lohnart, Variablenargument und Operationen.
_Avoid_: Regel, Rechenregel, Zyklus, Cycle

**ESG**:
Mitarbeiterkreisgruppierung für die PCR, die oberste Verzweigung einer PCR (`*` = alle). RPDASC00 druckt jede ESG einer PCR als eigenen Block.
_Avoid_: ABART, Mitarbeiterkreis

**Lohnart**:
Ein 4-stelliger Lohnartenschlüssel (z. B. `/101`, `M100`), nach dem eine PCR verzweigt oder den eine Operation liest bzw. schreibt.
_Avoid_: Wage Type, LGART, Lohnartenschlüssel (nur als Langform)

**Variablenargument**:
Der Schlüssel aus den Ergebnissen der Entscheidungsoperationen, nach dem eine PCR unterhalb von ESG und Lohnart verzweigt.
_Avoid_: VARGT, Var.Arg., Schlüssel

**Entscheidungsoperation**:
Eine Operation, deren Ergebnis bestimmt, wie die PCR weiter verzweigt (z. B. `VWTCL 71`, `AMT?0`, `CMPER`, `PPPAR E`). Sie ist die letzte Operation vor der Verzweigung.
_Avoid_: Bedingung, Abfrage, Vergleich

**Ergebnis**:
Ein Wert, den eine Entscheidungsoperation liefert (z. B. `1`, `=`, `Y`, `/108`). Das Variablenargument ist die Folge der Ergebnisse von oben nach unten. `*` steht für „sonst“: Der Zweig gilt für jedes Ergebnis, das keinen eigenen Zweig hat.
_Avoid_: Wert (allein), Ausprägung, Rückgabe

**Fall**:
Eine Stelle im Entscheidungsbaum einer PCR mit gleicher ESG, Lohnart und gleichem Variablenargument, samt ihrer Operationsfolge (inklusive Folgezeilen). Endet sie mit einer Entscheidungsoperation, hat sie je Ergebnis einen Unterfall.
_Avoid_: Knoten (das ist ein Diagrammbegriff), Zweig (das ist der ESG-Zweig), Regelzeile

**Fall ohne Elternfall**:
Ein Fall, dessen Variablenargument ohne das letzte Ergebnis zu keinem Fall derselben ESG und Lohnart gehört. Er wird unter dem nächsten vorhandenen Vorfahren gezeigt und als Diagnose gemeldet.
_Avoid_: Waise, verwaister Fall

**Folgezeile**:
Eine PCR-Zeile, die die Operationen der vorigen Zeile mit gleicher ESG, Lohnart und gleichem Variablenargument fortsetzt (Folgenummer `1`, `2`, `A` …). Beide Zeilen zusammen ergeben eine einzige Folge von Operationen.
_Avoid_: Fortsetzungszeile, zweite Zeile

**Operation**:
Ein einzelner Befehl innerhalb einer PCR-Zeile (z. B. `ADDWT`, `ELIMI`, `VAKEY`), optional mit Operanden.
_Avoid_: Funktion (das ist ein Schemabegriff), Befehl

**Unbekannte Operation**:
Ein Operationsfeld einer PCR-Zeile, dessen Operation die Schema-Lupe nicht kennt. Es bleibt im Rohtext erhalten.
_Avoid_: ungültige Operation, Kundenoperation

**Verarbeitete Lohnart**:
Eine Lohnart, nach der eine PCR ausdrücklich verzweigt, die also von der PCR bearbeitet wird. `****` („alle Lohnarten“) ist keine Lohnart: Eine PCR, die nur nach `****` verzweigt, verarbeitet keine bestimmte Lohnart.
_Avoid_: Eingangslohnart, Input

**Erzeugte Lohnart**:
Eine Lohnart, die eine Operation einer PCR ausdrücklich als Operanden in eine Ergebnistabelle schreibt (z. B. `ADDWT /101`). `ADDWT *` schreibt die gerade bearbeitete Lohnart und erzeugt keine bestimmte Lohnart.
_Avoid_: Ausgangslohnart, Output, Ziellohnart

**Rolle**:
Wie eine Lohnart an einer Fundstelle vorkommt: verarbeitet oder erzeugt. Eine PCR-Zeile kann dieselbe Lohnart in beiden Rollen haben.
_Avoid_: Typ, Richtung

## Beziehungen

**Aufruf**:
Ein Verweis von einer Schemazeile oder einer PCR auf ein anderes Schema oder eine andere PCR. Das sind Schemazeile → Schema, Schemazeile → PCR sowie PCR → PCR per `PCY`/`GCY`. Bei `PCY`/`GCY` ist die aufgerufene PCR nur Stelle 5–8 des Operationsfelds (ohne Leerzeichen am Ende); Kennzeichen (Stelle 4) und Zusatzzeichen (Stelle 9) bleiben nur im Rohtext.
_Avoid_: Link, Referenz, Call

**Aufrufstelle**:
Die Schemazeile oder PCR-Zeile, aus der ein Aufruf kommt. Ein Objekt hat so viele Aufrufstellen, wie es Aufrufe darauf gibt, aber oft weit mehr Aufrufpfade.
_Avoid_: Aufrufer (unklar, ob Objekt oder Zeile), Call Site, Verwendung

**Deaktivierter Aufruf**:
Ein Aufruf aus einer deaktivierten Schemazeile. Das aufgerufene Objekt bleibt Teil des Stands.
_Avoid_: toter Aufruf, inaktiver Link

**Querverweis**:
Die Rückrichtung einer Beziehung: wo ein Schema, eine PCR, eine Lohnart oder eine Operation im Stand vorkommt.
_Avoid_: Where-used, Verwendungsnachweis (nur als Langform)

## Darstellung

**Ablaufdiagramm**:
Die Darstellung eines Schemas als Folge seiner Schemazeilen in Ausführungsreihenfolge. Klammern erscheinen als Gabelungen bzw. Rahmen.
_Avoid_: Graph, Flowchart, Schemabaum

**PCR-Aufrufbaum**:
Die Darstellung einer PCR mit den PCRs, die sie per `PCY`/`GCY` aufruft, und deren Aufrufen.
_Avoid_: PCR-Graph, Zyklusbaum

**PCR-Ansicht**:
Die lesbare Darstellung einer PCR in der Detailspalte: je ESG-Zweig und Lohnart ein eingerückter Baum ihrer Fälle mit Ergebnissen und Operationen. Daneben bleiben die Rohzeilen abrufbar.
_Avoid_: PCR-Detail, Regelansicht, PE02-Ansicht

**Aufklappen**:
Im Diagramm den Inhalt eines aufgerufenen Objekts an der Stelle des Aufrufs einblenden: die Schemazeilen eines Unterschemas bzw. die von einer PCR aufgerufenen PCRs.
_Avoid_: Expandieren, Öffnen, Drill-down

**Aufrufpfad**:
Die Kette der Aufrufe von der Wurzel eines Diagramms bis zu einer Stelle darin. Dasselbe Objekt kann über mehrere Aufrufpfade erscheinen, und jedes Vorkommen wird für sich auf- und zugeklappt.
_Avoid_: Stack, Pfad (allein)

**Rekursiver Aufruf**:
Ein Aufruf eines Objekts, das schon im eigenen Aufrufpfad steht, z. B. eine PCR, die sich per `GCY` selbst aufruft. An dieser Stelle lässt es sich nicht aufklappen.
_Avoid_: Zyklus, Schleife (das ist `LPBEG`/`LPEND`)

## Vergleich

**Vergleich**:
Die Gegenüberstellung zweier Stände mit fester Richtung: Was hat sich vom Ausgangsstand zum Vergleichsstand verändert? Verglichen wird der Inhalt der Schemen und PCRs. Kopfzeile, Fundstellen, Druckreihenfolge, inhaltsgleiche Wiederholungen und die Aufteilung auf Exporte sind nie ein Unterschied.
_Avoid_: Diff, Delta, Abgleich

**Ausgangsstand**:
Der Stand, von dem der Vergleich ausgeht, z. B. der SAP-Standard oder der Stand vor einem Support Package. „Neu“ und „entfernt“ beziehen sich immer auf ihn.
_Avoid_: Basis, alter Stand, links

**Vergleichsstand**:
Der Stand, der gegen den Ausgangsstand verglichen wird, z. B. das Kundenschema oder der Stand nach einem Support Package.
_Avoid_: Zielstand, neuer Stand, rechts

**Neu**:
Ein Objekt oder Fall, das bzw. der nur im Vergleichsstand vorkommt, sofern es nicht als nicht vergleichbar gilt.
_Avoid_: hinzugefügt, angelegt

**Entfernt**:
Ein Objekt oder Fall, das bzw. der im Ausgangsstand vorkommt und im Vergleichsstand weder enthalten ist noch aufgerufen wird, sofern es nicht als nicht vergleichbar gilt.
_Avoid_: gelöscht, fehlt (das ist das Fehlende Objekt)

**Geändert**:
Ein Objekt oder Fall, das bzw. der in beiden Ständen vorkommt, dessen Inhalt aber abweicht. Ein geändertes Ausführungskennzeichen (aktiviert ↔ deaktiviert) ist immer eine Änderung. Eine Schemazeile bleibt nur dann dieselbe, geänderte Zeile, wenn ihre Funktion gleich bleibt. Mit anderer Funktion ist sie entfernt und eine neue kommt hinzu. Ein Objekt ist nur geändert, wenn seine eigenen Zeilen bzw. Fälle abweichen, nicht wegen Änderungen in aufgerufenen Objekten.
_Avoid_: modifiziert, anders

**Nicht vergleichbar**:
Ein Objekt, das in einem der beiden Stände nur als Fehlendes Objekt vorkommt (es wird aufgerufen, sein Inhalt steht aber in keinem Export). Ebenso ein Objekt, das nur in einem Stand vorkommt und dort ausschließlich aus nicht vergleichbaren Objekten aufgerufen wird. So setzt es sich den Aufrufbaum hinunter fort. Hat ein Objekt, das nur in einem Stand vorkommt, dort gar keinen erkannten Aufrufer, ist es nicht vergleichbar, wenn der andere Stand Fehlende Objekte hat (dieser Export ist nachweislich unvollständig); ist der andere Stand vollständig, ist es entfernt bzw. neu. Ein nicht vergleichbares Objekt ist ausdrücklich weder „entfernt“ noch „neu“: Der Export ist nur kleiner.
_Avoid_: unbekannt, entfernt

**Änderungsliste**:
Die Liste aller Objekte eines Vergleichs, die neu, entfernt, geändert oder nicht vergleichbar sind.
_Avoid_: Diff-Liste, Changelog, Protokoll

**Zuordnung**:
Welches Objekt im Ausgangsstand zu welchem im Vergleichsstand gehört. Automatisch über gleichen Namen und gleiche Art (Schema zu Schema, PCR zu PCR); zusätzlich kann der Nutzer zwei Objekte derselben Art manuell zuordnen, z. B. `D000` zu `ZD00`. Eine manuelle Zuordnung ersetzt keine Zuordnung über den Namen.
_Avoid_: Mapping, Paarung, Gegenüberstellung (das ist die Ansicht)

**Gegenüberstellung**:
Die Ansicht eines zugeordneten Paares: die Schemazeilen bzw. Fälle beider Stände ausgerichtet nebeneinander (schmal: untereinander), Abweichungen hervorgehoben.
_Avoid_: Diff-Ansicht, Vergleichsansicht, Zuordnung (das ist die Paarung)

**Nur Text**:
Eine Änderung, bei der nur der Text einer Schemazeile bzw. der Kommentar einer PCR-Zeile abweicht. Sie ist eine Änderung, lässt sich aber ausblenden.
_Avoid_: kosmetisch, Kommentaränderung

**Änderungen darunter**:
Hinweis an einem Aufruf: Im Aufrufbaum des aufgerufenen Objekts ist etwas neu, entfernt oder geändert. Das aufrufende Objekt selbst ist deshalb nicht geändert.
_Avoid_: indirekt geändert, betroffen

## Dokumentation

**Dokumentation**:
Eine Datei, die die Schema-Lupe aus einem Stand erzeugt, damit man Schemen und PCRs ohne die Schema-Lupe lesen kann, z. B. für Projektdoku und Übergaben. Sie enthält ein Startobjekt und alles, was es aufruft, jedes Objekt einmal. Der Export (die RPDASC00-Datei) ist ihre Eingabe, nicht ihr Ergebnis.
_Avoid_: Export (das ist die eingelesene RPDASC00-Datei), Bericht, Report, Ausdruck, Download

**Startobjekt**:
Das Schema oder die PCR, mit dem eine Dokumentation beginnt. Die Dokumentation enthält es und alle Objekte, die davon aus aufgerufen werden.
_Avoid_: Wurzel (das ist der Begriff des Diagramms), Auswahl
