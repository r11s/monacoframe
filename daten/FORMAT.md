# Daten: Tabellen, Abfragen, Formulare

Stand: Meilenstein M4 (Tabelle als Liste, Formular für einen Datensatz, Abfragen, Verwaltung
im Dateibaum). Arbeitsname
des Bausteins: `daten`. Diese Seite legt die Dateiformate fest. Abschnitte, die
noch nicht umgesetzt sind, sind als „Skizze“ gekennzeichnet.
Ändert sich später etwas, ändert sich zuerst diese Seite.

Die Schlüssel in den Dateien sind englisch (wie in `plugin.json`), die Oberfläche
ist deutsch. Texte, die ein Mensch liest (`title`, `label`, `hint`), dürfen jede
Sprache sein.

## 1. Grundsätze

- **Pro Projekt.** Das Projekt ist der geöffnete Ordner. Alles liegt in
  `<projekt>/.monacoframe/`. Ohne geöffneten Ordner gibt es die Funktion nicht.
  Unterordner des Projekts haben keinen eigenen Bereich.
- **Nur Textdateien, nur JSON.** Keine Datenbank, kein Server, kein Binärformat.
- **Export und Import sind Kopieren** von Dateien (siehe 9).
- **Das Programm verliert nichts.** Es überschreibt nie eine Datei, die es nicht
  lesen konnte. Was es nicht kennt (unbekannte Schlüssel), schreibt es unverändert
  zurück.
- **Der Quellcode bleibt immer erreichbar.** Jede Datei lässt sich als Text
  bearbeiten, auch wenn sie fehlerhaft ist.
- Der Ordner `.monacoframe` im Projekt ist nicht der Ordner `~/.monacoframe` im
  Benutzerverzeichnis (Plugins, Themes). Er hat nur den gleichen Namen.

## 2. Ordner und Dateinamen

```
<projekt>/.monacoframe/
  tabellen/    <name>.tabelle.json     Spalten und Typen
  daten/       <name>.daten.json       die Datensätze
  abfragen/    <name>.abfrage.json     gespeicherte Abfragen
  formulare/   <name>.formular.json    Anordnung eines Formulars (optional)
  vorlagen/    <name>.vorlage.json     Startwerte für neue Datensätze (optional)
```

- Der **Name** steht nur im Dateinamen, nicht nochmals in der Datei. So können
  Name und Inhalt nie auseinanderlaufen.
- Namensregel: `[a-z0-9]+(-[a-z0-9]+)*`, 1 bis 50 Zeichen, nur ASCII-Kleinbuchstaben,
  Ziffern und einzelne Bindestriche. Die Namen von Windows-Geräten (`con`, `prn`,
  `aux`, `nul`, `com1` bis `com9`, `lpt1` bis `lpt9`) sind verboten.
  Ein Name, der die Regel verletzt, wird nicht geladen und in der Verwaltung als
  Fehler gezeigt (`name-ungueltig`).
- Zu `<name>.daten.json` gehört `<name>.tabelle.json`. Daten ohne Tabelle sind
  „verwaist“ (`tabelle-fehlt`): sie werden angezeigt, aber nicht geladen.
  Eine Tabelle ohne Datendatei ist eine leere Tabelle. Die Datendatei entsteht
  beim ersten Speichern.
- Abfragen, Formulare und Vorlagen nennen ihre Tabelle im Schlüssel `table`. Ihr
  eigener Name darf davon abweichen.
- Alle Pfade entstehen aus geprüften Namen, nie aus Inhalten einer Datei. Ein
  `.monacoframe`, das auf einen Ort außerhalb des Projekts zeigt (Link), wird nicht
  benutzt.

## 3. Allgemeines zu jeder Datei

- UTF-8. Ein Byte-Order-Mark am Anfang wird beim Lesen ignoriert und nie geschrieben.
- Beim Lesen sind `\n` und `\r\n` erlaubt. **Geschrieben wird immer `\n`**, mit
  einem Zeilenende am Dateiende.
- `api` ist die Nummer des Formats, hier `1`. Fehlt sie, ist die Datei ungültig
  (`api-fehlt`). Ist sie größer als das Programm kennt, wird die Datei
  **schreibgeschützt** gezeigt (`api-neuer`), damit ein älteres MonacoFrame nichts
  zerstört.
- Unbekannte Schlüssel (oberste Ebene, in Spalten, in Datensätzen) bleiben beim
  Speichern erhalten, in ihrer Reihenfolge, hinter den bekannten.
- Dateien, die nicht auf `.<art>.json` enden (zum Beispiel `notizen.txt`), werden
  ignoriert.
- Größen: Datei höchstens 20 MB (`zu-gross`), Datensätze höchstens 20 000
  (`zu-viele-zeilen`), Spalten höchstens 100 (`zu-viele-spalten`).
  Wird das gebraucht, ist JSON nicht mehr das richtige Format.

### Schreibstil (gilt für alle Dateien)

Das Programm schreibt immer gleich, damit Git saubere Unterschiede zeigt und eine
unveränderte Datei beim Speichern unverändert bleibt. Von Hand geschriebene Dateien
dürfen anders aussehen. Sie werden beim ersten Speichern durch das Programm
umgeschrieben.

1. Oberste Ebene: `{`, dann ein Schlüssel pro Zeile, mit 2 Leerzeichen eingerückt.
   Reihenfolge: die bekannten Schlüssel in der Reihenfolge dieser Seite, dann
   unbekannte.
2. Ist der Wert eine nicht leere Liste von Objekten (Spalten, Datensätze,
   Sortierung, Gruppen), steht jedes Objekt in einer eigenen Zeile, mit 4
   Leerzeichen eingerückt, Kommas am Zeilenende (nicht beim letzten).
3. Alles andere steht in einer Zeile. Nach `:` und `,` steht ein Leerzeichen,
   sonst keines.
4. Zeichen werden nicht als `\u…` geschrieben. Maskiert werden nur `"`, `\` und
   Steuerzeichen (`\n`, `\r`, `\t`, `\b`, `\f`, übrige als `\u00xx` mit
   Kleinbuchstaben). `<`, `>`, `&` bleiben unverändert (bei Go
   `SetEscapeHTML(false)`).
5. Zahlen so kurz wie möglich (`3`, `2.5`, nie `3.0`).
6. Zeilenende `\n`, am Dateiende genau eines.

## 4. Tabelle (`tabellen/<name>.tabelle.json`)

```json
{
  "api": 1,
  "title": "Kunden",
  "columns": [
    {"key": "name", "label": "Name", "type": "text", "required": true},
    {"key": "status", "label": "Status", "type": "choice", "choices": ["neu", "aktiv", "archiviert"], "default": "neu"}
  ]
}
```

Tabelle: `api` (Pflicht), `title` (optional, sonst der Name), `columns` (Pflicht,
mindestens eine).

Spalte:

| Schlüssel | Bedeutung |
|---|---|
| `key` | Pflicht. `[a-z][a-z0-9_]{0,39}`. In der Tabelle eindeutig (`spalten-doppelt`). `id` ist reserviert (`spalte-reserviert`). |
| `label` | Anzeigename, sonst der `key`. |
| `type` | Pflicht, einer der Typen aus 5 (`typ-unbekannt`). |
| `required` | `true` heißt: der Wert darf nicht leer sein. Nicht für `bool`. |
| `default` | Startwert für neue Datensätze. Gilt nie beim Lesen. |
| `choices` | Nur und Pflicht bei `choice`: 1 bis 100 verschiedene, nicht leere Texte (`auswahl-fehlt`). |
| `min`, `max` | Nur `number`. |
| `integer` | Nur `number`: nur ganze Zahlen. |
| `hint` | Kurzer Hilfetext zum Feld. |

Reihenfolge der Schlüssel in einer Spalte: `key`, `label`, `type`, `required`,
`default`, `choices`, `min`, `max`, `integer`, `hint`.

Die erste Spalte ist die Hauptspalte: sie dient in Listen und Überschriften als
Name eines Datensatzes.

## 5. Typen und Werte

Ein Wert ist **leer**, wenn der Schlüssel im Datensatz fehlt. Beim Lesen gelten
auch `null`, `""` und `[]` als leer. Das Formular schreibt keine leeren Werte,
sondern entfernt den Schlüssel.

| Typ | Gespeichert als | Regel |
|---|---|---|
| `text` | Text | eine Zeile, kein `\n`/`\r`, höchstens 1000 Zeichen |
| `longtext` | Text | mit Zeilenumbrüchen, höchstens 100 000 Zeichen |
| `number` | JSON-Zahl | endlich; `min`, `max`, `integer` beachten |
| `date` | Text `JJJJ-MM-TT` | muss ein echtes Datum sein (2026-02-30 ist ungültig) |
| `bool` | `true` / `false` | fehlt = nicht angehakt |
| `choice` | Text | muss in `choices` stehen |
| `list` | Liste von Texten | je Eintrag 1 bis 200 Zeichen, höchstens 100 Einträge |

**Fehler und Warnungen.** Eine fehlerhafte *Datei* (Abschnitt 6) wird nicht geladen.
Ein fehlerhafter *Wert* in einer sonst gültigen Datei ist nur eine **Warnung** am
Feld: der Datensatz wird geladen, der Wert bleibt unverändert, und die Ansicht
markiert ihn. Ein Formular dagegen nimmt beim Speichern keine ungültigen Werte an.

Warnungen: `wert-typ` (falscher Typ), `wert-auswahl` (nicht in `choices`),
`wert-bereich` (außerhalb `min`/`max` oder keine ganze Zahl), `wert-datum`,
`wert-lang` (zu lang oder mit Zeilenumbruch bei `text`), `pflicht-fehlt`.

## 6. Daten (`daten/<name>.daten.json`)

```json
{
  "api": 1,
  "nextId": 3,
  "rows": [
    {"id": 1, "name": "Anna Müller", "status": "aktiv"},
    {"id": 2, "name": "Bruno Keller"}
  ]
}
```

- `id`: ganze Zahl ≥ 1, eindeutig, wird nie wiederverwendet. `nextId` ist die
  nächste freie Nummer. Ist `nextId` kleiner oder gleich der größten `id`, rechnet
  das Programm mit „größte + 1“ (Warnung `nextid-zu-klein`).
- Datei-Fehler (die Datei wird nicht geladen): `json-ungueltig`, `api-fehlt`,
  `zeilen-fehlen` (`rows` fehlt oder ist keine Liste), `zeile-kein-objekt`,
  `id-ungueltig`, `id-doppelt`, `zu-gross`, `zu-viele-zeilen`.
- Zur Tabelle selbst gibt es Datei-Fehler `spalten-fehlen` (`columns` fehlt oder
  leer), `spalte-ungueltig` (Eintrag kein Objekt oder `key` ungültig),
  `spalten-doppelt`, `spalte-reserviert`, `typ-unbekannt`, `auswahl-fehlt`,
  `zu-viele-spalten`.

**Schreibformat der Daten.** Es gilt der Schreibstil aus Abschnitt 3. Dazu: In
einem Datensatz steht zuerst `id`, dann die Spalten in der Reihenfolge der Tabelle,
dann unbekannte Schlüssel in ihrer alten Reihenfolge. Eine leere Liste steht als
`"rows": []` in einer Zeile.

Das Programm entfernt oder ändert nichts von selbst. Es schreibt genau die
Datensätze, die es im Speicher hat. Nur das Formular entscheidet, ob ein leeres
Feld den Schlüssel entfernt.

## 7. Abfrage (`abfragen/<name>.abfrage.json`)

```json
{
  "api": 1,
  "table": "kunden",
  "title": "Aktive Kunden seit 2025",
  "columns": ["name", "status", "since"],
  "filter": {"all": [
    {"field": "status", "op": "in", "value": ["neu", "aktiv"]},
    {"field": "since", "op": ">=", "value": "2025-01-01"}
  ]},
  "sort": [{"field": "since", "dir": "desc"}],
  "limit": 100
}
```

- `table` (Pflicht, ein Text): der Name der Tabelle. Fehlt er oder ist er kein Text:
  `wert-ungueltig`. Ist es kein erlaubter Tabellenname oder gibt es die Tabelle nicht:
  `tabelle-fehlt`.
- `columns`: Spaltenschlüssel, ohne Angabe alle. `id` steht immer vorn und darf hier
  nicht genannt werden (`feld-unbekannt`). `limit` optional: eine ganze Zahl ab 1,
  sie gilt nach dem Sortieren.
- `filter`: **eine** Ebene, entweder `all` (alle müssen passen) oder `any` (eine
  genügt). Keine Verschachtelung. Ohne `filter` kommen alle Datensätze.
- `field` ist ein Spaltenschlüssel oder `id`. Unbekannt: `feld-unbekannt`.
- `sort`: Liste von `field` und `dir` (`asc` oder `desc`).
  Leere Werte stehen immer am Ende.
- `groupBy` (optional): ein Spaltenschlüssel (nicht `id`). Das Ergebnis ist dann eine
  Tabelle mit dem Gruppenwert und der Anzahl (`count`); `columns` entfällt, `sort` darf
  nur das Gruppenfeld oder `count` nennen. In einer Gruppenabfrage bedeutet `count`
  immer die Anzahl (ohne `groupBy` gibt es kein Feld `count`: `feld-unbekannt`).
  Bei einer `list`-Spalte zählt jeder Eintrag für sich (ein Datensatz mit zwei
  Einträgen steht in zwei Gruppen). Datensätze ohne Wert bilden die Gruppe „leer“,
  sie steht am Ende. Der Gruppenwert wird genau verglichen (Groß-/Kleinschreibung
  zählt), anders als im Filter. Ohne `sort` sind die Gruppen nach dem Wert
  aufsteigend geordnet.

Operatoren:

| Operator | Typen | Bedeutung |
|---|---|---|
| `=`, `!=` | `text`, `choice`, `number`, `date`, `bool`, `id` | gleich, ungleich (Text ohne Beachtung der Groß-/Kleinschreibung) |
| `<`, `<=`, `>`, `>=` | `number`, `date`, `id` | Vergleich |
| `contains` | `text`, `longtext`, `choice`, `list` | enthält (Teiltext); bei `list`: ein Eintrag ist gleich |
| `starts` | `text`, `longtext`, `choice` | beginnt mit |
| `in` | `text`, `choice` | gleich einem der Werte in einer Liste (`value` ist eine Liste) |
| `empty`, `notempty` | jede Spalte (nicht `id`) | leer, nicht leer (kein `value`) |

Der Wert muss zum Typ passen: Zahl für `number` und `id`, `JJJJ-MM-TT` für `date`,
`true`/`false` für `bool`, sonst Text.

Ein `bool`-Feld ohne Wert ist nicht angekreuzt (wie `false`): `=` `false` und `empty`
treffen beide; `notempty` und `= true` treffen nur angekreuzte. `!=` trifft auch Datensätze
ohne Wert oder mit einem Wert falscher Art; `<`, `<=`, `>`, `>=` treffen nur Werte der
richtigen Art (ein Datum muss ein gültiges Datum sein). `{"any": []}` trifft nichts,
`{"all": []}` alles. Mehrere Sortierschlüssel gelten der Reihe nach.

Textvergleiche ignorieren Groß- und Kleinschreibung. Textsortierung folgt der
Sprachregel des Systems (ä sortiert bei a). Ein Operator, der zum Typ nicht passt
(`operator-ungueltig`), ein Wert vom falschen Typ, ein verschachtelter Filter oder
ein ungültiges `limit` (`wert-ungueltig`) ist ein Fehler der Abfrage, keine leere
Antwort. Eine Abfrage mit Fehler wird nicht ausgeführt.

### Ansicht (ab M3)

Eine Abfrage-Datei (`.monacoframe/abfragen/…`) hat wie eine Tabelle eine Ansicht
(Schalter „View“ in der Statuszeile, `Ctrl+Shift+V` zeigt den Quelltext). Sie zeigt den
Titel, die Anzahl, die Regeln in Worten (Filter, Gruppierung, Sortierung, Limit), einen
Link zur Tabelle und das Ergebnis als Liste oder, mit `groupBy`, als Gruppen mit Anzahl.

- Gelesen werden die Tabelle und ihre Daten **von der Platte**, jedes Mal, wenn die Ansicht
  entsteht. Eine ungespeicherte Änderung in einem offenen Tab der Daten sieht die Abfrage
  nicht, und es gibt keine Live-Aktualisierung (wie bei der Tabelle: Ansicht wechseln).
- Gibt es zur Tabelle noch keine Datendatei, ist das Ergebnis leer (keine Fehlermeldung).
  Hat die Datendatei einen Fehler, zeigt die Seite diesen (Überschrift mit dem Namen der Tabelle).
- Falsche Werte der Daten (Warnungen) sind in den gezeigten Zellen markiert, gezählt werden
  nur die im Ergebnis.
- Ein Klick auf eine Kopfzeile sortiert die **Anzeige** (Pfeil, dritter Klick: wieder die
  Ordnung der Abfrage). Das ändert die Datei nicht und gilt, solange das Programm läuft.
- Eine Zeile des Ergebnisses öffnet kein Formular (das Ergebnis kann Gruppen sein, und die
  Abfrage ist kein Ort zum Ändern). Der Link zur Tabelle öffnet die Daten.
- Bei einem Fehler nennt die Seite zu jedem Problem die Stelle („Bedingung 2“,
  „Sortierung 1“) und den Grund.

### Verwaltung (ab M4)

Tabellen und Abfragen werden im Dateibaum verwaltet, per Rechtsklick (kein eigenes Menü).
Die Befehle erscheinen im Projektordner, in `.monacoframe` und in dessen Ordnern, und auf
den Dateien. Eine Tabelle sind mehrere Dateien, die zusammengehören, darum ändern die
Befehle sie gemeinsam oder gar nicht.

| Wo | Befehl | Was passiert |
|---|---|---|
| Projektordner, `.monacoframe`, `tabellen`, `abfragen` … | Neue Tabelle … | Fragt den Namen. Legt `tabellen/<name>.tabelle.json` mit einer Spalte `name` (Text, Pflicht) an, bei Bedarf auch `.monacoframe` und den Ordner. Eine Datendatei entsteht erst mit dem ersten Datensatz. |
| ebenso | Neue Abfrage … | Wählt die Tabelle (eine einzige wird ohne Frage genommen), fragt den Namen und legt `abfragen/<name>.abfrage.json` mit `api` und `table` an: sie zeigt alle Datensätze. |
| Tabelle oder Daten | Neue Abfrage zu dieser Tabelle … | wie oben, die Tabelle steht schon fest |
| Tabelle oder Daten | Tabelle duplizieren … | Kopie von Tabelle **und** Daten (samt BOM). Abfragen und Formulare bleiben bei der Vorlage. |
| Tabelle oder Daten (F2) | Tabelle umbenennen … | Benennt Tabelle und Daten um und ändert `table` in allen Abfragen, Formularen und Vorlagen, die sie nennen. |
| Tabelle oder Daten (Entf) | Tabelle löschen … | Die Frage nennt alle Dateien: die Abfragen, Formulare und Vorlagen, die die Tabelle nennen, die Daten und die Tabelle. Alles kommt in den Papierkorb. Geht der nicht, wird einzeln gefragt, ob für immer gelöscht werden soll. |
| Abfrage | Abfrage duplizieren …, F2 | Kopie, neuer Name (nur die Datei, der Name steht sonst nirgends) |

Regeln:

- Jeder neue Name folgt der Namensregel aus Abschnitt 2 und darf nicht vergeben sein. Das
  Dialogfeld sagt es schon beim Tippen.
- Zu einem Namen, für den es **Daten ohne Tabelle** gibt, wird keine neue Tabelle angelegt:
  die alten Daten würden unbemerkt zu ihr gehören (`daten-vorhanden`). Erst die Daten
  umbenennen oder löschen.
- **Umbenennen** ändert nichts, wenn eine Datei, die die Tabelle nennt, in einem Tab offen
  ist (der Tab zeigte sonst den alten Text) oder ein neueres Format hat (`api` größer als 1:
  sie wird nicht umgeschrieben). Der Dialog nennt die Dateien. Dateien, die kein JSON sind,
  nennen keine Tabelle und bleiben unberührt. Die geänderten Dateien werden im festen
  Schreibstil neu geschrieben (Abschnitt 3), unbekannte Schlüssel bleiben. Schlägt ein
  Schritt fehl, werden die vorigen zurückgenommen.
- Tabelle und Daten dürfen beim Umbenennen offen sein; ihre Tabs folgen dem neuen Pfad.
- **Löschen** schließt die Tabs der gelöschten Dateien (mit ungespeicherten Änderungen bleibt
  der Tab, ohne Pfad). Verweist eine Abfrage auf eine Tabelle, die es nicht mehr gibt
  (weil jemand die Datei außerhalb gelöscht hat), zeigt sie `tabelle-fehlt`.
- „Kopieren“ und „Ausschneiden“ im Dateibaum sind nicht abgesichert: wer eine Tabellen-Datei
  von Hand verschiebt, muss auch die zugehörigen mitnehmen.

## 8. Formular und Vorlage

### Das erzeugte Formular (ab M2, so arbeitet das Programm)

Ohne Datei **erzeugt** das Programm das Formular aus der Tabelle: alle Spalten in
ihrer Reihenfolge, der Typ bestimmt das Eingabefeld. Es steht in einem Streifen
neben der Liste: ein Klick auf eine Zeile öffnet den Datensatz, „Neuer Datensatz“
einen leeren.

| Typ | Feld | Eingabe |
|---|---|---|
| `text` | eine Zeile | wird an den Enden gekürzt, leer = kein Wert |
| `longtext` | mehrere Zeilen | wird an den Enden gekürzt |
| `number` | Textfeld | Punkt oder Komma als Dezimalzeichen (`2,5` = `2.5`), keine Tausenderpunkte |
| `date` | Textfeld und „Heute“ | `JJJJ-MM-TT`, auch `T.M.JJJJ`; wird als `JJJJ-MM-TT` gespeichert |
| `bool` | Kästchen | nicht angehakt = der Schlüssel fehlt |
| `choice` | Auswahlliste | mit leerer Zeile; ein Wert, den die Tabelle nicht kennt, wird trotzdem gezeigt |
| `list` | mehrere Zeilen | ein Eintrag pro Zeile, leere Zeilen entfallen |

Regeln:

- **Prüfung wie beim Lesen** (Abschnitt 5): Das Formular nimmt keinen falschen Wert
  an. Die Meldung steht unter dem Feld. Dazu kommt `wert-zahl` (keine Zahl).
  Ein Pflichtfeld darf nicht leer sein (`bool` ist nie Pflicht).
- **Was nicht angefasst wurde, bleibt.** Ein Feld, das noch den Wert vom Öffnen hat,
  behält den Wert aus der Datei, wie er dort steht (`false`, `null`, `[]`). Es wird
  trotzdem geprüft: ein falscher Wert in der Datei muss im Formular behoben werden,
  damit man speichern kann (die Warnung steht schon beim Öffnen unter dem Feld).
- **Neue Datensätze:** `default` der Spalte, bei `date` auch `{heute}`. Die `id` ist
  `nextId`, danach wird `nextId` um 1 erhöht. Fehlt `nextId` oder ist es zu klein,
  wird es beim Speichern richtiggestellt.
- **Löschen** fragt nach. Die `id` wird nie wieder vergeben (`nextId` bleibt).
- **Unbekannte Schlüssel** im Datensatz und in der Datei bleiben erhalten.
- Das Formular speichert die ganze Datei im Schreibstil (Abschnitt 3): `\n`,
  kein BOM, feste Reihenfolge. Ein Datensatz ohne Änderung ändert die Datei nicht.
- Die Liste zeigt höchstens 5000 Datensätze (Hinweis unter der Liste). Mehr kann man
  im Quellcode bearbeiten.

### Skizze (noch nicht umgesetzt): Formular-Datei und Vorlage

Eine Datei `formulare/<name>.formular.json` ist nur für Sonderfälle da:

```json
{
  "api": 1,
  "table": "kunden",
  "title": "Kunde",
  "groups": [
    {"title": "Allgemein", "fields": ["name", "status"]},
    {"title": "Weiteres", "fields": ["since", "notes"]}
  ],
  "readonly": ["since"]
}
```

Eine Vorlage `vorlagen/<name>.vorlage.json` liefert die Startwerte eines neuen
Datensatzes. Der Wert `{heute}` ist erlaubt (Datum von heute):

```json
{"api": 1, "table": "aufgaben", "title": "Neue Aufgabe", "values": {"status": "offen", "due": "{heute}"}}
```

## 9. Paket (ab M5)

Ein Paket bringt Tabellen, Abfragen, Formulare und Vorlagen von einem Projekt in ein
anderes. Es ist eine **ZIP-Datei** oder ein **Ordner** mit `paket.json` und denselben
fünf Ordnern wie `.monacoframe`:

```
paket.json
tabellen/kunden.tabelle.json
daten/kunden.daten.json            (nur wenn mit Daten exportiert)
abfragen/aktive-kunden.abfrage.json
formulare/kunden.formular.json
vorlagen/neue-aufgabe.vorlage.json
```

```json
{"api": 1, "title": "Kundenverwaltung", "withData": false}
```

`api` ist Pflicht (ganze Zahl, 1; höher: das Paket wird abgelehnt). `title` (höchstens
100 Zeichen) und `withData` sind Hinweise für den Menschen; beim Import zählt, was
tatsächlich im Paket liegt. Die Dateien selbst sind unverändert die Dateien des
Projekts (gleicher Text, BOM bleibt), im Paket steht nichts, was es nicht auch im
Projekt gäbe. Der Paketordner darf in einem einzigen Unterordner liegen (so entpacken
Windows und macOS ZIP-Dateien gern); `__MACOSX` und Ordner mit Punkt davor werden
übersehen. Alles andere im Paket wird gezählt, aber nicht beachtet.

**Export** (Rechtsklick im Dateibaum auf `.monacoframe`, seine Ordner oder den
Projektordner: „Paket exportieren …“; auf einer Tabelle: „Tabelle als Paket
exportieren …“). Die Einheit ist die **Tabelle**: sie nimmt ihre Daten und alle Abfragen,
Formulare und Vorlagen mit, die sie in `table` nennen. Dateien, die keine Tabelle des
Projekts nennen, stehen als „Ohne Tabelle“ für sich. „Mit Daten“ ist zuerst aus: dann
kommen nur Beschreibung und Abfragen ins Paket, nie die Datensätze. Der Export schreibt
nur eine ZIP-Datei (Name über den Dialog des Systems, Vorschlag aus dem Titel); er
ändert nichts im Projekt. Es gibt höchstens 1000 Dateien und 200 MB, jede Datei höchstens
20 MB.

**Aus anderem Projekt kopieren** („Aus anderem Projekt kopieren …“): Statt einer ZIP-Datei
wählst du den Ordner eines anderen Projekts (oder dessen `.monacoframe`; ein entpackter
Paketordner mit `paket.json` geht auch). Gelesen wird nur sein `.monacoframe`, der Rest
ist wie beim Import: derselbe Dialog, dieselben Regeln. Es gibt keine `paket.json`, der Titel
ist der Ordnername. Das Quellprojekt wird nie verändert.

**Import** („Paket aus ZIP importieren …“). Zuerst wird
nur gelesen und gezeigt, was im Paket ist; geschrieben wird erst nach „Importieren“.
Pro Eintrag gilt:

- **neu** (gibt es im Projekt nicht): importieren (vorgewählt) oder überspringen.
- **gibt es schon, anders**: überspringen (vorgewählt), **ersetzen** oder **unter neuem
  Namen**. Eine Tabelle zählt mit ihren Daten als ein Eintrag: sie ist ein Konflikt, wenn
  es Tabelle oder Daten dieses Namens schon gibt (oder Daten dieses Namens und das Paket
  Daten hat). Daten ohne Tabelle im Paket auf eine Tabelle des Projekts sind möglich,
  sie ersetzen dann nur die Daten (mit Hinweis).
- **gibt es schon, gleich** (Byte für Byte): nichts zu tun.
- **nicht importierbar** (kein JSON, `api` fehlt, ungültig oder neuer als bekannt, eine
  Tabelle oder Abfrage mit eigenen Datei-Fehlern): nur überspringen, mit dem Grund.

Es wird nie still überschrieben. **Ersetzen** schiebt die alte Datei zuerst in den
Papierkorb (geht der Papierkorb nicht, wird nicht ersetzt) und schreibt dann den Text
des Pakets; eine Datei, die in einem Tab offen ist, wird nicht ersetzt. **Unter neuem
Namen** gilt für die Tabelle samt Daten; Abfragen, Formulare und Vorlagen **aus dem
Paket**, die diese Tabelle nennen, bekommen den neuen Namen in `table` (dabei werden sie
im festen Schreibformat geschrieben, sonst bleibt der Text unverändert). Eine Abfrage,
deren Tabelle weder im Projekt noch im Paket ist, wird mit Warnung angeboten. Jeder
Eintrag für sich: scheitert einer beim Schreiben, werden seine eben angelegten Dateien
wieder entfernt, die anderen laufen weiter, und die Zusammenfassung nennt ihn.

**Sicherheit beim Lesen.** Das Programm schreibt nie Dateien aus dem Paket nach deren
Namen: gelesen werden nur Einträge der Form `<Ordner>/<name>.<art>.json` mit gültigem
Namen (§2), und sie werden unter dem Namen des Projekts neu angelegt. Pfade mit `..`,
absolute Pfade, Verknüpfungen und andere Nicht-Dateien im ZIP richten deshalb nichts
aus. Grenzen: `paket.json` höchstens 64 KB, höchstens 1000 Dateien, 200 MB, jede Datei
20 MB, Text ohne NUL-Zeichen und gültiges UTF-8.

### Spalten bearbeiten (ab M6)

Die Datei einer Tabelle (`tabellen/<name>.tabelle.json`) öffnet sich in der **Ansicht der
Spalten**: eine Liste mit Nr., Schlüssel, Beschriftung, Typ, Pflicht, Vorgabe,
Einzelheiten und Hinweis. Die Knöpfe „Neue Spalte“ und „Titel der Tabelle …“, die Pfeile
einer Zeile (verschieben) und ein Klick auf eine Zeile öffnen den Streifen **Spalte**
mit allen Eigenschaften aus §4. Der Quelltext bleibt über den Knopf „Ansicht/Quelltext“
(Strg+Umschalt+V) erreichbar und ist maßgeblich.

- **Jede Änderung geht in den Tab, nicht auf die Platte.** Gespeichert wird mit Strg+S wie
  jede Datei; Rückgängig (Bearbeiten > Rückgängig) nimmt einen Schritt zurück.
- Die Prüfungen sind die aus §4 und §5: Schlüssel (`spalte-ungueltig`,
  `spalte-reserviert`, `spalten-doppelt`), Auswahl (`auswahl-fehlt`, doppelte Einträge),
  `min` nicht größer als `max`, Vorgabe passend zum Typ (auch `{heute}` bei `date`).
  Was nicht zum Typ gehört (`choices`, `min`, `max`, `integer`), wird beim Typwechsel
  entfernt. Unbekannte Schlüssel einer Spalte und der Tabelle bleiben erhalten.
- Die letzte Spalte lässt sich nicht entfernen; mehr als 100 Spalten gibt es nicht.

**Spalte umbenennen** (der `key`): beim Speichern der Tabelle zieht das Programm alles
mit, nachdem es gefragt hat:

| Datei | was sich ändert |
|---|---|
| `daten/<name>.daten.json` | in jedem Datensatz wandert der Wert unter den neuen Schlüssel (ein Tausch zweier Schlüssel geht in einem Schritt) |
| Abfragen | `columns`, `filter` (`field`), `sort` (`field`), `groupBy`; `id` und in Gruppen-Abfragen `count` bleiben |
| Formulare | `groups[].fields`, `readonly` |
| Vorlagen | die Schlüssel in `values` |

Nur Dateien, deren `table` diese Tabelle ist, werden angefasst. Alles wird mit
Schreibstil (§3) und LF ohne BOM neu geschrieben, unbekannte Schlüssel bleiben. Ein
Umbenennen wird **nur erkannt, wenn es in der Ansicht geschah**: schreibt man im Quelltext
einen anderen Schlüssel, gilt das als neue Spalte und entfernte Spalte (Werte bleiben, siehe
unten). Auch ein Rückgängig mit anschließendem Wiederholen verliert den Zusammenhang.
Es wird gar nichts gespeichert (die Tabelle auch nicht), wenn
- eine betroffene Datei in einem Tab offen ist (erst schließen),
- die Datendatei beschädigt ist (`daten-fehlerhaft`) oder eine betroffene Datei ein neueres
  `api` hat (`schreibgeschuetzt`),
- ein Datensatz unter dem neuen Schlüssel schon einen Wert hat,
- sich eine Datei seit dem Lesen geändert hat (`changed`).

Schlägt das Schreiben einer Datei fehl, werden die schon geschriebenen Dateien auf ihren
alten Text zurückgesetzt; schlägt danach das Speichern der Tabelle fehl, ebenso.

**Spalte entfernen:** die Werte bleiben in der Datendatei (unbekannte Schlüssel bleiben,
§6) und kommen zurück, wenn es wieder eine Spalte mit demselben Schlüssel gibt. Abfragen,
Formulare und Vorlagen, die die Spalte nennen, werden **nicht** verändert; die Frage beim
Speichern führt sie auf, und die Datei zeigt dann ihren Fehler (`feld-unbekannt`).

**Typwechsel:** es wird nichts umgewandelt. Werte, die nicht mehr zum Typ passen, zeigt
die Liste mit ⚠ (§5, „Fehler und Warnungen“).

## 10. Schreiben

- **Atomar:** erst in eine Temp-Datei im selben Ordner, dann ersetzen (so schreibt
  MonacoFrame jede Datei).
- **Änderung von außen:** Das Programm merkt sich den Inhalt (Prüfsumme) der Datei,
  wie es sie gelesen oder zuletzt geschrieben hat. Vor dem Schreiben prüft es, ob die
  Datei noch diesen Inhalt hat. Wenn nicht, schreibt es nicht und fragt: überschreiben
  oder abbrechen. Nur der Inhalt zählt, nicht das Datum. Beim Abbrechen bleibt alles
  wie vorher, das Formular bleibt offen.
- **Das Formular schreibt zuerst die Datei** und übernimmt den neuen Text erst danach
  in den Tab. Schlägt das Schreiben fehl, ist der Tab unverändert. Nach dem Speichern
  gilt „Rückgängig“ im Quellcode wie für jede Änderung.
- **Der Editor beobachtet Dateien nicht.** Eine Änderung von außen zeigt sich erst beim
  Speichern (Frage oben). Die Tabellendefinition wird bei jedem Aufbau der Ansicht neu
  gelesen.
- **Mehrere Fenster** auf dasselbe Projekt gelten als „Änderung von außen“.
- **Fehlerhafte Datei:** wird nie überschrieben. Es gibt dann kein Formular, nur die
  Meldung und den Quellcode.
- **Löschen** eines Datensatzes verlangt eine Bestätigung. Einen Papierkorb gibt es
  in Version 1 nicht (Git ist das Netz).

## 11. Bewusst nicht in Version 1

Verknüpfungen zwischen Tabellen, Formeln und berechnete Spalten, eindeutige Spalten
(`unique`), verschachtelte Filter, Berichte und Diagramme, mehrere Benutzer,
Mehrsprachigkeit der Beschriftungen.

Merksatz: **Eine Tabelle, eine Datei, keine Beziehungen.**

## 12. Fehlercodes

Datei-Fehler (nicht geladen): `name-ungueltig`, `json-ungueltig`, `api-fehlt`,
`zu-gross`, `zu-viele-zeilen`, `zu-viele-spalten`, `zeilen-fehlen`,
`zeile-kein-objekt`, `id-ungueltig`, `id-doppelt`, `spalten-fehlen`,
`spalte-ungueltig`, `spalten-doppelt`, `spalte-reserviert`, `typ-unbekannt`,
`auswahl-fehlt`, `tabelle-fehlt` (Tabelle gibt es nicht), `tabelle-fehlerhaft`
(Tabelle hat einen Datei-Fehler), `feld-unbekannt`, `operator-ungueltig`,
`wert-ungueltig`.

Schreibschutz: `api-neuer`.

Warnungen (geladen, am Feld markiert): `wert-typ`, `wert-auswahl`, `wert-bereich`,
`wert-datum`, `wert-lang`, `pflicht-fehlt`, `nextid-zu-klein`.

Die Beispielprojekte `kunden-demo` und `grenzfaelle-demo` in `test-monaco` decken
jeden dieser Codes ab (Ausnahme `zu-gross`), und `grenzfaelle-demo/ERWARTET.md` nennt
zu jeder Datei das erwartete Ergebnis. Die Codes sind für Tests stabil. Die deutschen Meldungen dazu entstehen erst im
Programm.
