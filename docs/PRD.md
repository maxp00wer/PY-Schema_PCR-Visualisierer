# Product Requirements Document: Schema-Lupe

## Vision
Schema-Lupe macht SAP-HCM-Abrechnungsschemen und Personalrechenregeln (PCR) lesbar, ohne Klicken durch PE01/PE02. Die App liest RPDASC00-Exporte komplett im Browser, zeigt das Schema als aufklappbares Ablaufdiagramm und beantwortet Fragen wie „Wo wird Lohnart /101 verarbeitet?“ in Sekunden. Sie braucht keine Systemverbindung, verarbeitet keine Personaldaten und ist Open Source.

## Zielgruppe
- **SAP-HCM-Berater mit Schwerpunkt Payroll** (Hauptzielgruppe): übernehmen regelmäßig fremde, über Jahre kopierte Kundenschemen ohne Dokumentation und müssen sie schnell verstehen.
- **Inhouse-Betreuer der Entgeltabrechnung:** suchen Fehlerursachen und müssen Änderungen zwischen Release-Ständen nachvollziehen.
- **Interne Revision und Prüfer:** brauchen eine nachvollziehbare Sicht auf die Abrechnungslogik, ohne Systemzugang.
- **Einsteiger:** wollen Schemalogik am Standard (D000, X000) lernen.

## Kernfunktionen (Roadmap)
Das MVP liest RPDASC00-Textexporte ein, zeigt Schemen als Ablaufdiagramm mit aufklappbaren Unterschemen und PCR-Aufrufen, stellt PCRs lesbar dar und bietet Querverweise (Lohnart → Verarbeitungsstellen, Operation → PCRs). Direkt danach folgen der Diff zwischen zwei Ständen und der Export als Markdown/HTML. Später kommen das Speichern von Ständen im Browser und weitere Importformate (PE01-Liste, SE16-Tabellen).

## Erfolgskriterien
1. Ein RPDASC00-Export von D000 mit allen Unterschemen und PCRs wird ohne Parserfehler eingelesen. Jede Zeile ist erkannt oder ausdrücklich als „unbekannt“ markiert, nichts geht still verloren.
2. Ein Berater findet in unter 1 Minute, wo eine Lohnart im Schema verarbeitet wird (statt 15+ Minuten in PE01/PE02).
3. Die App wird im ersten HRcom-Kundenprojekt (Q1 2027) für eine Schema-Analyse eingesetzt.
4. Bis Mitte 2027 gibt es Rückmeldungen von mindestens 5 externen PY-Beratern.

## Rahmenbedingungen
- **Zeit:** MVP zeigbar bis 01.01.2027 (Start als PY-Berater bei HRcom).
- **Team:** eine Person + Software Factory. Budget: keins (kostenlose Dienste).
- **Technik:** statische Web-App ohne Backend. Dateien werden nur im Browser gelesen, nie hochgeladen.
- **Lizenz:** MIT, öffentliches GitHub-Repo.
- **Sprache:** Oberfläche Deutsch (Texte zentral, Englisch später möglich). Parser länderunabhängig.
- **Datenschutz:** Keine personenbezogenen Daten. Exporte enthalten nur Customizing (Schemen, PCRs). Es gibt keinen Server, keine Uploads, kein Tracking, keine Cookies. Dadurch entsteht keine DSGVO-relevante Verarbeitung. Echte Kundenschemen kommen nie ins Repo (geistiges Eigentum des Kunden). Testdaten sind synthetisch oder anonymisiert, SAP-Standard nur in kurzen Auszügen.
- **Hosting:** GitHub Pages (statisch).
- **Marke:** kein SAP-Logo, kein „SAP“ im Produktnamen. „für SAP HCM“ als beschreibender Zusatz ist erlaubt.

## Nicht-Ziele
- Keine Verbindung zu SAP-Systemen (RFC, OData) und keine Rückschreibung von Änderungen.
- Kein Editor für Schemen/PCRs, die App ist nur zum Lesen.
- Keine Simulation oder Ausführung der Abrechnung, keine Personaldaten.
- Keine Benutzerkonten, kein Teilen über einen Server.
- Im MVP: kein Diff, kein Export, keine weiteren Importformate als RPDASC00, kein Englisch.
- Kein S/4HANA-/SuccessFactors-Employee-Central-Payroll-spezifisches Tooling über das RPDASC00-Format hinaus.
