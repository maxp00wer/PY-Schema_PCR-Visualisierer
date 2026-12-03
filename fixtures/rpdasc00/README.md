# Testdaten: RPDASC00-Exporte

Hier liegen die Eingabedateien für Parser- und E2E-Tests.

**Format:** Ausgabe von Report RPDASC00 (Druck von Schemen und Rechenregeln), in der SAP GUI gespeichert über
*Liste → Exportieren → Lokale Datei → unkonvertiert* (.txt).

**Regeln (öffentliches Repo):**
- Nie echte Kundenschemen einchecken, auch nicht ohne Personaldaten. Kundenschemen sind geistiges Eigentum des Kunden.
- Nur synthetische oder anonymisierte Dateien. Aus dem SAP-Standard nur kurze Auszüge, die zum Testen einer Parser-Regel nötig sind.
- Dateiname beschreibt den Inhalt, z. B. `d000-excerpt.txt`, `synthetic-subschema-nesting.txt`.

## Aufbau

- Alle Dateien sind **synthetisch** (Schemen `ZT..`, PCRs `Z...`), erzeugt nach dem Druckbild in `docs/rpdasc00-format.md`.
- Eingelesen wird nur die Download-Variante „unkonvertiert“ (ADR 0002). Namensschema: `<fall>.fixed.txt`.
- Das Druckbild (Spalten, ESG-Blöcke, kurze Zeilen, `PCY`/`GCY`-Operand) steht in [`docs/rpdasc00-format.md`](../../docs/rpdasc00-format.md). Neue Fixtures folgen dieser Referenz.
- Echte Exporte gehören nach `fixtures/private/` (gitignored, nie committen) und werden mit `npm run accept:real` geprüft.
- `tab-variant-6-fields.txt` ist das Ablehnungs-Fixture für „Text mit Tabulatoren“ (Ablehnungsgrund `tab-variant`).
- Die übrigen Dateien ohne Variante sind Negativfälle für die Ablehnung `not-recognized`.

| Datei | Inhalt |
|---|---|
| `single-schema.fixed.txt` | ein Schema `ZT00` mit Kopfzeile, Trennlinien, Leerzeilen, `COM`, `**`, Zeile ohne Funktion, deaktivierter Zeile |
| `unknown-line.fixed.txt` | Schema mit einer Zeile, die in kein Raster passt (Diagnose „unbekannte Zeile“ in Zeile 4) |
| `single-schema-crlf.fixed.txt` | wie `single-schema`, Zeilenenden CRLF |
| `single-schema-windows-1252.fixed.txt` | wie `single-schema`, Kodierung Windows-1252 (Umlaute) |
| `pcr-lines.fixed.txt` | Schema `ZT10` mit PCR-Blöcken: `ZP01` (D-Zeile, Folgenummern, Kommentar am Zeilenende, Operanden mit `=`/`?`/`&`, `ADDWTE`, zweimal identisch gedruckt), `>ABH` (ESG `*` und `A`, Zeilentyp `Z`), `=AW;` (Zeilentyp `P`), `ZP03` (unbekannte Operation `QQQ12` in Zeile 22) |
| `subschema-nesting.fixed.txt` | Hauptschema `ZT10` mit inline `COPY ZT11`, darin verschachtelt `COPY ZT12`, Rückkehr in `ZT11` und `ZT10`, deaktiviertes `COPY ZT13` (mit gedrucktem Block) |
| `missing-schema.fixed.txt` | `ZT20` ruft `ZT29` zweimal per `COPY` (einmal deaktiviert), `ZT29` steht in keinem Export |
| `two-main-schemas.fixed.txt` | zwei Hauptschemen `ZT30` (mit Unterschema `ZT31`) und `ZT40`, mit zweiter Kopfzeile (Seite 2) |
| `brackets.fixed.txt` | `ZT50` mit verschachtelten Klammern `BLOCK` > `IF`/`ELSE`/`ENDIF` > `LPBEG`/`LPEND` und deaktiviertem `BLOCK BEG`; `ZT51` mit offenem `BLOCK BEG` und `ENDIF` ohne Anfang |
| `brackets-deactivated-start.fixed.txt` | aktive Klammerenden zu deaktivierten Anfängen (SAP-Standard): `ZT52` deaktiviertes `IF`/`ELSE` mit aktivem inneren `IF`/`ENDIF` und aktivem äußeren `ENDIF` (0 Diagnosen, innere Klammer 005–007), `ZT53` deaktiviertes `IF` mit aktivem `ENDIF`, `ZT54` deaktiviertes `BLOCK BEG`/`LPBEG` mit aktivem `LPEND`/`BLOCK END`; `ZT55` zusätzlich `ENDIF` ohne Anfang (Zeile 31) und offenes aktives `IF` (Zeile 32) mit Diagnose |
| `pcr-calls.fixed.txt` | `ZT60` mit PCR-Aufrufen: `PIT ZP60` mit Block (darin `PCY ZP61`, Block `ZP61` folgt), Kundenfunktion `ZKUN` mit `ZP62` in Par2 und Block (darin `GCY ZP65`, fehlt), `ARPRV` mit `ZP63` in Par3 ohne Block (fehlt), deaktiviertes `ACTIO ZP64` mit Block, `PIT ZP69` ohne Block zweimal (einmal deaktiviert, fehlt) |
| `pcr-call-operand.fixed.txt` | `ZT66` ruft `ZQ01` mit `PCY`/`GCY`-Operanden aus Kennzeichen und Zusatzzeichen: `GCY X312*`, `PCY DV25A` (Zeile 6), `GCYGD005B`, `GCYGDS35` (7), `PCY XW13`, `GCY DPP1` (8), kurzer Name `PCY XW3` (9); Blöcke `X312`, `DV25`, `DS35` folgen, `D005`, `XW13`, `DPP1`, `XW3` fehlen |
| `pcr-calls-more.fixed.txt` | zweiter Export zu `pcr-calls`: `ZT61` ruft `ZP62` (identisch erneut gedruckt), danach Block `ZP65` (ergänzt das fehlende Objekt) |
| `merge-base.fixed.txt` | Schema `ZT60` mit `PIT ZM01` und PCR-Block `ZM01` (Grundlage der Zusammenführung) |
| `merge-identical.fixed.txt` | neues Schema `ZT61`, dazu `ZT60` und `ZM01` inhaltsgleich zu `merge-base`, aber in anderen Zeilen |
| `merge-conflict.fixed.txt` | `ZT60` (Text in Zeile `003`) und `ZM01` (letzte Zeile) abweichend von `merge-base` → zwei Konflikte |
| `missing-schema-reload.fixed.txt` | das in `missing-schema` fehlende Unterschema `ZT29` zum Nachladen |
| `xref-index.fixed.txt` | `ZT70` für den Querverweis-Index: `ZP70` aktiv gerufen (`ADDWT1000`, `ADDWTE****`, Lohnart `1000`, unbekannte Operation `ZZZ99`, `ADDWT*`), `ZP71` nur über deaktiviertes `ACTIO` (Lohnart `2000`, `SUBWT2001`, `PCY ZP73`), `ZP73` (`ADDNA/101`), `ZP72` deaktiviert und zusätzlich aktiv gerufen (`ZZZ99`) |
| `realistic.fixed.txt` | mittelgroßes „realistisches“ Schema für E2E: Hauptschemen `ZRAB` (Unterschemen `ZRIN`, `ZRBR`, `ZRNE`, `ZRAU`, zwei Seiten) und `ZRZT`, 11 PCRs (`ZR01`…`ZR40`, `PCY`/`GCY`, ESG-Varianten, identisch wiederholtes `ZR10`), je eine Diagnose jeder Art: unbekannte Zeile (60), unbekannte Operation `QQQ99` (27), Konflikt `ZR20` (38/45), fehlende Objekte `ZR29` und `ZRUE`, offenes `LPBEG` (43) |
| `schema-repeat.fixed.txt` | `ZT80` ruft `ZT81` zweimal per `COPY` (beide Male inline identisch gedruckt, darin `PIT ZP80` mit 19 Zeichen langer PCR-Zeile `ZP80*****         D`) und `ZT82` zweimal (zweiter Druck mit anderem Text in `001`: Konflikt 18/21) |
| `standard-operations.fixed.txt` | `ZT90` mit `ZS01` (internationale Standard-Operationen `TABLE`, `VARGB`, `VARST`, `PAYTP`, `TFLAG`, `CMPER`, `VALEN`, `VAOFF`, `SETIN`, `APPL`, `ADXIT`, `RE510` (Zeile 7 mit Zeilentyp `P`, Operand `PG-1`) und weitere, längster Treffer `ADDWTS`/`ADDWTE`/`ADDWT`) und `ZS02` (deutsche Operationen `DST`, `DAV`, `DSVZR`, `DSVZV`, `DBAU`, `DSVS`, Kommentar mit `"` in Zeile 13, Kommentar mit Leerzeichen in Zeile 14, unbekannte Operation `QQQ12` in Zeile 15) |
| `esg-blocks.fixed.txt` | `ZTE0` ruft `ZE01` zweimal; `ZE01` wird jedes Mal als vier ESG-Blöcke `*`, `1`, `2`, `3` gedruckt, getrennt durch Strichlinien (eine PCR mit vier Zweigen, zwei Fundstellen 6/16, kein Konflikt; `PCY ZE03` in ESG `1`, unbekannte Operation `QQQ12` nur einmal in Zeile 14). `ZE02` mit ESG `1` und `2` zweimal gedruckt, ESG `1` beim zweiten Mal abweichend: genau ein Konflikt 26/30 |
| `esg-blocks-more.fixed.txt` | zweiter Export zu `esg-blocks`: `ZE01` mit ESG `*` inhaltsgleich (Vorkommen), neuer ESG `4` mit `PCY ZE04` (ergänzt den Zweig, `ZE04` fehlt) und abweichender ESG `2` (Konflikt 12/10) |
| `esg-reprint.fixed.txt` | `ZTR0` mit direkt hintereinander gedruckten PCRs (nur Strichlinie oder Seitenwechsel dazwischen): `ZR01` ein ESG zweimal identisch (Fundstellen 6/9, unbekannte Operation `QQQ12` nur in Zeile 7), `ZR02` ein ESG erneut abweichend (genau ein Konflikt 12/14), `ZR03` ESG `*` und `1`, danach nur `1` erneut (Fundstellen 16/20), `ZR04` ein ESG-Block über einen Seitenwechsel fortgesetzt (ein Druck, Folgenummern steigen), `ZR05` erneuter Druck nach Seitenwechsel (Fundstellen 30/37) |
| `short-pcr-lines.fixed.txt` | `ZT96` mit PCR-Zeilen außerhalb des vollen Rasters: kurzer, mit Leerzeichen aufgefüllter PCR-Name `ZW3 ` (gerufen per `ACTIO` mit folgendem Block in Zeile 5 und per `PIT` ohne Block in Zeile 16, kein fehlendes Objekt), kurze PCR-Zeilen ohne Operationen `ZW3 ******` (7) und `ZV034*****` (11), `ZD01` mit einzelnem `*` direkt hinter der letzten Operation (Zeile 14, und Zeile 15 nach sechs Operationen in Spalte 80, keine unbekannte Operation); echte Fremdzeilen `Kurzer Fremdtext` (18), `*** Listenende ***` (19), `Summe: 1234` (23) und `Ende der Liste` (24) bleiben unbekannte Zeilen (Kleinbuchstaben, Leerzeichen im Namen); `ZB01` mit leerem ESG, auch in der kurzen Zeile `ZB01 *****` (22) |
| `pcr-line-edge-cases.fixed.txt` | Befunde A–E der ersten Abnahmerunde von #11: PCRs nur aus kurzen Zeilen als erste Zeile der PCR, `ZFR4*/5R4` (9 Zeichen, Zeile 5), `ZMOD*****` (8), `Z02B*****N`/`R` (Variablenargument in Spalte 10, 10/11) und `ZAT7*M010` nach dem Block des Aufrufers `ZCAL` (`PCY ZAT7`, 28/29); Zeilentyp `*` in `ZX011*******      *NUM=…` (13); einzelnes `*` hinter der letzten Operation mit folgendem Kommentar (`ZBLK` 15, `ZPPF` 17, Kommentar direkt am Stern in 16); weitere Standard- und deutsche Operationen in `ZOPS`, darunter `RE510PG-1` und `RE510T` mit Zeilentyp `P`. Erwartet: keine fehlenden Objekte, keine unbekannte Operation, nur die Fremdzeile 30 unbekannt. Zeilen nach den kurzen Auszügen aus SAP-Standardobjekten im Issue, Namen und übrige Inhalte synthetisch |
| `d000-acceptance-windows-1252.fixed.txt` | Gesamt-Fixture für die Abnahme von #11 nach dem Muster des D000-Exports (unkonvertiert, **Windows-1252** mit Umlauten, CRLF, drei Seiten mit Kopfzeilen und Strichlinien): Hauptschema `ZD00` mit Unterschemen `ZD10`, `ZD20`; `ZE10` mit vier ESG-Blöcken `*`, `1`, `2`, `3`, dreimal identisch gedruckt (17/55/86, der zweite Druck über einen Seitenwechsel), darin `GCY ZE11*`, `PCY ZE12A` und nachgestelltes `*` nach sechs Operationen (Zeile 24); kurzer PCR-Name `XW3 ` mit kurzen PCR-Zeilen und zwei ESG-Blöcken, zweimal gedruckt (11/79) und einmal ohne Block gerufen (84); kurze Zeilen `ZV054*****`; `PCY`/`GCY` mit Kennzeichen und Zusatzzeichen in `ZQ10` (Blöcke `X312`, `DV25`, `DS35` folgen); Standard- und Länderoperationen (`ZS10`, `ZE12`) mit Kommentaren; deaktiviertes `IF` mit aktivem `ENDIF` (`ZD10` 002/004) und deaktiviertes `IF`/`ELSE` mit aktivem innerem `IF`/`ENDIF` und aktivem äußerem `ENDIF` (`ZD10` 007–013, `ZD00` 004–008); genau eine echte Fremdzeile (96). Erwartet: keine Konflikte, keine Klammer- und keine Operations-Diagnosen, eine unbekannte Zeile, fehlende PCRs nur `PDC`, `BAU` (Par1 von `IF`), `D005`, `XW13`, `DPP1`. Kurze Namen aus dem SAP-Standard (`XW3`, `X312` …) nur als Namen, Inhalte synthetisch |
| `tab-variant-6-fields.txt` | als „Text mit Tabulatoren“ gespeichertes Schema `ZT95` mit nur 6 Feldern je Schemazeile (leere Spalten Par2–Par4 weggefallen, leere Felder am Zeilenende fehlen, Bindestriche als Tabs); wird mit `tab-variant` abgelehnt, nicht mit `not-recognized` |
| `empty.txt` | leere Datei |
| `foreign-text.txt` | Fremdtext (kein RPDASC00) |
| `binary.bin` | Binärdaten |
